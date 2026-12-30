import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Calendar, Image as ImageIcon, MessageCircle, Search, X } from 'lucide-react'
import Card from '../../components/ui/Card'
import Select from '../../components/ui/Select'
import { ListPageSkeleton } from '../../components/ui/Skeleton'
import { formatDisplayDate, formatSlot, istDate } from '../../features/checkout/dates'
import { inr } from '../../features/menu/pricing'
import {
  displayOrderAddress,
  formatDateTimeIST,
  isPickupOrder,
  orderItemWeightLabel,
  statusLabelFor,
  type FulfillmentType,
  type OrderRecord,
  type OrderStatus,
} from '../../features/order/orderTypes'
import { readCache, writeCache } from '../../lib/cache'
import { useBusinessDetails } from '../../lib/siteConfig'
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

const FILTERS = [
  { id: 'new', label: 'New' },
  { id: 'active', label: 'Active' },
  { id: 'all', label: 'All' },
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

type OrdersCache = { orders: OrderRecord[]; dailyCap: number }

function buildCustomerWhatsAppUrl(order: OrderRecord, businessName: string): string | null {
  const digits = order.phone.replace(/\D/g, '')
  if (digits.length < 10) return null
  const waPhone = digits.length === 10 ? `91${digits}` : digits.startsWith('91') ? digits : `91${digits.slice(-10)}`
  const pickup = isPickupOrder(order)
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://happytimes.vercel.app'
  const trackUrl = `${origin}/track/${order.id}`

  let statusLine: string
  switch (order.status) {
    case 'out_for_delivery':
      statusLine = pickup
        ? `Your order ${order.order_number} is packed and READY FOR PICKUP at our Podanur kitchen!`
        : `Your order ${order.order_number} is OUT FOR DELIVERY and on the way to you!`
      break
    case 'delivered':
      statusLine = pickup
        ? `Thank you! Your order ${order.order_number} has been marked PICKED UP. Enjoy your celebration!`
        : `Your order ${order.order_number} has been DELIVERED! Thank you for celebrating with ${businessName}.`
      break
    case 'confirmed':
      statusLine = `Your order ${order.order_number} is CONFIRMED for ${formatDisplayDate(order.delivery_date)} (${formatSlot(order.time_slot)}).`
      break
    case 'baking':
      statusLine = `Update on ${order.order_number}: Your order is freshly baking in the oven!`
      break
    case 'decorating':
      statusLine = `Update on ${order.order_number}: We are adding the frosting & finishing touches now.`
      break
    case 'cancelled':
      statusLine = `Update regarding order ${order.order_number}: Your order has been cancelled.`
      break
    default:
      statusLine = `Hi ${order.customer_name}, we have received your order ${order.order_number} at ${businessName}!`
  }

  const lines = [
    `Hi ${order.customer_name},`,
    statusLine,
    `${pickup ? 'Pickup slot' : 'Delivery slot'}: ${formatDisplayDate(order.delivery_date)} (${formatSlot(order.time_slot)})`,
    pickup ? `Pickup at: ${displayOrderAddress(order)}` : null,
    order.status !== 'cancelled'
      ? `${pickup ? 'Pay at Pickup' : 'Total (COD)'}: ${inr(Number(order.total))}`
      : null,
    `Track order: ${trackUrl}`,
  ].filter(Boolean)

  return `https://wa.me/${waPhone}?text=${encodeURIComponent(lines.join('\n'))}`
}

export default function AdminOrders() {
  const business = useBusinessDetails()
  const cached = readCache<OrdersCache>('admin:orders')
  const [orders, setOrders] = useState<OrderRecord[]>(() => cached?.orders ?? [])
  const [dailyCap, setDailyCap] = useState(() => cached?.dailyCap ?? 20)
  const [loading, setLoading] = useState(!cached)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<OrderFilter>('active')
  const [fulfillmentFilter, setFulfillmentFilter] = useState<'all' | FulfillmentType>('all')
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
      const nextOrders = (data ?? []) as OrderRecord[]
      const nextCap = s ? Number(s.daily_capacity ?? 20) : dailyCap
      if (err) setError(err.message)
      else {
        setOrders(nextOrders)
        writeCache('admin:orders', { orders: nextOrders, dailyCap: nextCap })
      }
      if (s) setDailyCap(nextCap)
      setLoading(false)
    }
    void fetchAll()

    const ch = client
      .channel(`admin-orders-${crypto.randomUUID()}`)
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
      if (fulfillmentFilter !== 'all' && (o.fulfillment_type ?? 'delivery') !== fulfillmentFilter) return false
      if (filter === 'new' && o.status !== 'placed') return false
      if (filter === 'active' && (o.status === 'delivered' || o.status === 'cancelled')) return false
      if (filter === 'delivered' && o.status !== 'delivered') return false
      if (filter === 'cancelled' && o.status !== 'cancelled') return false
      if (!q) return true
      return (
        o.order_number.toLowerCase().includes(q) ||
        o.customer_name.toLowerCase().includes(q) ||
        o.phone.includes(q) ||
        o.pincode.includes(q) ||
        (isPickupOrder(o) ? 'pickup' : 'delivery').includes(q)
      )
    })
    const map = new Map<string, OrderRecord[]>()
    for (const o of filtered) {
      const list = map.get(o.delivery_date) ?? []
      list.push(o)
      map.set(o.delivery_date, list)
    }
    return [...map.entries()]
  }, [orders, filter, fulfillmentFilter, query])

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
      const existing = orders.find((o) => o.id === orderId)
      const ft = updated.fulfillment_type ?? existing?.fulfillment_type
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...updated } : o)))
      setNotice(`Updated ${updated.order_number ?? 'order'} to ${statusLabelFor(nextStatus, ft)}.`)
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

  if (loading) return <ListPageSkeleton tiles={4} rows={4} />
  if (error) return <Card><p role="alert" className="font-bold text-berry">{error}</p></Card>

  const activeIdx = FILTERS.findIndex((f) => f.id === filter)

  return (
    <div className="grid gap-5">
      {notice && (
        <div role="status" className="flex items-center justify-between gap-2 rounded-2xl bg-cream px-4 py-3 text-sm font-bold text-berry shadow-soft">
          <span>{notice}</span>
          <button type="button" aria-label="Dismiss" onClick={() => setNotice('')} className="rounded-full p-1 hover:bg-pink">
            <X size={15} />
          </button>
        </div>
      )}

      {/* Summary Tiles */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <div className="rounded-[20px] border border-berry/10 bg-[#FFE6E2] p-3.5 shadow-soft sm:p-4">
          <p className="text-xs font-bold text-ink/70">Today&apos;s deliveries</p>
          <p className="mt-1 text-xl font-black text-berry sm:text-2xl">
            {stats.todayCount} <span className="text-sm font-bold text-ink/55">/ {dailyCap}</span>
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-berry/15">
            <div
              className="h-full rounded-full bg-berry"
              style={{ width: `${Math.min(100, dailyCap ? (stats.todayCount / dailyCap) * 100 : 0)}%` }}
            />
          </div>
        </div>

        <div className="rounded-[20px] border border-berry/10 bg-[#FBEED3] p-3.5 shadow-soft sm:p-4">
          <p className="text-xs font-bold text-ink/70">Pending confirm</p>
          <p className="mt-1 text-xl font-black text-berry sm:text-2xl">{stats.placedCount}</p>
        </div>

        <div className="rounded-[20px] border border-berry/10 bg-cream p-3.5 shadow-soft sm:p-4">
          <p className="text-xs font-bold text-ink/70">Active orders</p>
          <p className="mt-1 text-xl font-black text-berry sm:text-2xl">{stats.activeCount}</p>
        </div>

        <div className="rounded-[20px] border border-berry/10 bg-[#FAD3D7] p-3.5 shadow-soft sm:p-4">
          <p className="text-xs font-bold text-ink/70">Order value (COD)</p>
          <p className="mt-1 text-xl font-black text-berry sm:text-2xl">{inr(stats.revenue)}</p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="no-scrollbar max-w-full overflow-x-auto">
          <div className="relative inline-grid grid-cols-5 rounded-full bg-berry/10 p-1" role="tablist" aria-label="Filter orders">
            <span className="pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-8px)/5)]" aria-hidden="true">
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
                className={`relative z-[1] h-8 whitespace-nowrap rounded-full px-3 text-xs font-bold transition-colors sm:px-3.5 ${
                  filter === f.id ? 'text-white' : 'text-berry/80 hover:text-berry'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full bg-cream p-1 shadow-soft" role="group" aria-label="Filter by fulfillment">
            {(
              [
                { id: 'all', label: 'All types' },
                { id: 'delivery', label: 'Delivery' },
                { id: 'pickup', label: 'Self-Pickup' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={fulfillmentFilter === opt.id}
                onClick={() => setFulfillmentFilter(opt.id)}
                className={`h-8 rounded-full px-3 text-xs font-bold transition ${
                  fulfillmentFilter === opt.id ? 'bg-berry text-white shadow-soft' : 'text-berry/80 hover:bg-pink/50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <span className="sr-only">Search orders</span>
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/45" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search HT-#, customer, phone…"
              className="h-10 w-full rounded-full border border-ink/15 bg-cream pl-9 pr-4 text-sm shadow-soft focus:border-berry focus:outline-none"
            />
          </label>
        </div>
      </div>

      {/* Grouped Orders */}
      {grouped.length === 0 ? (
        <Card>
          <p className="py-6 text-center text-sm text-ink/65">No orders match this filter.</p>
        </Card>
      ) : (
        grouped.map(([date, list]) => (
          <section key={date} className="grid gap-3">
            <h2 className="flex items-center justify-between rounded-full bg-cream px-4 py-2 text-sm font-black text-coral shadow-soft">
              <span className="inline-flex items-center gap-2">
                <Calendar size={14} className="text-berry" aria-hidden="true" />
                {formatDisplayDate(date)}
              </span>
              <span className="rounded-full bg-pink/70 px-2.5 py-0.5 text-xs font-bold text-berry">
                {list.length} order{list.length > 1 ? 's' : ''}
              </span>
            </h2>

            {list.map((order) => {
              const waUrl = buildCustomerWhatsAppUrl(order, business.name)
              return (
              <Card key={order.id} className="grid gap-3">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink/10 pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-lg font-black text-berry">{order.order_number}</p>
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${STATUS_BADGE[order.status]}`}>
                        {statusLabelFor(order.status, order.fulfillment_type)}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          isPickupOrder(order) ? 'bg-[#DFF2E6] text-[#1D6B4A]' : 'bg-pink/70 text-berry'
                        }`}
                      >
                        {isPickupOrder(order) ? 'Self-Pickup' : 'Home Delivery'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-ink/65">
                      Slot {formatSlot(order.time_slot)} · Placed {formatDateTimeIST(order.created_at)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-ink/75">
                    <span>Status</span>
                    <Select
                      variant="pill"
                      ariaLabel={`Status for ${order.order_number}`}
                      value={order.status}
                      disabled={busyId === order.id}
                      onChange={(next) => void onStatusChange(order.id, next as OrderStatus)}
                      options={ALL_STATUSES.map((s) => ({
                        value: s,
                        label: statusLabelFor(s, order.fulfillment_type),
                      }))}
                    />
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`WhatsApp ${order.customer_name} about ${order.order_number}`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#1D6B4A]/20 bg-[#DFF2E6] px-3.5 text-xs font-bold text-[#1D6B4A] transition hover:bg-[#CEEAD9]"
                      >
                        <MessageCircle size={13} aria-hidden="true" />
                        WhatsApp Customer
                      </a>
                    )}
                  </div>
                </div>

                <div className="grid gap-2 text-sm sm:grid-cols-2">
                  <div>
                    <p className="font-bold text-ink">
                      {order.customer_name} · <span className="font-semibold text-ink/80">{order.phone}</span>
                    </p>
                    <p className="text-xs text-ink/75">
                      {isPickupOrder(order) ? 'Pickup: ' : ''}
                      {displayOrderAddress(order)}
                      {order.landmark ? `, ${order.landmark}` : ''} — {order.pincode}
                    </p>
                  </div>

                  <div className="sm:text-right">
                    <p className="font-black text-berry">
                      {inr(Number(order.total))} ({isPickupOrder(order) ? 'Pay at Pickup' : 'COD'})
                    </p>
                    {Number(order.discount_amount ?? 0) > 0 && (
                      <p className="mt-0.5 inline-block rounded-full bg-pink/65 px-2.5 py-0.5 text-[11px] font-bold text-berry">
                        Coupon {order.coupon_code ? `${order.coupon_code} ` : ''}(-{inr(Number(order.discount_amount))})
                      </p>
                    )}
                    {order.loyalty_reward_applied && (
                      <p className="mt-0.5 inline-block rounded-full bg-[#DFF2E6] px-2.5 py-0.5 text-[11px] font-bold text-[#1D6B4A]">
                        Loyalty Reward · 6 stamps redeemed
                      </p>
                    )}
                    {(order.occasion || order.person_name) && (
                      <p className="mt-0.5 text-xs text-ink/70">
                        {order.occasion} {order.occasion_date ? `(${order.occasion_date})` : ''}{' '}
                        {order.person_name ? `for ${order.person_name}` : ''}
                      </p>
                    )}
                    {order.notes && <p className="mt-0.5 text-xs text-ink/70">Note: {order.notes}</p>}
                  </div>
                </div>

                <ul className="space-y-2 border-t border-ink/10 pt-2.5 text-sm">
                  {(order.order_items ?? []).map((item) => {
                    const opts = Array.isArray(item.options) ? item.options.map((o) => o.name).join(', ') : ''
                    const photoUrl = item.reference_photo_path ? photos[item.reference_photo_path] : undefined
                    return (
                      <li key={item.id} className="rounded-xl bg-pink/35 p-3">
                        <div className="flex justify-between gap-2">
                          <span className="font-bold text-ink">
                            {item.quantity} × {item.product_name} ({orderItemWeightLabel(Number(item.weight_kg), item.product_name)})
                          </span>
                          <span className={`font-black ${Number(item.unit_price) === 0 ? 'text-[#1D6B4A]' : 'text-berry'}`}>
                            {Number(item.unit_price) === 0 ? 'Free (Reward)' : inr(Number(item.unit_price) * item.quantity)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-ink/75">
                          {item.egg === 'eggless' ? 'Eggless' : 'With egg'}
                          {opts ? ` · ${opts}` : ''}
                          {item.message ? ` · Message: “${item.message}”` : ''}
                          {item.message_colour ? ` (${item.message_colour})` : ''}
                        </p>
                        {item.item_notes && <p className="mt-0.5 text-xs text-ink/70">{item.item_notes}</p>}
                        {item.reference_photo_path && (
                          <div className="mt-2">
                            {photoUrl ? (
                              <a href={photoUrl} target="_blank" rel="noreferrer">
                                <img
                                  src={photoUrl}
                                  alt={`Reference photo for ${item.product_name}`}
                                  className="max-h-40 rounded-lg border border-ink/15 object-contain"
                                />
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void loadPhoto(item.reference_photo_path!)}
                                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-berry/25 bg-white px-3 text-xs font-bold text-berry transition hover:bg-pink"
                              >
                                <ImageIcon size={13} aria-hidden="true" />
                                View reference photo
                              </button>
                            )}
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </Card>
              )
            })}
          </section>
        ))
      )}
    </div>
  )
}
