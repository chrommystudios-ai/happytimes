import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Plus, Search, Tag, Trash2, X } from 'lucide-react'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import DatePicker from '../../components/ui/DatePicker'
import Select from '../../components/ui/Select'
import { ListPageSkeleton } from '../../components/ui/Skeleton'
import { istDate } from '../../features/checkout/dates'
import type { CouponRecord, DiscountType } from '../../features/cart/coupons'
import { inr } from '../../features/menu/pricing'
import { readCache, writeCache } from '../../lib/cache'
import { supabase } from '../../lib/supabase'

const CODE_RE = /^[A-Z0-9_-]{2,32}$/
const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1]
const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'paused', label: 'Paused' },
] as const

export default function AdminCoupons() {
  const cached = readCache<CouponRecord[]>('admin:coupons')
  const [coupons, setCoupons] = useState<CouponRecord[]>(() => cached ?? [])
  const [loading, setLoading] = useState(!cached)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [msg, setMsg] = useState('')
  const [nowMs] = useState(() => Date.now())

  const [filter, setFilter] = useState<'all' | 'active' | 'paused'>('all')
  const [query, setQuery] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  // Form fields
  const [code, setCode] = useState('')
  const [discountType, setDiscountType] = useState<DiscountType>('percent')
  const [discountValue, setDiscountValue] = useState('')
  const [minOrder, setMinOrder] = useState('0')
  const [maxDiscount, setMaxDiscount] = useState('')
  const [maxUses, setMaxUses] = useState('')
  const [expiresOn, setExpiresOn] = useState('')
  const [description, setDescription] = useState('')
  const [onePerUser, setOnePerUser] = useState(true)

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let alive = true
    void (async () => {
      const { data, error } = await client
        .from('coupons')
        .select('*')
        .order('created_at', { ascending: false })
      if (!alive) return
      if (error) setMsg(error.message)
      else {
        const list = (data ?? []) as CouponRecord[]
        setCoupons(list)
        writeCache('admin:coupons', list)
      }
      setLoading(false)
    })()
    return () => {
      alive = false
    }
  }, [])

  const stats = useMemo(() => {
    const activeCount = coupons.filter(
      (c) => c.active && !(c.expires_at && new Date(c.expires_at).getTime() <= nowMs),
    ).length
    const redemptions = coupons.reduce((sum, c) => sum + Number(c.used_count ?? 0), 0)
    return { total: coupons.length, activeCount, redemptions }
  }, [coupons, nowMs])

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return coupons.filter((c) => {
      if (filter === 'active' && !c.active) return false
      if (filter === 'paused' && c.active) return false
      if (!q) return true
      return c.code.toLowerCase().includes(q) || c.description.toLowerCase().includes(q)
    })
  }, [coupons, filter, query])

  async function handleCreate(e: FormEvent) {
    e.preventDefault()
    if (!supabase || saving) return
    setMsg('')

    const cleanCode = code.trim().toUpperCase()
    if (!CODE_RE.test(cleanCode)) {
      setMsg('Code must be 2–32 characters using A–Z, 0–9, - or _.')
      return
    }

    const val = Number(discountValue)
    if (Number.isNaN(val) || val <= 0) {
      setMsg('Discount value must be greater than 0.')
      return
    }
    if (discountType === 'percent' && val > 100) {
      setMsg('Percentage discount cannot exceed 100%.')
      return
    }

    const minOrd = minOrder.trim() === '' ? 0 : Number(minOrder)
    if (Number.isNaN(minOrd) || minOrd < 0) {
      setMsg('Minimum order amount must be 0 or higher.')
      return
    }

    const cap = discountType === 'percent' && maxDiscount.trim() !== '' ? Number(maxDiscount) : null
    if (cap !== null && (Number.isNaN(cap) || cap <= 0)) {
      setMsg('Max discount cap must be greater than 0.')
      return
    }

    const uses = maxUses.trim() !== '' ? Number(maxUses) : null
    if (uses !== null && (!Number.isInteger(uses) || uses <= 0)) {
      setMsg('Max uses must be a whole number greater than 0.')
      return
    }

    const expiresIso = expiresOn ? new Date(`${expiresOn}T23:59:59+05:30`).toISOString() : null

    setSaving(true)
    const { data, error } = await supabase
      .from('coupons')
      .insert({
        code: cleanCode,
        description: description.trim(),
        discount_type: discountType,
        discount_value: val,
        min_order_amount: minOrd,
        max_discount_amount: cap,
        max_uses: uses,
        one_per_user: onePerUser,
        expires_at: expiresIso,
        active: true,
      })
      .select()
      .single()
    setSaving(false)

    if (error) {
      setMsg(error.message.includes('duplicate') ? `Coupon "${cleanCode}" already exists.` : error.message)
      return
    }

    if (data) setCoupons((prev) => [data as CouponRecord, ...prev])
    setCode('')
    setDiscountValue('')
    setMinOrder('0')
    setMaxDiscount('')
    setMaxUses('')
    setExpiresOn('')
    setDescription('')
    setOnePerUser(true)
    setShowCreate(false)
    setMsg(`Created coupon ${cleanCode}.`)
  }

  async function toggleActive(c: CouponRecord) {
    if (!supabase) return
    setBusyId(c.id)
    setMsg('')
    const { error } = await supabase.from('coupons').update({ active: !c.active }).eq('id', c.id)
    setBusyId(null)
    if (error) {
      setMsg(error.message)
      return
    }
    setCoupons((prev) => prev.map((x) => (x.id === c.id ? { ...x, active: !c.active } : x)))
  }

  async function removeCoupon(c: CouponRecord) {
    if (!supabase) return
    setBusyId(c.id)
    setMsg('')
    const { error } = await supabase.from('coupons').delete().eq('id', c.id)
    setBusyId(null)
    setConfirmDeleteId(null)
    if (error) {
      setMsg(error.message)
      return
    }
    setCoupons((prev) => prev.filter((x) => x.id !== c.id))
    setMsg(`Deleted coupon ${c.code}.`)
  }

  const input = 'min-h-[42px] w-full rounded-xl border border-ink/20 bg-white px-3 text-sm focus:border-berry focus:outline-none'
  const activeIdx = FILTERS.findIndex((f) => f.id === filter)

  if (loading) return <ListPageSkeleton tiles={3} rows={4} />

  return (
    <div className="grid gap-5">
      {msg && (
        <div role="status" className="flex items-center justify-between gap-2 rounded-2xl bg-cream px-4 py-3 text-sm font-bold text-berry shadow-soft">
          <span>{msg}</span>
          <button type="button" aria-label="Dismiss" onClick={() => setMsg('')} className="rounded-full p-1 hover:bg-pink">
            <X size={15} />
          </button>
        </div>
      )}

      {/* Summary Tiles */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
        <div className="rounded-[20px] border border-berry/10 bg-[#FFE6E2] p-3.5 shadow-soft sm:p-4">
          <p className="text-xs font-bold text-ink/70">Active coupons</p>
          <p className="mt-1 text-xl font-black text-berry sm:text-2xl">{stats.activeCount}</p>
        </div>
        <div className="rounded-[20px] border border-berry/10 bg-cream p-3.5 shadow-soft sm:p-4">
          <p className="text-xs font-bold text-ink/70">Total redemptions</p>
          <p className="mt-1 text-xl font-black text-berry sm:text-2xl">{stats.redemptions}</p>
        </div>
        <div className="col-span-2 rounded-[20px] border border-berry/10 bg-[#FBEED3] p-3.5 shadow-soft sm:col-span-1 sm:p-4">
          <p className="text-xs font-bold text-ink/70">All coupons</p>
          <p className="mt-1 text-xl font-black text-berry sm:text-2xl">{stats.total}</p>
        </div>
      </div>

      {/* Top Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative inline-grid grid-cols-3 rounded-full bg-berry/10 p-1" role="tablist" aria-label="Coupon status filter">
          <span className="pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-8px)/3)]" aria-hidden="true">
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
              className={`relative z-[1] h-9 rounded-full px-4 text-xs font-bold transition-colors ${
                filter === f.id ? 'text-white' : 'text-berry/80 hover:text-berry'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <Button type="button" onClick={() => setShowCreate((s) => !s)}>
          {showCreate ? <X size={15} className="mr-1.5" /> : <Plus size={15} className="mr-1.5" />}
          {showCreate ? 'Close' : 'Create coupon'}
        </Button>
      </div>

      {/* Collapsible Create Form */}
      <AnimatePresence initial={false}>
        {showCreate && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25, ease: EXPO }}
          >
            <Card>
              <h2 className="text-lg font-black text-coral">New discount coupon</h2>
              <p className="mt-0.5 text-xs text-ink/70">
                Customers can apply active codes in their cart or at checkout.
              </p>

              <form onSubmit={(e) => void handleCreate(e)} className="mt-4 grid gap-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="grid gap-1 text-xs font-bold text-ink/80">
                    Coupon code *
                    <input
                      required
                      className={`${input} font-bold uppercase tracking-wide`}
                      placeholder="SWEET20"
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                    />
                  </label>

                  <div className="grid gap-1 text-xs font-bold text-ink/80">
                    <span>Discount type</span>
                    <Select
                      ariaLabel="Discount type"
                      value={discountType}
                      onChange={(v) => setDiscountType(v as DiscountType)}
                      options={[
                        { value: 'percent', label: 'Percentage (%)' },
                        { value: 'fixed', label: 'Flat amount (₹)' },
                      ]}
                    />
                  </div>

                  <label className="grid gap-1 text-xs font-bold text-ink/80">
                    {discountType === 'percent' ? 'Discount (%)*' : 'Discount (₹)*'}
                    <input
                      required
                      type="number"
                      step="any"
                      min={1}
                      max={discountType === 'percent' ? 100 : undefined}
                      className={input}
                      placeholder={discountType === 'percent' ? '20' : '150'}
                      value={discountValue}
                      onChange={(e) => setDiscountValue(e.target.value)}
                    />
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-4">
                  <label className="grid gap-1 text-xs font-bold text-ink/80">
                    Min order (₹)
                    <input
                      type="number"
                      min={0}
                      className={input}
                      value={minOrder}
                      onChange={(e) => setMinOrder(e.target.value)}
                    />
                  </label>

                  {discountType === 'percent' && (
                    <label className="grid gap-1 text-xs font-bold text-ink/80">
                      Max discount cap (₹)
                      <input
                        type="number"
                        min={1}
                        className={input}
                        placeholder="Optional"
                        value={maxDiscount}
                        onChange={(e) => setMaxDiscount(e.target.value)}
                      />
                    </label>
                  )}

                  <label className="grid gap-1 text-xs font-bold text-ink/80">
                    Max total uses
                    <input
                      type="number"
                      min={1}
                      className={input}
                      placeholder="Unlimited"
                      value={maxUses}
                      onChange={(e) => setMaxUses(e.target.value)}
                    />
                  </label>

                  <div className="grid gap-1 text-xs font-bold text-ink/80">
                    <span>Expires on</span>
                    <DatePicker
                      ariaLabel="Coupon expiry date"
                      value={expiresOn}
                      onChange={setExpiresOn}
                      minDate={istDate()}
                      placeholder="No expiry"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                  <label className="grid gap-1 text-xs font-bold text-ink/80">
                    Short description (shown when applied)
                    <input
                      className={input}
                      placeholder="20% off your celebration cake"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                    />
                  </label>

                  <label className="flex h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-ink/15 bg-white px-3 text-xs font-bold">
                    <input
                      type="checkbox"
                      checked={onePerUser}
                      onChange={(e) => setOnePerUser(e.target.checked)}
                      className="h-4 w-4 accent-berry"
                    />
                    One-time per customer
                  </label>
                </div>

                <div>
                  <Button type="submit" disabled={saving}>
                    <Check size={15} className="mr-1.5" aria-hidden="true" />
                    {saving ? 'Creating…' : 'Create coupon'}
                  </Button>
                </div>
              </form>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Coupon List */}
      <Card className="grid gap-4">
        <div className="flex flex-col gap-3 border-b border-ink/10 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-black text-coral">Coupons ({shown.length})</h2>
          <label className="relative w-full sm:max-w-xs">
            <span className="sr-only">Search coupons</span>
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/45" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search code or description…"
              className="h-10 w-full rounded-full border border-ink/15 bg-white pl-9 pr-4 text-sm focus:border-berry focus:outline-none"
            />
          </label>
        </div>

        {shown.length === 0 ? (
          <p className="py-8 text-center text-sm text-ink/65">
            {coupons.length === 0 ? 'No coupons created yet. Click Create coupon to add one.' : 'No coupons match your filter.'}
          </p>
        ) : (
          <ul className="divide-y divide-ink/10">
            {shown.map((c) => {
              const expired = Boolean(c.expires_at && new Date(c.expires_at).getTime() <= nowMs)
              const maxed = c.max_uses !== null && c.used_count >= c.max_uses
              return (
                <li
                  key={c.id}
                  className="flex flex-col gap-3 rounded-2xl px-2 py-3 transition hover:bg-pink/25 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span
                      aria-hidden="true"
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${
                        c.active && !expired && !maxed ? 'bg-pink text-berry' : 'bg-ink/10 text-ink/50'
                      }`}
                    >
                      <Tag size={16} />
                    </span>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-berry px-3 py-0.5 text-xs font-black tracking-wide text-white">
                          {c.code}
                        </span>
                        <span className="font-black text-berry">
                          {c.discount_type === 'percent'
                            ? `${Number(c.discount_value)}% OFF`
                            : `${inr(Number(c.discount_value))} OFF`}
                        </span>
                        {c.one_per_user && (
                          <span className="rounded-full bg-pink/70 px-2.5 py-0.5 text-[11px] font-bold text-berry">
                            1× per user
                          </span>
                        )}
                        {expired && (
                          <span className="rounded-full bg-[#FBE0DC] px-2.5 py-0.5 text-[11px] font-bold text-[#A2293E]">
                            Expired
                          </span>
                        )}
                        {maxed && (
                          <span className="rounded-full bg-[#FBE0DC] px-2.5 py-0.5 text-[11px] font-bold text-[#A2293E]">
                            Limit reached
                          </span>
                        )}
                      </div>

                      {c.description && <p className="mt-1 text-xs text-ink/80">{c.description}</p>}

                      <p className="mt-1 text-[11px] text-ink/60">
                        Min order: {inr(Number(c.min_order_amount))}
                        {c.max_discount_amount ? ` · Max off: ${inr(Number(c.max_discount_amount))}` : ''}
                        {` · Used: ${c.used_count}${c.max_uses ? ` / ${c.max_uses}` : ''}`}
                        {c.expires_at ? ` · Expires ${new Date(c.expires_at).toLocaleDateString('en-IN')}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => void toggleActive(c)}
                      className={`h-8 rounded-full px-3 text-xs font-bold transition ${
                        c.active
                          ? 'bg-[#DFF2E6] text-[#1D6B4A] hover:opacity-90'
                          : 'bg-ink/10 text-ink/70 hover:bg-ink/15'
                      }`}
                    >
                      {c.active ? 'Active' : 'Paused'}
                    </button>

                    {confirmDeleteId === c.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busyId === c.id}
                          onClick={() => void removeCoupon(c)}
                          className="h-8 rounded-full bg-berry px-3 text-xs font-bold text-white shadow-soft hover:opacity-95"
                        >
                          {busyId === c.id ? 'Deleting…' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          aria-label="Cancel delete"
                          className="grid h-8 w-8 place-items-center rounded-full border border-ink/15 bg-white text-ink/70 hover:bg-pink"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Delete ${c.code}`}
                        onClick={() => setConfirmDeleteId(c.id)}
                        className="grid h-8 w-8 place-items-center rounded-full border border-berry/20 bg-white text-berry/75 transition hover:bg-pink hover:text-berry"
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </div>
  )
}
