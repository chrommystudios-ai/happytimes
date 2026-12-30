import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Printer, X } from 'lucide-react'
import Button, { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import { ReceiptPrinter } from '../components/ui/receipt-printer'
import SectionTitle from '../components/ui/SectionTitle'
import { ListPageSkeleton } from '../components/ui/Skeleton'
import StripedSection from '../components/ui/StripedSection'
import LoginPanel from '../features/auth/LoginPanel'
import { useAuth } from '../features/auth/AuthContext'
import { useCart } from '../features/cart/CartContext'
import { formatDisplayDate, formatSlot } from '../features/checkout/dates'
import { useMenu } from '../features/menu/useMenu'
import { inr } from '../features/menu/pricing'
import {
  displayOrderAddress,
  formatDateTimeIST,
  isPickupOrder,
  orderItemWeightLabel,
  reorderAtCurrentPrices,
  statusLabelFor,
  type OrderRecord,
  type OrderStatusHistoryRecord,
} from '../features/order/orderTypes'
import StatusTimeline from '../features/order/StatusTimeline'
import { useBusinessDetails } from '../lib/siteConfig'
import { supabase } from '../lib/supabase'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default function Track() {
  const { id } = useParams<{ id: string }>()
  const business = useBusinessDetails()
  const { user, loading: authLoading } = useAuth()
  const { add } = useCart()
  const menu = useMenu()
  const nav = useNavigate()

  const [order, setOrder] = useState<OrderRecord | null>(null)
  const [history, setHistory] = useState<OrderStatusHistoryRecord[]>([])
  const [egglessSurcharge, setEgglessSurcharge] = useState(0)
  const [loadedKey, setLoadedKey] = useState('')
  const [error, setError] = useState('')
  const [live, setLive] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [actionMsg, setActionMsg] = useState('')
  const [showReceipt, setShowReceipt] = useState(false)
  const receiptCloseRef = useRef<HTMLButtonElement>(null)
  const receiptTriggerRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (!showReceipt) return
    receiptTriggerRef.current = document.activeElement as HTMLButtonElement | null
    const focusTimer = window.setTimeout(() => receiptCloseRef.current?.focus(), 25)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowReceipt(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(focusTimer)
      window.removeEventListener('keydown', onKey)
      receiptTriggerRef.current?.focus()
    }
  }, [showReceipt])

  const reqKey = supabase && user && id ? `${user.id}:${id}` : ''
  const loading = Boolean(reqKey && loadedKey !== reqKey)

  useEffect(() => {
    if (!supabase || !user || !id || !reqKey) return
    let alive = true

    void (async () => {
      const base = supabase
        .from('orders')
        .select('*, order_items(*), order_status_history(*)')
      const query = UUID_RE.test(id) ? base.eq('id', id) : base.eq('order_number', id.toUpperCase())
      const [{ data, error: qErr }, { data: s }] = await Promise.all([
        query.maybeSingle(),
        supabase.from('settings').select('eggless_surcharge').eq('id', 1).maybeSingle(),
      ])
      if (!alive) return
      if (qErr) {
        setError(qErr.message)
      } else if (!data) {
        setError('Order not found.')
      } else {
        setError('')
        const rec = data as OrderRecord
        setOrder(rec)
        const hist = [...(rec.order_status_history ?? [])].sort(
          (a, b) => new Date(a.changed_at).getTime() - new Date(b.changed_at).getTime(),
        )
        setHistory(hist)
      }
      if (s) setEgglessSurcharge(Number(s.eggless_surcharge ?? 0))
      setLoadedKey(reqKey)
    })()

    return () => {
      alive = false
    }
  }, [user, id, reqKey])

  // Realtime subscription on orders + order_status_history
  const orderId = order?.id
  useEffect(() => {
    if (!supabase || !orderId) return
    const client = supabase
    const channel = client
      .channel(`track:${orderId}:${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${orderId}` },
        (payload) => {
          const next = payload.new as Partial<OrderRecord>
          setOrder((prev) => (prev ? { ...prev, ...next } : prev))
        },
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'order_status_history', filter: `order_id=eq.${orderId}` },
        (payload) => {
          const row = payload.new as OrderStatusHistoryRecord
          setHistory((prev) => (prev.some((h) => h.id === row.id) ? prev : [...prev, row]))
          setOrder((prev) => (prev ? { ...prev, status: row.status } : prev))
        },
      )
      .subscribe((status) => {
        setLive(status === 'SUBSCRIBED')
      })

    return () => {
      setLive(false)
      void client.removeChannel(channel)
    }
  }, [orderId])

  async function onCancel() {
    if (!supabase || !order || cancelling) return
    setCancelling(true)
    setActionMsg('')
    const { data, error: err } = await supabase.rpc('cancel_order', { p_order_id: order.id })
    setCancelling(false)
    setConfirmCancel(false)
    if (err) {
      setActionMsg(err.message)
    } else if (data) {
      setOrder((prev) => (prev ? { ...prev, ...(data as Partial<OrderRecord>) } : prev))
      setActionMsg('Your order has been cancelled.')
    }
  }

  function onReorder() {
    if (!order?.order_items?.length) return
    const res = reorderAtCurrentPrices(order.order_items, menu, egglessSurcharge, add)
    if (res.added === 0) {
      setActionMsg('None of the items from this order are currently available on the menu.')
      return
    }
    if (res.skipped.length) {
      setActionMsg(`Added ${res.added} item(s). Unavailable now: ${res.skipped.join(', ')}.`)
    }
    nav('/checkout')
  }

  return (
    <StripedSection className="min-h-[65vh] px-4 py-8">
      <div className="mx-auto w-full min-w-0 max-w-2xl">
        <SectionTitle as="h1">Track order</SectionTitle>

        {authLoading ? (
          <div className="mt-6">
            <ListPageSkeleton tiles={0} rows={3} />
          </div>
        ) : !user ? (
          <div className="mt-6">
            <LoginPanel
              title="Sign in to track your order"
              note="Orders are private to your account. Sign in to view live updates."
            />
          </div>
        ) : loading ? (
          <div className="mt-6">
            <ListPageSkeleton tiles={0} rows={3} />
          </div>
        ) : error || !order ? (
          <Card className="mt-6 text-center">
            <p className="font-bold text-berry">{error || 'Order not found.'}</p>
            <ButtonLink to="/orders" className="mt-4">
              Back to my orders
            </ButtonLink>
          </Card>
        ) : (
          <div className="mt-6 grid gap-6">
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/15 pb-3">
                <div>
                  <p className="text-xs uppercase tracking-wider text-ink/70">Order number</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-2xl font-black text-berry">{order.order_number}</p>
                    <span className="rounded-full bg-pink/70 px-2.5 py-0.5 text-[11px] font-bold text-berry">
                      {isPickupOrder(order) ? 'Self-Pickup' : 'Home Delivery'}
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="inline-block rounded-full bg-berry px-3 py-1 text-xs font-bold text-white">
                    {statusLabelFor(order.status, order.fulfillment_type)}
                  </span>
                  <p className="mt-1 text-xs text-ink/70" aria-live="polite">
                    {live ? '● Live updates active' : 'Connecting live updates…'}
                  </p>
                </div>
              </div>

              <div className="mt-4">
                <StatusTimeline status={order.status} fulfillmentType={order.fulfillment_type} history={history} />
              </div>

              {actionMsg && (
                <p role="status" className="mt-4 rounded-xl bg-pink p-3 text-sm font-bold text-berry">
                  {actionMsg}
                </p>
              )}

              <div className="mt-5 flex flex-wrap gap-3">
                {order.order_items && order.order_items.some((i) => Number(i.unit_price) > 0) && (
                  <Button type="button" onClick={onReorder}>
                    Reorder at current prices
                  </Button>
                )}
                {order.status === 'placed' && !confirmCancel && (
                  <Button type="button" variant="ghost" onClick={() => setConfirmCancel(true)}>
                    Cancel order
                  </Button>
                )}
                {order.status === 'placed' && confirmCancel && (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl bg-pink/70 p-2">
                    <span className="text-xs font-bold">Cancel this order?</span>
                    <Button type="button" onClick={onCancel} disabled={cancelling}>
                      {cancelling ? 'Cancelling…' : 'Yes, cancel'}
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => setConfirmCancel(false)}>
                      Keep order
                    </Button>
                  </div>
                )}
                {business.whatsapp ? (
                  <a
                    href={`https://wa.me/${business.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(
                      `Hi ${business.name}, I have a question about order ${order.order_number}.`,
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full border-2 border-berry bg-transparent px-6 py-2 font-bold text-berry transition hover:-translate-y-0.5 hover:bg-pink"
                  >
                    WhatsApp help
                  </a>
                ) : business.phone ? (
                  <a
                    href={`tel:${business.phone.replace(/\s+/g, '')}`}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full border-2 border-berry bg-transparent px-6 py-2 font-bold text-berry transition hover:-translate-y-0.5 hover:bg-pink"
                  >
                    Call bakery
                  </a>
                ) : (
                  <ButtonLink to="/contact" variant="ghost">
                    Need help?
                  </ButtonLink>
                )}
              </div>
            </Card>

            <Card>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-black text-coral">Order details</h2>
                <button
                  type="button"
                  onClick={() => setShowReceipt(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-berry/25 bg-white px-3.5 text-xs font-bold text-berry transition hover:bg-pink"
                >
                  <Printer size={13} aria-hidden="true" />
                  View receipt
                </button>
              </div>
              <dl className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                <div>
                  <dt className="font-bold text-ink/70">Placed</dt>
                  <dd>{formatDateTimeIST(order.created_at)}</dd>
                </div>
                <div>
                  <dt className="font-bold text-ink/70">
                    {isPickupOrder(order) ? 'Pickup schedule' : 'Delivery'}
                  </dt>
                  <dd>
                    {formatDisplayDate(order.delivery_date)} · {formatSlot(order.time_slot)}
                  </dd>
                </div>
                <div>
                  <dt className="font-bold text-ink/70">Recipient</dt>
                  <dd>
                    {order.customer_name} · {order.phone}
                  </dd>
                </div>
                <div>
                  <dt className="font-bold text-ink/70">
                    {isPickupOrder(order) ? 'Pickup location' : 'Address'}
                  </dt>
                  <dd>
                    {displayOrderAddress(order)}
                    {order.landmark ? `, ${order.landmark}` : ''} — {order.pincode}
                  </dd>
                </div>
              </dl>

              <ul className="mt-4 divide-y divide-ink/15 border-t border-ink/15">
                {(order.order_items ?? []).map((item) => {
                  const opts = Array.isArray(item.options) ? item.options.map((o) => o.name).join(', ') : ''
                  return (
                    <li key={item.id} className="flex items-start justify-between gap-2 py-3 text-sm">
                      <div>
                        <p className="font-bold">
                          {item.quantity} × {item.product_name} ({orderItemWeightLabel(Number(item.weight_kg), item.product_name)})
                        </p>
                        <p className="text-ink/75">
                          {item.egg === 'eggless' ? 'Eggless' : 'With egg'}
                          {opts ? ` · ${opts}` : ''}
                        </p>
                        {item.message && (
                          <p className="text-ink/75">
                            Message: “{item.message}”{item.message_colour ? ` (${item.message_colour})` : ''}
                          </p>
                        )}
                      </div>
                      <span className={`font-bold ${Number(item.unit_price) === 0 ? 'text-[#1D6B4A]' : 'text-berry'}`}>
                        {Number(item.unit_price) === 0 ? 'Free' : inr(Number(item.unit_price) * item.quantity)}
                      </span>
                    </li>
                  )
                })}
              </ul>

              <dl className="mt-3 space-y-1 border-t border-ink/15 pt-3 text-sm">
                <div className="flex justify-between">
                  <dt>Subtotal</dt>
                  <dd>{inr(Number(order.subtotal))}</dd>
                </div>
                {Number(order.discount_amount ?? 0) > 0 && (
                  <div className="flex justify-between text-berry">
                    <dt>Discount{order.coupon_code ? ` (${order.coupon_code})` : ''}</dt>
                    <dd className="font-bold">-{inr(Number(order.discount_amount))}</dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt>{isPickupOrder(order) ? 'Self-Pickup' : 'Delivery fee'}</dt>
                  <dd className={isPickupOrder(order) ? 'font-bold text-[#1D6B4A]' : ''}>
                    {isPickupOrder(order) ? 'Free (₹0)' : inr(Number(order.delivery_fee))}
                  </dd>
                </div>
                <div className="flex justify-between font-black text-berry">
                  <dt>{isPickupOrder(order) ? 'Total (Pay at Pickup)' : 'Total (Cash on Delivery)'}</dt>
                  <dd>{inr(Number(order.total))}</dd>
                </div>
              </dl>
            </Card>

            <AnimatePresence>
              {showReceipt && (
                <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 pt-12 sm:items-center sm:pt-4">
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => setShowReceipt(false)}
                    className="fixed inset-0 bg-ink/45 backdrop-blur-sm"
                  />
                  <motion.div
                    role="dialog"
                    aria-modal="true"
                    aria-label={`Receipt for ${order.order_number}`}
                    initial={{ opacity: 0, scale: 0.94, y: 16 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: 10 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className="relative z-10 w-full max-w-[360px]"
                  >
                    <button
                      ref={receiptCloseRef}
                      type="button"
                      onClick={() => setShowReceipt(false)}
                      aria-label="Close receipt popup"
                      className="absolute -right-2 -top-2 z-20 grid h-9 w-9 place-items-center rounded-full border border-berry/20 bg-cream text-berry shadow-soft transition hover:bg-pink"
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                    <ReceiptPrinter
                      store={business.name}
                      address={[
                        business.phone,
                        isPickupOrder(order) ? 'Self-Pickup · Pay at Kitchen' : 'Coimbatore · COD',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      orderNumber={order.order_number}
                      slotLabel={formatSlot(order.time_slot)}
                      date={formatDisplayDate(order.delivery_date)}
                      customerName={order.customer_name}
                      fulfillmentType={order.fulfillment_type}
                      items={(order.order_items ?? []).map((item) => ({
                        name: `${item.product_name} (${orderItemWeightLabel(Number(item.weight_kg), item.product_name)})`,
                        quantity: item.quantity,
                        price: Number(item.unit_price),
                        detail: item.egg === 'eggless' ? 'Eggless' : undefined,
                      }))}
                      subtotal={Number(order.subtotal)}
                      discountAmount={Number(order.discount_amount ?? 0)}
                      couponCode={order.coupon_code}
                      deliveryFee={Number(order.delivery_fee)}
                      total={Number(order.total)}
                      autoPrint
                    />
                  </motion.div>
                </div>
              )}
            </AnimatePresence>

            <div className="text-center">
              <ButtonLink to="/orders" variant="ghost">
                All my orders
              </ButtonLink>
            </div>
          </div>
        )}
      </div>
    </StripedSection>
  )
}
