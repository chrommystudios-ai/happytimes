import { useEffect, useMemo, useState } from 'react'
import Button, { ButtonLink } from '../../components/ui/Button'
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

export interface AdminUserRow {
  id: string
  email: string
  full_name: string | null
  phone: string | null
  role: 'customer' | 'admin'
  created_at: string
  order_count: number
  total_spent: number
}

const PIPELINE: OrderStatus[] = [
  'placed',
  'confirmed',
  'baking',
  'decorating',
  'out_for_delivery',
  'delivered',
  'cancelled',
]

export default function AdminDashboard() {
  const [orders, setOrders] = useState<OrderRecord[]>([])
  const [users, setUsers] = useState<AdminUserRow[]>([])
  const [dailyCap, setDailyCap] = useState(5)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let alive = true

    const loadAll = async () => {
      const [{ data: o, error: oErr }, { data: u, error: uErr }, { data: s }] = await Promise.all([
        client
          .from('orders')
          .select('*, order_items(*)')
          .order('created_at', { ascending: false }),
        client.rpc('admin_list_users'),
        client.from('settings').select('daily_capacity').eq('id', 1).maybeSingle(),
      ])
      if (!alive) return
      if (oErr) setError(oErr.message)
      else setOrders((o ?? []) as OrderRecord[])
      if (!uErr && Array.isArray(u)) setUsers(u as AdminUserRow[])
      if (s) setDailyCap(Number(s.daily_capacity ?? 5))
      setLoading(false)
    }
    void loadAll()

    const ch = client
      .channel('admin-dashboard')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
        void loadAll()
      })
      .subscribe()

    return () => {
      alive = false
      void client.removeChannel(ch)
    }
  }, [])

  const today = istDate()

  const summary = useMemo(() => {
    const valid = orders.filter((o) => o.status !== 'cancelled')
    const newOrders = orders.filter((o) => o.status === 'placed')
    const todayOrders = valid.filter((o) => o.delivery_date === today)
    const activeKitchen = valid.filter((o) => o.status !== 'delivered')
    const revenue = valid.reduce((sum, o) => sum + Number(o.total), 0)
    const deliveredRevenue = orders
      .filter((o) => o.status === 'delivered')
      .reduce((sum, o) => sum + Number(o.total), 0)

    const countsByStatus: Record<OrderStatus, number> = {
      placed: 0,
      confirmed: 0,
      baking: 0,
      decorating: 0,
      out_for_delivery: 0,
      delivered: 0,
      cancelled: 0,
    }
    for (const o of orders) countsByStatus[o.status]++

    // Upcoming deliveries grouped by date (from today onwards)
    const upcomingMap = new Map<string, number>()
    for (const o of valid) {
      if (o.delivery_date >= today && o.status !== 'delivered') {
        upcomingMap.set(o.delivery_date, (upcomingMap.get(o.delivery_date) ?? 0) + 1)
      }
    }
    const upcoming = [...upcomingMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(0, 6)

    return {
      newOrders,
      todayCount: todayOrders.length,
      activeCount: activeKitchen.length,
      revenue,
      deliveredRevenue,
      countsByStatus,
      upcoming,
    }
  }, [orders, today])

  async function quickStatus(orderId: string, nextStatus: OrderStatus) {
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
      setNotice(`Order ${updated.order_number ?? ''} marked ${STATUS_LABEL[nextStatus]}.`)
      void supabase.functions
        .invoke('notify-owner', { body: { order_id: orderId, event: 'status_changed' } })
        .catch(() => {})
    }
  }

  if (loading) {
    return (
      <Card>
        <p role="status">Loading dashboard…</p>
      </Card>
    )
  }

  if (error) {
    return (
      <Card>
        <p role="alert" className="font-bold text-berry">
          {error}
        </p>
      </Card>
    )
  }

  return (
    <div className="grid gap-6">
      {notice && (
        <p role="status" className="rounded-xl bg-cream p-3 text-sm font-bold text-berry shadow-soft">
          {notice}
        </p>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Card className="!p-4">
          <p className="text-xs font-bold uppercase text-ink/60">New orders</p>
          <p className="mt-1 text-2xl font-black text-coral">{summary.newOrders.length}</p>
          <p className="mt-1 text-[11px] text-ink/70">Needs confirmation</p>
        </Card>

        <Card className="!p-4">
          <p className="text-xs font-bold uppercase text-ink/60">Today&apos;s load</p>
          <p className="mt-1 text-2xl font-black text-berry">
            {summary.todayCount} <span className="text-sm font-normal text-ink/60">/ {dailyCap}</span>
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-pink">
            <div
              className="h-full bg-berry"
              style={{ width: `${Math.min(100, dailyCap ? (summary.todayCount / dailyCap) * 100 : 0)}%` }}
            />
          </div>
        </Card>

        <Card className="!p-4">
          <p className="text-xs font-bold uppercase text-ink/60">Active orders</p>
          <p className="mt-1 text-2xl font-black text-berry">{summary.activeCount}</p>
          <p className="mt-1 text-[11px] text-ink/70">In kitchen / delivery</p>
        </Card>

        <Card className="!p-4">
          <p className="text-xs font-bold uppercase text-ink/60">Registered users</p>
          <p className="mt-1 text-2xl font-black text-berry">{users.length}</p>
          <p className="mt-1 text-[11px] text-ink/70">Customers &amp; admins</p>
        </Card>

        <Card className="col-span-2 !p-4 lg:col-span-1">
          <p className="text-xs font-bold uppercase text-ink/60">Order value (COD)</p>
          <p className="mt-1 text-2xl font-black text-berry">{inr(summary.revenue)}</p>
          <p className="mt-1 text-[11px] text-ink/70">Delivered: {inr(summary.deliveredRevenue)}</p>
        </Card>
      </div>

      {/* Status pipeline overview */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-black text-coral">Order pipeline</h2>
          <ButtonLink to="/admin/orders" variant="ghost">
            All orders ({orders.length})
          </ButtonLink>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {PIPELINE.map((st) => (
            <div key={st} className="rounded-xl bg-pink/45 px-3 py-2 text-center">
              <p className="text-xl font-black text-berry">{summary.countsByStatus[st]}</p>
              <p className="text-[11px] font-bold text-ink/80">{STATUS_LABEL[st]}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* New orders queue */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/15 pb-3">
          <div>
            <h2 className="text-lg font-black text-coral">New orders awaiting confirmation</h2>
            <p className="text-xs text-ink/70">Confirm orders quickly so customers see live updates on their tracker.</p>
          </div>
          <ButtonLink to="/admin/orders" variant="ghost">
            Manage all orders
          </ButtonLink>
        </div>

        {summary.newOrders.length === 0 ? (
          <p className="py-4 text-sm text-ink/75">No unconfirmed new orders right now.</p>
        ) : (
          <ul className="divide-y divide-ink/15">
            {summary.newOrders.map((order) => (
              <li key={order.id} className="grid gap-3 py-3 sm:grid-cols-[1fr_auto] sm:items-center">
                <div className="text-sm">
                  <p className="font-black text-berry">
                    {order.order_number} · {inr(Number(order.total))} (COD)
                  </p>
                  <p className="font-bold">
                    {order.customer_name} · {order.phone}
                  </p>
                  <p className="text-xs text-ink/75">
                    Delivery: {formatDisplayDate(order.delivery_date)} ({formatSlot(order.time_slot)}) · Placed{' '}
                    {formatDateTimeIST(order.created_at)}
                  </p>
                  <p className="mt-1 text-xs text-ink/80">
                    {(order.order_items ?? [])
                      .map((i) => `${i.quantity}× ${i.product_name} (${weightLabel(Number(i.weight_kg))})`)
                      .join(', ')}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    disabled={busyId === order.id}
                    onClick={() => void quickStatus(order.id, 'confirmed')}
                  >
                    {busyId === order.id ? 'Updating…' : 'Confirm'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={busyId === order.id}
                    onClick={() => void quickStatus(order.id, 'cancelled')}
                  >
                    Cancel
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Two columns: Upcoming deliveries + Recent users */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between gap-2 border-b border-ink/15 pb-3">
            <h2 className="text-lg font-black text-coral">Upcoming delivery schedule</h2>
            <ButtonLink to="/admin/settings" variant="ghost">
              Block dates
            </ButtonLink>
          </div>
          {summary.upcoming.length === 0 ? (
            <p className="py-4 text-sm text-ink/75">No upcoming active deliveries scheduled.</p>
          ) : (
            <ul className="divide-y divide-ink/10">
              {summary.upcoming.map(([date, count]) => (
                <li key={date} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="font-bold">
                    {formatDisplayDate(date)} {date === today ? '(Today)' : ''}
                  </span>
                  <span className="rounded-full bg-pink px-3 py-0.5 text-xs font-bold text-berry">
                    {count} / {dailyCap} booked
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-2 border-b border-ink/15 pb-3">
            <h2 className="text-lg font-black text-coral">Recent users</h2>
            <ButtonLink to="/admin/users" variant="ghost">
              All users ({users.length})
            </ButtonLink>
          </div>
          {users.length === 0 ? (
            <p className="py-4 text-sm text-ink/75">No registered users yet.</p>
          ) : (
            <ul className="divide-y divide-ink/10">
              {users.slice(0, 5).map((u) => (
                <li key={u.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-bold">{u.full_name || u.email}</p>
                    <p className="truncate text-xs text-ink/70">
                      {u.email}
                      {u.phone ? ` · ${u.phone}` : ''}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        u.role === 'admin' ? 'bg-berry text-white' : 'bg-pink text-berry'
                      }`}
                    >
                      {u.role}
                    </span>
                    <p className="mt-0.5 text-[11px] text-ink/70">
                      {u.order_count} orders · {inr(Number(u.total_spent))}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
