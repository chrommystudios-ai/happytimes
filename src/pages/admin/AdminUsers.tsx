import { useEffect, useMemo, useState } from 'react'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import { useAuth } from '../../features/auth/AuthContext'
import { inr } from '../../features/menu/pricing'
import { formatDateTimeIST } from '../../features/order/orderTypes'
import { supabase } from '../../lib/supabase'
import type { AdminUserRow } from './AdminDashboard'

export default function AdminUsers() {
  const { user: currentUser } = useAuth()
  const [users, setUsers] = useState<AdminUserRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | 'customer' | 'admin'>('all')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!supabase) return
    let alive = true
    void supabase.rpc('admin_list_users').then(({ data, error: err }) => {
      if (!alive) return
      if (err) setError(err.message)
      else setUsers((data ?? []) as AdminUserRow[])
      setLoading(false)
    })
    return () => {
      alive = false
    }
  }, [])

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false
      if (!q) return true
      return (
        u.email.toLowerCase().includes(q) ||
        (u.full_name ?? '').toLowerCase().includes(q) ||
        (u.phone ?? '').includes(q)
      )
    })
  }, [users, query, roleFilter])

  async function toggleRole(u: AdminUserRow) {
    if (!supabase) return
    const nextRole = u.role === 'admin' ? 'customer' : 'admin'
    setBusyId(u.id)
    setNotice('')
    const { error: err } = await supabase.rpc('admin_set_user_role', {
      p_user_id: u.id,
      p_role: nextRole,
    })
    setBusyId(null)
    if (err) {
      setNotice(err.message)
      return
    }
    setUsers((prev) => prev.map((row) => (row.id === u.id ? { ...row, role: nextRole } : row)))
    setNotice(`Updated ${u.email} to ${nextRole}.`)
  }

  const chip = (active: boolean) =>
    `min-h-[40px] rounded-full px-4 text-xs font-bold ${
      active ? 'bg-berry text-white' : 'bg-cream text-berry shadow-soft'
    }`

  if (loading) return <Card><p role="status">Loading users…</p></Card>
  if (error) return <Card><p role="alert" className="font-bold text-berry">{error}</p></Card>

  return (
    <div className="grid gap-5">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
        <label className="block">
          <span className="sr-only">Search users</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, email, or phone"
            className="min-h-[44px] w-full rounded-full border border-ink/25 bg-cream px-5 text-sm"
          />
        </label>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter users by role">
          {(['all', 'customer', 'admin'] as const).map((r) => (
            <button key={r} type="button" className={chip(roleFilter === r)} onClick={() => setRoleFilter(r)}>
              {r === 'all' ? `All (${users.length})` : r === 'customer' ? 'Customers' : 'Admins'}
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <p role="status" className="rounded-xl bg-cream p-3 text-sm font-bold text-berry shadow-soft">
          {notice}
        </p>
      )}

      {shown.length === 0 ? (
        <Card><p>No users match your search.</p></Card>
      ) : (
        <div className="grid gap-3">
          {shown.map((u) => {
            const isSelf = u.id === currentUser?.id
            return (
              <Card key={u.id} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
                <div className="text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-black text-coral">{u.full_name || 'No name yet'}</p>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        u.role === 'admin' ? 'bg-berry text-white' : 'bg-pink text-berry'
                      }`}
                    >
                      {u.role}
                    </span>
                    {isSelf && <span className="text-xs font-bold text-ink/60">(You)</span>}
                  </div>
                  <p className="text-ink/80">
                    {u.email}
                    {u.phone ? ` · ${u.phone}` : ' · No phone yet'}
                  </p>
                  <p className="mt-1 text-xs text-ink/65">
                    Joined {formatDateTimeIST(u.created_at)} · {u.order_count} orders · Total{' '}
                    {inr(Number(u.total_spent))}
                  </p>
                </div>

                <div>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={isSelf || busyId === u.id}
                    onClick={() => void toggleRole(u)}
                  >
                    {busyId === u.id
                      ? 'Updating…'
                      : u.role === 'admin'
                        ? 'Demote to customer'
                        : 'Make admin'}
                  </Button>
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
