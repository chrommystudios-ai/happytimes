import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Button, { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import LoginPanel from '../features/auth/LoginPanel'
import { useAuth } from '../features/auth/AuthContext'
import { useCart } from '../features/cart/CartContext'
import { formatDisplayDate, formatSlot } from '../features/checkout/dates'
import { useMenu } from '../features/menu/useMenu'
import { inr, weightLabel } from '../features/menu/pricing'
import {
  formatDateTimeIST,
  reorderAtCurrentPrices,
  STATUS_LABEL,
  type OrderRecord,
} from '../features/order/orderTypes'
import { supabase } from '../lib/supabase'

export default function Orders() {
  const { user, loading: authLoading, signOut } = useAuth()
  const { add } = useCart()
  const menu = useMenu()
  const nav = useNavigate()

  const [orders, setOrders] = useState<OrderRecord[]>([])
  const [egglessSurcharge, setEgglessSurcharge] = useState(0)
  const [loadedUid, setLoadedUid] = useState('')
  const [error, setError] = useState('')
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')

  const uid = user?.id
  const loading = Boolean(supabase && uid && loadedUid !== uid)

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
      if (qErr) {
        setError(qErr.message)
      } else {
        setError('')
        setOrders((data ?? []) as OrderRecord[])
      }
      if (s) setEgglessSurcharge(Number(s.eggless_surcharge ?? 0))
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
      .channel(`orders:${uid}`)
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

  return (
    <StripedSection className="min-h-[65vh] px-4 py-8">
      <div className="mx-auto max-w-3xl">
        <SectionTitle as="h1">My orders</SectionTitle>

        {authLoading ? (
          <Card className="mt-6">
            <p role="status">Checking sign-in status…</p>
          </Card>
        ) : !user ? (
          <div className="mt-6">
            <LoginPanel
              title="Sign in to see your orders"
              note="View past orders, track live status updates, reorder favourites, or cancel."
            />
          </div>
        ) : (
          <div className="mt-6 grid gap-5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-card bg-cream px-4 py-3 text-sm shadow-soft">
              <span>
                Signed in as <strong>{user.email}</strong>
              </span>
              <button type="button" onClick={signOut} className="font-bold text-berry underline">
                Sign out
              </button>
            </div>

            {notice && (
              <p role="status" className="rounded-xl bg-cream p-3 text-sm font-bold text-berry shadow-soft">
                {notice}
              </p>
            )}

            {loading ? (
              <Card>
                <p role="status">Loading your orders…</p>
              </Card>
            ) : error ? (
              <Card>
                <p role="alert" className="font-bold text-berry">{error}</p>
              </Card>
            ) : orders.length === 0 ? (
              <Card className="text-center">
                <p className="text-lg">You haven&apos;t placed any orders yet.</p>
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  <ButtonLink to="/menu">See the menu</ButtonLink>
                  <ButtonLink to="/builder" variant="ghost">Build a cake</ButtonLink>
                </div>
              </Card>
            ) : (
              orders.map((order) => (
                <Card key={order.id}>
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-ink/15 pb-3">
                    <div>
                      <p className="text-lg font-black text-berry">{order.order_number}</p>
                      <p className="text-xs text-ink/70">Placed {formatDateTimeIST(order.created_at)}</p>
                    </div>
                    <span className="rounded-full bg-berry px-3 py-1 text-xs font-bold text-white">
                      {STATUS_LABEL[order.status]}
                    </span>
                  </div>

                  <dl className="mt-3 grid gap-1 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="inline font-bold">Delivery: </dt>
                      <dd className="inline">
                        {formatDisplayDate(order.delivery_date)} ({formatSlot(order.time_slot)})
                      </dd>
                    </div>
                    <div>
                      <dt className="inline font-bold">Total: </dt>
                      <dd className="inline font-bold text-berry">
                        {inr(Number(order.total))} (Cash on Delivery)
                      </dd>
                    </div>
                  </dl>

                  <ul className="mt-3 space-y-1 border-t border-ink/10 pt-3 text-sm">
                    {(order.order_items ?? []).map((item) => {
                      const opts = Array.isArray(item.options) ? item.options.map((o) => o.name).join(', ') : ''
                      return (
                        <li key={item.id} className="flex justify-between gap-2">
                          <span>
                            {item.quantity} × {item.product_name} ({weightLabel(Number(item.weight_kg))})
                            {item.egg === 'eggless' ? ' · Eggless' : ''}
                            {opts ? ` · ${opts}` : ''}
                            {item.message ? ` · “${item.message}”` : ''}
                          </span>
                          <span className="font-bold">{inr(Number(item.unit_price) * item.quantity)}</span>
                        </li>
                      )
                    })}
                  </ul>

                  <p className="mt-2 text-xs text-ink/75">
                    {order.address}
                    {order.landmark ? `, ${order.landmark}` : ''} — {order.pincode}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <ButtonLink to={`/track/${order.id}`}>Track live</ButtonLink>
                    {order.order_items && order.order_items.length > 0 && (
                      <Button type="button" variant="ghost" onClick={() => onReorder(order)}>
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
