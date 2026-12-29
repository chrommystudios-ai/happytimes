import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Award, Check, Search, Shield, ShieldAlert, ShieldCheck, X } from 'lucide-react'
import Card from '../../components/ui/Card'
import { ListPageSkeleton } from '../../components/ui/Skeleton'
import { useAuth } from '../../features/auth/AuthContext'
import { inr } from '../../features/menu/pricing'
import { formatDateTimeIST } from '../../features/order/orderTypes'
import { readCache, writeCache } from '../../lib/cache'
import { supabase } from '../../lib/supabase'
import type { AdminUserRow } from './AdminDashboard'

interface DeletionRequestAdminRow {
  id: string
  user_id: string
  user_email: string
  reason: string | null
  status: 'pending' | 'completed' | 'cancelled'
  created_at: string
  resolved_at: string | null
}

const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1]
const ROLES = [
  { id: 'all', label: 'All' },
  { id: 'customer', label: 'Customers' },
  { id: 'admin', label: 'Admins' },
] as const

function initialsOf(u: AdminUserRow): string {
  const src = (u.full_name || u.email || 'U').trim()
  const parts = src.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase()
  return src.slice(0, 2).toUpperCase()
}

export default function AdminUsers() {
  const { user: currentUser } = useAuth()
  const cached = readCache<AdminUserRow[]>('admin:users')
  const [users, setUsers] = useState<AdminUserRow[]>(() => cached ?? [])
  const [loading, setLoading] = useState(!cached)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | 'customer' | 'admin'>('all')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [deletions, setDeletions] = useState<DeletionRequestAdminRow[]>([])
  const [busyDelId, setBusyDelId] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) return
    let alive = true
    void Promise.all([
      supabase.rpc('admin_list_users'),
      supabase.from('data_deletion_requests').select('*').order('created_at', { ascending: false }),
    ]).then(([uRes, dRes]) => {
      if (!alive) return
      if (uRes.error) setError(uRes.error.message)
      else {
        const list = (uRes.data ?? []) as AdminUserRow[]
        setUsers(list)
        writeCache('admin:users', list)
      }
      if (!dRes.error && Array.isArray(dRes.data)) {
        setDeletions(dRes.data as DeletionRequestAdminRow[])
      }
      setLoading(false)
    })
    return () => {
      alive = false
    }
  }, [])

  const stats = useMemo(() => {
    const admins = users.filter((u) => u.role === 'admin').length
    const customers = users.length - admins
    const totalSpent = users.reduce((sum, u) => sum + Number(u.total_spent), 0)
    return { total: users.length, customers, admins, totalSpent }
  }, [users])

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

  async function completeDeletion(reqRow: DeletionRequestAdminRow) {
    if (!supabase || busyDelId) return
    setBusyDelId(reqRow.id)
    setNotice('')
    const { data, error: err } = await supabase.rpc('admin_complete_data_deletion', {
      p_request_id: reqRow.id,
    })
    setBusyDelId(null)
    if (err) {
      setNotice(err.message)
      return
    }
    if (data) {
      setDeletions((prev) => prev.map((r) => (r.id === reqRow.id ? (data as DeletionRequestAdminRow) : r)))
      setUsers((prev) =>
        prev.map((u) =>
          u.id === reqRow.user_id
            ? { ...u, full_name: 'Deleted customer', phone: null, email: `deleted-${u.id.slice(0, 8)}@deleted.invalid`, role: 'customer' }
            : u,
        ),
      )
      setNotice(`Completed erasure & PII anonymization for ${reqRow.user_email || reqRow.user_id}.`)
    }
  }

  if (loading) return <ListPageSkeleton tiles={3} rows={5} />
  if (error) return <Card><p role="alert" className="font-bold text-berry">{error}</p></Card>

  const activeIdx = ROLES.findIndex((r) => r.id === roleFilter)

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
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
        <div className="rounded-[20px] border border-berry/10 bg-[#FFE6E2] p-3.5 shadow-soft sm:p-4">
          <p className="text-xs font-bold text-ink/70">Total accounts</p>
          <p className="mt-1 text-xl font-black text-berry sm:text-2xl">{stats.total}</p>
        </div>
        <div className="rounded-[20px] border border-berry/10 bg-cream p-3.5 shadow-soft sm:p-4">
          <p className="text-xs font-bold text-ink/70">Customers / Admins</p>
          <p className="mt-1 text-xl font-black text-berry sm:text-2xl">
            {stats.customers} <span className="text-sm font-bold text-ink/55">/ {stats.admins}</span>
          </p>
        </div>
        <div className="col-span-2 rounded-[20px] border border-berry/10 bg-[#FBEED3] p-3.5 shadow-soft sm:col-span-1 sm:p-4">
          <p className="text-xs font-bold text-ink/70">Lifetime spend</p>
          <p className="mt-1 text-xl font-black text-berry sm:text-2xl">{inr(stats.totalSpent)}</p>
        </div>
      </div>

      {/* Controls & Users List */}
      <Card className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 pb-3">
          <div className="relative inline-grid grid-cols-3 rounded-full bg-berry/10 p-1" role="tablist" aria-label="Filter users by role">
            <span
              className="pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-8px)/3)]"
              aria-hidden="true"
            >
              <motion.span
                className="block h-full rounded-full bg-berry shadow-soft"
                initial={false}
                animate={{ x: `${activeIdx * 100}%` }}
                transition={{ duration: 0.4, ease: EXPO }}
              />
            </span>
            {ROLES.map((r) => (
              <button
                key={r.id}
                type="button"
                role="tab"
                aria-selected={roleFilter === r.id}
                onClick={() => setRoleFilter(r.id)}
                className={`relative z-[1] h-8 rounded-full px-3.5 text-xs font-bold transition-colors ${
                  roleFilter === r.id ? 'text-white' : 'text-berry/80 hover:text-berry'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <label className="relative min-w-[210px] flex-1 sm:max-w-xs">
            <span className="sr-only">Search users</span>
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/45" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, email, or phone…"
              className="h-10 w-full rounded-full border border-ink/15 bg-white pl-9 pr-4 text-sm focus:border-berry focus:outline-none"
            />
          </label>
        </div>

        {shown.length === 0 ? (
          <p className="py-8 text-center text-sm text-ink/65">No users match your search.</p>
        ) : (
          <ul className="divide-y divide-ink/10">
            {shown.map((u) => {
              const isSelf = u.id === currentUser?.id
              const isAdm = u.role === 'admin'
              return (
                <li
                  key={u.id}
                  className="flex flex-col gap-3 rounded-2xl px-2 py-3 transition hover:bg-pink/25 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      aria-hidden="true"
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-xs font-black ${
                        isAdm ? 'bg-berry text-white' : 'bg-pink text-berry'
                      }`}
                    >
                      {initialsOf(u)}
                    </span>

                    <div className="min-w-0 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-black text-ink">{u.full_name || 'No name yet'}</p>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            isAdm ? 'bg-berry text-white' : 'bg-pink/80 text-berry'
                          }`}
                        >
                          {u.role}
                        </span>
                        {isSelf && (
                          <span className="rounded-full bg-ink/10 px-2 py-0.5 text-[11px] font-bold text-ink/70">
                            You
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-ink/75">
                        {u.email}
                        {u.phone ? ` · ${u.phone}` : ' · No phone'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink/75">
                        Joined {formatDateTimeIST(u.created_at)} · {u.order_count} order{u.order_count === 1 ? '' : 's'} ·{' '}
                        <strong className="text-berry">{inr(Number(u.total_spent))}</strong>
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold ${
                            Number(u.available_stamps ?? 0) >= 6
                              ? 'bg-[#DFF2E6] text-[#1D6B4A]'
                              : Number(u.available_stamps ?? 0) > 0
                                ? 'bg-pink/80 text-berry'
                                : 'bg-ink/5 text-ink/60'
                          }`}
                        >
                          <Award size={11} aria-hidden="true" />
                          {Number(u.available_stamps ?? 0) >= 6
                            ? `${Number(u.available_stamps ?? 0)} stamps · Free box ready`
                            : `${Number(u.available_stamps ?? 0) % 6} / 6 stamps`}
                        </span>
                        {Number(u.stamps_redeemed ?? 0) > 0 && (
                          <span className="text-ink/65">
                            · {Math.floor(Number(u.stamps_redeemed ?? 0) / 6)} free box
                            {Math.floor(Number(u.stamps_redeemed ?? 0) / 6) === 1 ? '' : 'es'} claimed
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isSelf || busyId === u.id}
                    onClick={() => void toggleRole(u)}
                    className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 self-start whitespace-nowrap rounded-full border px-3.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-45 sm:self-center ${
                      isAdm
                        ? 'border-berry/25 bg-white text-berry hover:bg-pink'
                        : 'border-berry/25 bg-pink/40 text-berry hover:bg-pink'
                    }`}
                  >
                    {isAdm ? <Shield size={13} aria-hidden="true" /> : <ShieldCheck size={13} aria-hidden="true" />}
                    {busyId === u.id ? 'Updating…' : isAdm ? 'Demote to customer' : 'Make admin'}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      {deletions.length > 0 && (
        <Card className="grid gap-3">
          <div className="flex items-center justify-between gap-2 border-b border-ink/10 pb-3">
            <h2 className="flex items-center gap-2 text-lg font-black text-coral">
              <ShieldAlert size={18} className="text-berry" aria-hidden="true" />
              Data deletion requests ({deletions.filter((d) => d.status === 'pending').length} pending)
            </h2>
          </div>

          <ul className="divide-y divide-ink/10">
            {deletions.map((reqRow) => (
              <li
                key={reqRow.id}
                className="flex flex-col gap-3 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-ink">{reqRow.user_email || reqRow.user_id}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        reqRow.status === 'completed'
                          ? 'bg-[#DFF2E6] text-[#1D6B4A]'
                          : 'bg-[#FBEED3] text-[#85580A]'
                      }`}
                    >
                      {reqRow.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-ink/75">
                    Requested {formatDateTimeIST(reqRow.created_at)}
                    {reqRow.reason ? ` · Reason: ${reqRow.reason}` : ''}
                    {reqRow.resolved_at ? ` · Completed ${formatDateTimeIST(reqRow.resolved_at)}` : ''}
                  </p>
                </div>

                {reqRow.status === 'pending' && (
                  <button
                    type="button"
                    disabled={busyDelId === reqRow.id}
                    onClick={() => void completeDeletion(reqRow)}
                    className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 self-start whitespace-nowrap rounded-full bg-berry px-4 text-xs font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-50 sm:self-center"
                  >
                    <Check size={13} aria-hidden="true" />
                    {busyDelId === reqRow.id ? 'Anonymizing…' : 'Complete erasure & anonymize'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
