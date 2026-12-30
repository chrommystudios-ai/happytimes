import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Calendar, RotateCcw, Search, X } from 'lucide-react'
import Button, { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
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
  type OrderStatus,
} from '../features/order/orderTypes'
import { readCache, writeCache } from '../lib/cache'
import { supabase } from '../lib/supabase'

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
] as const

type OrderFilter = (typeof FILTERS)[number]['id']

const STATUS_BADGE: Record<OrderStatus, string> = {
  placed: 'bg-[#FBEED3] text-[#85580A]',
  confirmed: 'bg-pink/80 text-berry',
  baking: 'bg-[#FFE6E2] text-coral',
  decorating: 'bg-[#FAD3D7] text-berry',
  out_for_delivery: 'bg-[#D6E8F5] text-[#1D5578]',
  delivered: 'bg-[#DFF2E6] text-[#1D6B4A]',
  cancelled: 'bg-ink/10 text-ink/60',
}

const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1]

export default function Orders() {
  const { user, loading: authLoading } = useAuth()
  const { add } = useCart()
  const menu = useMenu()
  const nav = useNavigate()

  const uid = user?.id
  const cached = uid ? readCache<{ orders: OrderRecord[]; eggless: number }>(`user:orders:${uid}`) : undefined
  const [orders, setOrders] = useState<OrderRecord[]>(() => cached?.orders ?? [])
  const [egglessSurcharge, setEgglessSurcharge] = useState(() => cached?.eggless ?? 0)
  const [loadedUid, setLoadedUid] = useState(() => (cached && uid ? uid : ''))
  const [error, setError] = useState('')
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [filter, setFilter] = useState<OrderFilter>('all')
  const [query, setQuery] = useState('')

  const loading = Boolean(supabase && uid && loadedUid !== uid && !cached)

  useEffect(() => {
    if (!supabase || !uid) return
    let alive = true

    void (async () => {
      const [{ data, error: qErr }, { data: s }] = await Promise.all([
        supabase
          .from('orders')
          .select('*, order_items(*)')
          .order('created_at', { ascending: false }),
        supabase.from('settings').select('eggless_surcharge').eq('id', 1).maybeSingle(),
      ])
      if (!alive) return
      const nextOrders = (data ?? []) as OrderRecord[]
      const nextEgg = s ? Number(s.eggless_surcharge ?? 0) : egglessSurcharge
      if (qErr) {
        setError(qErr.message)
      } else {
        setError('')
        setOrders(nextOrders)
        writeCache(`user:orders:${uid}`, { orders: nextOrders, eggless: nextEgg })
      }
      if (s) setEgglessSurcharge(nextEgg)
      setLoadedUid(uid)
    })()

    return () => {
      alive = false
    }
  }, [uid])

  // Live status updates for the customer's orders
  useEffect(() => {
    if (!supabase || !uid) return
    const client = supabase
    const channel = client
      .channel(`orders:${uid}:${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders', filter: `user_id=eq.${uid}` },
        (payload) => {
          const next = payload.new as Partial<OrderRecord> & { id: string }
          setOrders((prev) => prev.map((o) => (o.id === next.id ? { ...o, ...next } : o)))
        },
      )
      .subscribe()

    return () => {
      void client.removeChannel(channel)
    }
  }, [uid])

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return orders.filter((o) => {
      if (filter === 'active' && (o.status === 'delivered' || o.status === 'cancelled')) return false
      if (filter === 'delivered' && o.status !== 'delivered') return false
      if (filter === 'cancelled' && o.status !== 'cancelled') return false
      if (!q) return true
      return (
        o.order_number.toLowerCase().includes(q) ||
        (o.order_items ?? []).some((i) => i.product_name.toLowerCase().includes(q))
      )
    })
  }, [orders, filter, query])

  async function onCancel(orderId: string) {
    if (!supabase || busyId) return
    setBusyId(orderId)
    setNotice('')
    const { data, error: err } = await supabase.rpc('cancel_order', { p_order_id: orderId })
    setBusyId(null)
    setConfirmId(null)
    if (err) {
      setNotice(err.message)
    } else if (data) {
      const updated = data as Partial<OrderRecord>
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...updated } : o)))
      setNotice(`Order ${updated.order_number ?? ''} cancelled.`)
    }
  }

  function onReorder(order: OrderRecord) {
    if (!order.order_items?.length) return
    const res = reorderAtCurrentPrices(order.order_items, menu, egglessSurcharge, add)
    if (res.added === 0) {
      setNotice('None of the items from that order are currently available on the menu.')
      return
    }
    if (res.skipped.length) {
      setNotice(`Added ${res.added} item(s). Currently unavailable: ${res.skipped.join(', ')}.`)
    }
    nav('/checkout')
  }

  const activeIdx = FILTERS.findIndex((f) => f.id === filter)

  return (
    <StripedSection className="min-h-[65vh] px-4 py-8">
      <div className="mx-auto w-full min-w-0 max-w-3xl">
        <SectionTitle as="h1">My orders</SectionTitle>

        {authLoading ? (
          <div className="mt-6">
            <ListPageSkeleton tiles={0} rows={3} />
          </div>
        ) : !user ? (
          <div className="mt-6">
            <LoginPanel
              title="Sign in to see your orders"
              note="View past orders, track live status updates, reorder favourites, or cancel."
            />
          </div>
        ) : (
          <div className="mt-6 grid gap-5">
            {notice && (
              <div role="status" className="flex items-center justify-between gap-2 rounded-2xl bg-cream px-4 py-3 text-sm font-bold text-berry shadow-soft">
                <span>{notice}</span>
                <button type="button" aria-label="Dismiss" onClick={() => setNotice('')}>
                  <X size={15} />
                </button>
              </div>
            )}

            {orders.length > 0 && (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="no-scrollbar max-w-full overflow-x-auto">
                  <div className="relative inline-grid grid-cols-4 rounded-full bg-berry/10 p-1" role="tablist" aria-label="Filter my orders">
                  <span className="pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-8px)/4)]" aria-hidden="true">
                    <motion.span
                      className="block h-full rounded-full bg-berry shadow-soft"
                      initial={false}
                      animate={{ x: `${activeIdx * 100}%` }}
                      transition={{ duration: 0.4, ease: EXPO }}
                    />
                  </span>
                  {FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      role="tab"
                      aria-selected={filter === f.id}
                      onClick={() => setFilter(f.id)}
                      className={`relative z-[1] h-8 rounded-full px-3 text-xs font-bold transition-colors sm:px-3.5 ${
                        filter === f.id ? 'text-white' : 'text-berry/80 hover:text-berry'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                  </div>
                </div>

                <label className="relative w-full sm:max-w-xs">
                  <span className="sr-only">Search orders</span>
                  <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/45" aria-hidden="true" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search HT-# or cake…"
                    className="h-10 w-full rounded-full border border-ink/15 bg-cream pl-9 pr-4 text-sm shadow-soft focus:border-berry focus:outline-none"
                  />
                </label>
              </div>
            )}

            {loading ? (
              <ListPageSkeleton tiles={0} rows={3} />
            ) : error ? (
              <Card>
                <p role="alert" className="font-bold text-berry">{error}</p>
              </Card>
            ) : orders.length === 0 ? (
              <Card className="text-center">
                <p className="text-lg font-bold text-ink">You haven&apos;t placed any orders yet.</p>
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  <ButtonLink to="/menu">See the menu</ButtonLink>
                  <ButtonLink to="/builder" variant="ghost">Build a cake</ButtonLink>
                </div>
              </Card>
            ) : shown.length === 0 ? (
              <Card>
                <p className="py-4 text-center text-sm text-ink/65">No orders match this filter.</p>
              </Card>
            ) : (
              shown.map((order) => (
                <Card key={order.id} className="grid gap-3">
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-ink/10 pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-lg font-black text-berry">{order.order_number}</p>
                        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${STATUS_BADGE[order.status]}`}>
                          {statusLabelFor(order.status, order.fulfillment_type)}
                        </span>
                        <span className="rounded-full bg-pink/70 px-2.5 py-0.5 text-[11px] font-bold text-berry">
                          {isPickupOrder(order) ? 'Self-Pickup' : 'Delivery'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-ink/65">Placed {formatDateTimeIST(order.created_at)}</p>
                    </div>

                    <div className="text-right">
                      <p className="text-base font-black text-berry">{inr(Number(order.total))}</p>
                      <p className="text-[11px] font-bold text-ink/60">
                        {isPickupOrder(order) ? 'Pay at Pickup' : 'Cash on Delivery'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-ink/75">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-pink/55 px-3 py-1 text-berry">
                      <Calendar size={12} aria-hidden="true" />
                      {formatDisplayDate(order.delivery_date)} · {formatSlot(order.time_slot)}
                    </span>
                    {Number(order.discount_amount ?? 0) > 0 && (
                      <span className="rounded-full bg-[#DFF2E6] px-2.5 py-1 text-[11px] font-bold text-[#1D6B4A]">
                        Saved {inr(Number(order.discount_amount))} {order.coupon_code ? `(${order.coupon_code})` : ''}
                      </span>
                    )}
                  </div>

                  <ul className="space-y-2 rounded-2xl bg-pink/30 p-3 text-sm">
                    {(order.order_items ?? []).map((item) => {
                      const opts = Array.isArray(item.options) ? item.options.map((o) => o.name).join(', ') : ''
                      return (
                        <li key={item.id} className="flex justify-between gap-2">
                          <span className="text-xs font-semibold text-ink/85 sm:text-sm">
                            {item.quantity} × {item.product_name} ({orderItemWeightLabel(Number(item.weight_kg), item.product_name)})
                            {item.egg === 'eggless' ? ' · Eggless' : ''}
                            {opts ? ` · ${opts}` : ''}
                            {item.message ? ` · “${item.message}”` : ''}
                          </span>
                          <span className={`shrink-0 font-black ${Number(item.unit_price) === 0 ? 'text-[#1D6B4A]' : 'text-berry'}`}>
                            {Number(item.unit_price) === 0 ? 'Free' : inr(Number(item.unit_price) * item.quantity)}
                          </span>
                        </li>
                      )
                    })}
                  </ul>

                  <p className="text-xs text-ink/70">
                    {isPickupOrder(order) ? 'Pickup location: ' : ''}
                    {displayOrderAddress(order)}
                    {order.landmark ? `, ${order.landmark}` : ''} — {order.pincode}
                  </p>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <ButtonLink to={`/track/${order.id}`}>Track live</ButtonLink>
                    {order.order_items && order.order_items.some((i) => Number(i.unit_price) > 0) && (
                      <Button type="button" variant="ghost" onClick={() => onReorder(order)}>
                        <RotateCcw size={14} className="mr-1.5" aria-hidden="true" />
                        Reorder
                      </Button>
                    )}
                    {order.status === 'placed' && confirmId !== order.id && (
                      <Button type="button" variant="ghost" onClick={() => setConfirmId(order.id)}>
                        Cancel
                      </Button>
                    )}
                    {order.status === 'placed' && confirmId === order.id && (
                      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-pink/70 p-2">
                        <span className="text-xs font-bold">Cancel {order.order_number}?</span>
                        <Button type="button" onClick={() => onCancel(order.id)} disabled={busyId === order.id}>
                          {busyId === order.id ? 'Cancelling…' : 'Yes, cancel'}
                        </Button>
                        <Button type="button" variant="ghost" onClick={() => setConfirmId(null)}>
                          Keep
                        </Button>
                      </div>
                    )}
                  </div>
                </Card>
              ))
            )}
          </div>
        )}
      </div>
    </StripedSection>
  )
}
