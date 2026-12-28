import { useEffect, useMemo, useState } from 'react'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import { formatDisplayDate, formatSlot, istDate } from '../../features/checkout/dates'
import { inr, weightLabel } from '../../features/menu/pricing'
import {
  formatDateTimeIST,
  STATUS_LABEL,
  type OrderRecord,
  type OrderStatus,
} from '../../features/order/orderTypes'
import { supabase } from '../../lib/supabase'

const ALL_STATUSES: OrderStatus[] = [
  'placed',
  'confirmed',
  'baking',
  'decorating',
  'out_for_delivery',
  'delivered',
  'cancelled',
]

export default function AdminOrders() {
  const [orders, setOrders] = useState<OrderRecord[]>([])
  const [dailyCap, setDailyCap] = useState(5)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'new' | 'active' | 'all' | 'delivered' | 'cancelled'>('active')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [photos, setPhotos] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let alive = true

    const fetchAll = async () => {
      const [{ data, error: err }, { data: s }] = await Promise.all([
        client
          .from('orders')
          .select('*, order_items(*)')
          .order('delivery_date', { ascending: true })
          .order('created_at', { ascending: false }),
        client.from('settings').select('daily_capacity').eq('id', 1).maybeSingle(),
      ])
      if (!alive) return
      if (err) setError(err.message)
      else setOrders((data ?? []) as OrderRecord[])
      if (s) setDailyCap(Number(s.daily_capacity ?? 5))
      setLoading(false)
    }
    void fetchAll()

    const ch = client
      .channel('admin-orders')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
        void fetchAll()
      })
      .subscribe()

    return () => {
      alive = false
      void client.removeChannel(ch)
    }
  }, [])

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = orders.filter((o) => {
      if (filter === 'new' && o.status !== 'placed') return false
      if (filter === 'active' && (o.status === 'delivered' || o.status === 'cancelled')) return false
      if (filter === 'delivered' && o.status !== 'delivered') return false
      if (filter === 'cancelled' && o.status !== 'cancelled') return false
      if (!q) return true
      return (
        o.order_number.toLowerCase().includes(q) ||
        o.customer_name.toLowerCase().includes(q) ||
        o.phone.includes(q) ||
        o.pincode.includes(q)
      )
    })
    const map = new Map<string, OrderRecord[]>()
    for (const o of filtered) {
      const list = map.get(o.delivery_date) ?? []
      list.push(o)
      map.set(o.delivery_date, list)
    }
    return [...map.entries()]
  }, [orders, filter, query])

  async function onStatusChange(orderId: string, nextStatus: OrderStatus) {
    if (!supabase) return
    setBusyId(orderId)
    setNotice('')
    const { data, error: err } = await supabase.rpc('set_order_status', {
      p_order_id: orderId,
      p_status: nextStatus,
    })
    setBusyId(null)
    if (err) {
      setNotice(err.message)
    } else if (data) {
      const updated = data as Partial<OrderRecord>
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...updated } : o)))
      setNotice(`Updated ${updated.order_number ?? 'order'} to ${STATUS_LABEL[nextStatus]}.`)
      void supabase.functions
        .invoke('notify-owner', { body: { order_id: orderId, event: 'status_changed' } })
        .catch(() => {})
    }
  }

  async function loadPhoto(path: string) {
    if (!supabase || photos[path]) return
    const { data, error: err } = await supabase.storage.from('reference-photos').createSignedUrl(path, 3600)
    if (err || !data?.signedUrl) {
      setNotice(err?.message ?? 'Could not open reference photo.')
      return
    }
    setPhotos((prev) => ({ ...prev, [path]: data.signedUrl }))
  }

  const chip = (active: boolean) =>
    `min-h-[40px] rounded-full px-4 text-xs font-bold ${active ? 'bg-berry text-white' : 'bg-cream text-berry shadow-soft'}`

  const stats = useMemo(() => {
    const today = istDate()
    const valid = orders.filter((o) => o.status !== 'cancelled')
    return {
      todayCount: valid.filter((o) => o.delivery_date === today).length,
      placedCount: orders.filter((o) => o.status === 'placed').length,
      activeCount: valid.filter((o) => o.status !== 'delivered').length,
      revenue: valid.reduce((sum, o) => sum + Number(o.total), 0),
    }
  }, [orders])

  if (loading) return <Card><p role="status">Loading orders…</p></Card>
  if (error) return <Card><p role="alert" className="font-bold text-berry">{error}</p></Card>

  return (
    <div className="grid gap-5">
      {/* Dashboard KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="!p-4">
          <p className="text-xs font-bold uppercase text-ink/60">Today&apos;s deliveries</p>
          <p className="mt-1 text-2xl font-black text-berry">
            {stats.todayCount} <span className="text-sm font-normal text-ink/60">/ {dailyCap}</span>
          </p>
        </Card>
        <Card className="!p-4">
          <p className="text-xs font-bold uppercase text-ink/60">Pending confirm</p>
          <p className="mt-1 text-2xl font-black text-coral">{stats.placedCount}</p>
        </Card>
        <Card className="!p-4">
          <p className="text-xs font-bold uppercase text-ink/60">Active orders</p>
          <p className="mt-1 text-2xl font-black text-berry">{stats.activeCount}</p>
        </Card>
        <Card className="!p-4">
          <p className="text-xs font-bold uppercase text-ink/60">Total (COD)</p>
          <p className="mt-1 text-2xl font-black text-berry">{inr(stats.revenue)}</p>
        </Card>
      </div>
      <div className="grid gap-3">
        <label className="block">
          <span className="sr-only">Search orders</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by HT-order number, name, phone, or pincode"
            className="min-h-[44px] w-full rounded-full border border-ink/25 bg-cream px-5 text-sm"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter orders">
            {(['new', 'active', 'all', 'delivered', 'cancelled'] as const).map((f) => (
              <button key={f} type="button" className={chip(filter === f)} onClick={() => setFilter(f)}>
                {f === 'new' ? 'New' : f === 'active' ? 'Active' : f === 'all' ? 'All' : STATUS_LABEL[f]}
              </button>
            ))}
          </div>
          <span className="text-xs font-bold text-ink/70">{orders.length} total orders</span>
        </div>
      </div>

      {notice && (
        <p role="status" className="rounded-xl bg-cream p-3 text-sm font-bold text-berry shadow-soft">
          {notice}
        </p>
      )}

      {grouped.length === 0 ? (
        <Card><p>No orders match this filter.</p></Card>
      ) : (
        grouped.map(([date, list]) => (
          <section key={date} className="grid gap-3">
            <h2 className="flex items-center justify-between rounded-full bg-cream px-4 py-2 text-sm font-black text-coral shadow-soft">
              <span>{formatDisplayDate(date)}</span>
              <span className="text-berry">{list.length} order{list.length > 1 ? 's' : ''}</span>
            </h2>

            {list.map((order) => (
              <Card key={order.id} className="grid gap-3">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink/15 pb-3">
                  <div>
                    <p className="text-lg font-black text-berry">{order.order_number}</p>
                    <p className="text-xs text-ink/70">
                      Slot {formatSlot(order.time_slot)} · Placed {formatDateTimeIST(order.created_at)}
                    </p>
                  </div>

                  <label className="flex items-center gap-2 text-xs font-bold">
                    <span>Status</span>
                    <select
                      aria-label={`Status for ${order.order_number}`}
                      value={order.status}
                      disabled={busyId === order.id}
                      onChange={(e) => void onStatusChange(order.id, e.target.value as OrderStatus)}
                      className="min-h-[40px] rounded-full border border-berry bg-white px-3 font-bold text-berry"
                    >
                      {ALL_STATUSES.map((s) => (
                        <option key={s} value={s}>{STATUS_LABEL[s]}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid gap-2 text-sm sm:grid-cols-2">
                  <div>
                    <p className="font-bold">{order.customer_name} · {order.phone}</p>
                    <p className="text-ink/80">
                      {order.address}
                      {order.landmark ? `, ${order.landmark}` : ''} — {order.pincode}
                    </p>
                  </div>
                  <div className="sm:text-right">
                    <p className="font-black text-berry">{inr(Number(order.total))} (COD)</p>
                    {(order.occasion || order.person_name) && (
                      <p className="text-xs text-ink/75">
                        {order.occasion} {order.occasion_date ? `(${order.occasion_date})` : ''}{' '}
                        {order.person_name ? `for ${order.person_name}` : ''}
                      </p>
                    )}
                    {order.notes && <p className="text-xs text-ink/75">Note: {order.notes}</p>}
                  </div>
                </div>

                <ul className="space-y-2 border-t border-ink/10 pt-2 text-sm">
                  {(order.order_items ?? []).map((item) => {
                    const opts = Array.isArray(item.options) ? item.options.map((o) => o.name).join(', ') : ''
                    const photoUrl = item.reference_photo_path ? photos[item.reference_photo_path] : undefined
                    return (
                      <li key={item.id} className="rounded-xl bg-pink/40 p-2.5">
                        <div className="flex justify-between gap-2">
                          <span className="font-bold">
                            {item.quantity} × {item.product_name} ({weightLabel(Number(item.weight_kg))})
                          </span>
                          <span className="font-bold text-berry">
                            {inr(Number(item.unit_price) * item.quantity)}
                          </span>
                        </div>
                        <p className="text-xs text-ink/80">
                          {item.egg === 'eggless' ? 'Eggless' : 'With egg'}
                          {opts ? ` · ${opts}` : ''}
                          {item.message ? ` · Message: “${item.message}”` : ''}
                          {item.message_colour ? ` (${item.message_colour})` : ''}
                        </p>
                        {item.item_notes && <p className="text-xs text-ink/75">{item.item_notes}</p>}
                        {item.reference_photo_path && (
                          <div className="mt-2">
                            {photoUrl ? (
                              <a href={photoUrl} target="_blank" rel="noreferrer">
                                <img
                                  src={photoUrl}
                                  alt="Customer reference"
                                  className="max-h-40 rounded-lg border border-ink/20 object-contain"
                                />
                              </a>
                            ) : (
                              <Button
                                type="button"
                                variant="ghost"
                                onClick={() => void loadPhoto(item.reference_photo_path!)}
                              >
                                View reference photo
                              </Button>
                            )}
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </Card>
            ))}
          </section>
        ))
      )}
    </div>
  )
}
