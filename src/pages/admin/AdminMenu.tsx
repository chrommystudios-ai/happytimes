import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Clock, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import Select from '../../components/ui/Select'
import { ListPageSkeleton } from '../../components/ui/Skeleton'
import type { OptionType } from '../../features/menu/menuData'
import { inr } from '../../features/menu/pricing'
import { readCache, writeCache } from '../../lib/cache'
import { supabase } from '../../lib/supabase'

interface CatRow {
  id: string
  slug: string
  name: string
  kind: 'cake' | 'brownie'
}
interface ProdRow {
  id: string
  category_id: string
  name: string
  active: boolean
  p1: string
  p05: string
}
interface OptRow {
  id: string
  type: OptionType
  name: string
  extra_price: string
  needs_72h: boolean
  active: boolean
}

const OPTION_TYPES: OptionType[] = ['shape', 'tier', 'filling', 'frosting', 'topping', 'candle']
const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1]

type MenuCache = { cats: CatRow[]; prods: ProdRow[]; opts: OptRow[] }

export default function AdminMenu() {
  const cached = readCache<MenuCache>('admin:menu')
  const [tab, setTab] = useState<'products' | 'options'>('products')
  const [cats, setCats] = useState<CatRow[]>(() => cached?.cats ?? [])
  const [prods, setProds] = useState<ProdRow[]>(() => cached?.prods ?? [])
  const [opts, setOpts] = useState<OptRow[]>(() => cached?.opts ?? [])
  const [loading, setLoading] = useState(!cached)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  // Filters & active row editing
  const [prodQuery, setProdQuery] = useState('')
  const [catFilter, setCatFilter] = useState<string>('all')
  const [editingProdId, setEditingProdId] = useState<string | null>(null)
  const [showAddProd, setShowAddProd] = useState(false)

  const [optQuery, setOptQuery] = useState('')
  const [optTypeFilter, setOptTypeFilter] = useState<'all' | OptionType>('all')
  const [editingOptId, setEditingOptId] = useState<string | null>(null)
  const [showAddOpt, setShowAddOpt] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  // New product form
  const [newName, setNewName] = useState('')
  const [newCat, setNewCat] = useState('')
  const [newP1, setNewP1] = useState('')
  const [newP05, setNewP05] = useState('')

  // New option form
  const [optType, setOptType] = useState<OptionType>('topping')
  const [optName, setOptName] = useState('')
  const [optPrice, setOptPrice] = useState('0')
  const [opt72, setOpt72] = useState(false)

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let alive = true

    void (async () => {
      const [c, p, o] = await Promise.all([
        client.from('categories').select('id,slug,name,kind').order('sort_order'),
        client
          .from('products')
          .select('id,category_id,name,active,sort_order,product_prices(weight_kg,price)')
          .order('sort_order'),
        client.from('custom_options').select('id,type,name,extra_price,needs_72h,active').order('type').order('sort_order'),
      ])
      if (!alive) return
      const catList = (c.data ?? []) as CatRow[]
      setCats(catList)
      if (catList[0]) setNewCat(catList[0].id)

      type RawProd = {
        id: string
        category_id: string
        name: string
        active: boolean
        product_prices: { weight_kg: number; price: number }[]
      }
      const nextProds = ((p.data ?? []) as RawProd[]).map((r) => ({
        id: r.id,
        category_id: r.category_id,
        name: r.name,
        active: r.active,
        p1: String(r.product_prices.find((x) => Number(x.weight_kg) === 1)?.price ?? 0),
        p05: String(r.product_prices.find((x) => Number(x.weight_kg) === 0.5)?.price ?? 0),
      }))
      const nextOpts = (o.data ?? []).map((x) => ({
        id: x.id,
        type: x.type as OptionType,
        name: x.name,
        extra_price: String(x.extra_price),
        needs_72h: Boolean(x.needs_72h),
        active: Boolean(x.active),
      }))
      setProds(nextProds)
      setOpts(nextOpts)
      writeCache('admin:menu', { cats: catList, prods: nextProds, opts: nextOpts })
      setLoading(false)
    })()

    return () => {
      alive = false
    }
  }, [])

  const catById = useMemo(() => new Map(cats.map((c) => [c.id, c])), [cats])

  const filteredProds = useMemo(() => {
    const q = prodQuery.trim().toLowerCase()
    return prods.filter((p) => {
      if (catFilter !== 'all' && p.category_id !== catFilter) return false
      if (!q) return true
      const catName = catById.get(p.category_id)?.name.toLowerCase() ?? ''
      return p.name.toLowerCase().includes(q) || catName.includes(q)
    })
  }, [prods, prodQuery, catFilter, catById])

  const filteredOpts = useMemo(() => {
    const q = optQuery.trim().toLowerCase()
    return opts.filter((o) => {
      if (optTypeFilter !== 'all' && o.type !== optTypeFilter) return false
      if (!q) return true
      return o.name.toLowerCase().includes(q) || o.type.toLowerCase().includes(q)
    })
  }, [opts, optQuery, optTypeFilter])

  async function saveProduct(p: ProdRow) {
    if (!supabase) return
    const p1 = Number(p.p1)
    const p05 = Number(p.p05)
    if (!p.name.trim() || Number.isNaN(p1) || p1 < 0 || Number.isNaN(p05) || p05 < 0) {
      setMsg('Enter a valid name and non-negative prices.')
      return
    }
    setBusy(p.id)
    setMsg('')
    const { error: uErr } = await supabase
      .from('products')
      .update({ name: p.name.trim(), category_id: p.category_id, active: p.active })
      .eq('id', p.id)
    const { error: prErr } = await supabase.from('product_prices').upsert(
      [
        { product_id: p.id, weight_kg: 1, price: p1 },
        { product_id: p.id, weight_kg: 0.5, price: p05 },
      ],
      { onConflict: 'product_id,weight_kg' },
    )
    setBusy(null)
    if (uErr || prErr) {
      setMsg(uErr?.message || prErr?.message || 'Could not save product.')
      return
    }
    setEditingProdId(null)
    setMsg(`Saved ${p.name.trim()}.`)
  }

  async function toggleProductActive(p: ProdRow) {
    if (!supabase) return
    const next = !p.active
    setBusy(p.id)
    setMsg('')
    const { error } = await supabase.from('products').update({ active: next }).eq('id', p.id)
    setBusy(null)
    if (error) {
      setMsg(error.message)
      return
    }
    setProds((prev) => prev.map((x) => (x.id === p.id ? { ...x, active: next } : x)))
  }

  async function addProduct(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    const p1 = Number(newP1)
    const p05 = Number(newP05)
    if (!newName.trim() || !newCat || Number.isNaN(p1) || p1 < 0 || Number.isNaN(p05) || p05 < 0) {
      setMsg('Enter name, category, 1 kg price, and ½ kg price.')
      return
    }
    const slug = `${newName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36).slice(-4)}`
    setBusy('new-prod')
    setMsg('')
    const { data: prod, error: pErr } = await supabase
      .from('products')
      .insert({ category_id: newCat, slug, name: newName.trim(), sort_order: prods.length + 1 })
      .select('id,category_id,name,active')
      .single()
    if (pErr || !prod) {
      setBusy(null)
      setMsg(pErr?.message ?? 'Could not add product.')
      return
    }
    const { error: prErr } = await supabase.from('product_prices').insert([
      { product_id: prod.id, weight_kg: 1, price: p1 },
      { product_id: prod.id, weight_kg: 0.5, price: p05 },
    ])
    setBusy(null)
    if (prErr) {
      setMsg(prErr.message)
      return
    }
    setProds((prev) => [...prev, { ...prod, p1: String(p1), p05: String(p05) }])
    setNewName('')
    setNewP1('')
    setNewP05('')
    setShowAddProd(false)
    setMsg(`Added ${prod.name}.`)
  }

  async function deleteProduct(p: ProdRow) {
    if (!supabase) return
    setBusy(p.id)
    setMsg('')
    const { error } = await supabase.from('products').delete().eq('id', p.id)
    setBusy(null)
    setConfirmDeleteId(null)
    if (error) {
      setMsg(error.message)
      return
    }
    setProds((prev) => prev.filter((x) => x.id !== p.id))
    if (editingProdId === p.id) setEditingProdId(null)
    setMsg(`Removed ${p.name}.`)
  }

  async function deleteOption(o: OptRow) {
    if (!supabase) return
    setBusy(o.id)
    setMsg('')
    const { error } = await supabase.from('custom_options').delete().eq('id', o.id)
    setBusy(null)
    setConfirmDeleteId(null)
    if (error) {
      setMsg(error.message)
      return
    }
    setOpts((prev) => prev.filter((x) => x.id !== o.id))
    if (editingOptId === o.id) setEditingOptId(null)
    setMsg(`Removed option ${o.name}.`)
  }

  async function saveOption(o: OptRow) {
    if (!supabase) return
    const extra = Number(o.extra_price)
    if (!o.name.trim() || Number.isNaN(extra) || extra < 0) {
      setMsg('Enter a valid option name and price.')
      return
    }
    setBusy(o.id)
    setMsg('')
    const { error } = await supabase
      .from('custom_options')
      .update({ name: o.name.trim(), extra_price: extra, needs_72h: o.needs_72h, active: o.active })
      .eq('id', o.id)
    setBusy(null)
    if (error) {
      setMsg(error.message)
      return
    }
    setEditingOptId(null)
    setMsg(`Saved ${o.name.trim()}.`)
  }

  async function toggleOptionActive(o: OptRow) {
    if (!supabase) return
    const next = !o.active
    setBusy(o.id)
    setMsg('')
    const { error } = await supabase.from('custom_options').update({ active: next }).eq('id', o.id)
    setBusy(null)
    if (error) {
      setMsg(error.message)
      return
    }
    setOpts((prev) => prev.map((x) => (x.id === o.id ? { ...x, active: next } : x)))
  }

  async function addOption(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    const extra = Number(optPrice)
    if (!optName.trim() || Number.isNaN(extra) || extra < 0) {
      setMsg('Enter an option name and non-negative price.')
      return
    }
    setBusy('new-opt')
    setMsg('')
    const { data, error } = await supabase
      .from('custom_options')
      .insert({
        type: optType,
        name: optName.trim(),
        extra_price: extra,
        needs_72h: opt72,
        sort_order: opts.length + 1,
      })
      .select('id,type,name,extra_price,needs_72h,active')
      .single()
    setBusy(null)
    if (error || !data) {
      setMsg(error?.message ?? 'Could not add option.')
      return
    }
    setOpts((prev) => [
      ...prev,
      {
        id: data.id,
        type: data.type as OptionType,
        name: data.name,
        extra_price: String(data.extra_price),
        needs_72h: Boolean(data.needs_72h),
        active: Boolean(data.active),
      },
    ])
    setOptName('')
    setOptPrice('0')
    setOpt72(false)
    setShowAddOpt(false)
    setMsg(`Added option ${data.name}.`)
  }

  const input = 'min-h-[42px] w-full rounded-xl border border-ink/20 bg-white px-3 text-sm focus:border-berry focus:outline-none'
  const pillBtn = (active: boolean) =>
    `min-h-[36px] rounded-full px-3.5 text-xs font-bold transition ${
      active ? 'bg-berry text-white shadow-soft' : 'bg-white/80 text-berry hover:bg-pink'
    }`

  if (loading) return <ListPageSkeleton tiles={0} rows={6} />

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

      {/* Segmented Section Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative inline-grid grid-cols-2 rounded-full bg-berry/10 p-1" role="tablist" aria-label="Menu sections">
          <span
            className="pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-4px)]"
            aria-hidden="true"
          >
            <motion.span
              className="block h-full rounded-full bg-berry shadow-soft"
              initial={false}
              animate={{ x: tab === 'products' ? '0%' : '100%' }}
              transition={{ duration: 0.4, ease: EXPO }}
            />
          </span>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'products'}
            onClick={() => setTab('products')}
            className={`relative z-[1] h-9 rounded-full px-4 text-xs font-bold transition-colors sm:text-sm ${
              tab === 'products' ? 'text-white' : 'text-berry/80 hover:text-berry'
            }`}
          >
            Products ({prods.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'options'}
            onClick={() => setTab('options')}
            className={`relative z-[1] h-9 rounded-full px-4 text-xs font-bold transition-colors sm:text-sm ${
              tab === 'options' ? 'text-white' : 'text-berry/80 hover:text-berry'
            }`}
          >
            Builder options ({opts.length})
          </button>
        </div>

        {tab === 'products' ? (
          <Button type="button" onClick={() => setShowAddProd((s) => !s)}>
            {showAddProd ? <X size={15} className="mr-1.5" /> : <Plus size={15} className="mr-1.5" />}
            {showAddProd ? 'Close' : 'Add product'}
          </Button>
        ) : (
          <Button type="button" onClick={() => setShowAddOpt((s) => !s)}>
            {showAddOpt ? <X size={15} className="mr-1.5" /> : <Plus size={15} className="mr-1.5" />}
            {showAddOpt ? 'Close' : 'Add option'}
          </Button>
        )}
      </div>

      {/* PRODUCTS TAB */}
      {tab === 'products' && (
        <div className="grid gap-4">
          <AnimatePresence initial={false}>
            {showAddProd && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.25, ease: EXPO }}
              >
                <Card>
                  <h2 className="text-lg font-black text-coral">New product</h2>
                  <form onSubmit={(e) => void addProduct(e)} className="mt-3 grid gap-3 sm:grid-cols-[1.6fr_1.1fr_100px_100px_auto] sm:items-end">
                    <label className="grid gap-1 text-xs font-bold">
                      Product name *
                      <input className={input} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Lotus Biscoff" required />
                    </label>
                    <div className="grid gap-1 text-xs font-bold">
                      <span>Category</span>
                      <Select
                        ariaLabel="Category"
                        value={newCat}
                        onChange={setNewCat}
                        options={cats.map((c) => ({ value: c.id, label: c.name }))}
                      />
                    </div>
                    <label className="grid gap-1 text-xs font-bold">
                      ½ kg (₹) *
                      <input type="number" min={0} className={input} value={newP05} onChange={(e) => setNewP05(e.target.value)} required />
                    </label>
                    <label className="grid gap-1 text-xs font-bold">
                      1 kg (₹) *
                      <input type="number" min={0} className={input} value={newP1} onChange={(e) => setNewP1(e.target.value)} required />
                    </label>
                    <Button type="submit" disabled={busy === 'new-prod'}>
                      {busy === 'new-prod' ? 'Adding…' : 'Create'}
                    </Button>
                  </form>
                </Card>
              </motion.div>
            )}
          </AnimatePresence>

          <Card className="grid gap-4">
            {/* Search & Category Chips */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 pb-3">
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={() => setCatFilter('all')} className={pillBtn(catFilter === 'all')}>
                  All ({prods.length})
                </button>
                {cats.map((c) => (
                  <button key={c.id} type="button" onClick={() => setCatFilter(c.id)} className={pillBtn(catFilter === c.id)}>
                    {c.name}
                  </button>
                ))}
              </div>

              <label className="relative min-w-[200px] flex-1 sm:max-w-xs">
                <span className="sr-only">Search products</span>
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink/45" aria-hidden="true" />
                <input
                  type="search"
                  value={prodQuery}
                  onChange={(e) => setProdQuery(e.target.value)}
                  placeholder="Search cakes or brownies…"
                  className="h-10 w-full rounded-full border border-ink/15 bg-white pl-9 pr-4 text-sm focus:border-berry focus:outline-none"
                />
              </label>
            </div>

            {filteredProds.length === 0 ? (
              <p className="py-8 text-center text-sm text-ink/65">No products match your filter.</p>
            ) : (
              <ul className="divide-y divide-ink/10">
                {filteredProds.map((p) => {
                  const isEditing = editingProdId === p.id
                  const catName = catById.get(p.category_id)?.name ?? 'Cake'
                  return (
                    <li key={p.id} className="py-3 first:pt-1 last:pb-1">
                      {!isEditing ? (
                        <div className="flex flex-col gap-2.5 rounded-2xl px-2 py-2 transition hover:bg-pink/30 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`font-bold ${p.active ? 'text-ink' : 'text-ink/50 line-through'}`}>
                                {p.name}
                              </span>
                              <span className="rounded-full bg-pink/70 px-2.5 py-0.5 text-[11px] font-bold text-berry">
                                {catName}
                              </span>
                              {!p.active && (
                                <span className="rounded-full bg-ink/10 px-2 py-0.5 text-[11px] font-bold text-ink/60">
                                  Hidden
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-ink/70">
                              ½ kg: <strong className="text-berry">{inr(Number(p.p05))}</strong> · 1 kg:{' '}
                              <strong className="text-berry">{inr(Number(p.p1))}</strong>
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busy === p.id}
                              onClick={() => void toggleProductActive(p)}
                              className={`h-8 rounded-full px-3 text-xs font-bold transition ${
                                p.active
                                  ? 'bg-[#DFF2E6] text-[#1D6B4A] hover:opacity-90'
                                  : 'bg-ink/10 text-ink/70 hover:bg-ink/15'
                              }`}
                            >
                              {p.active ? 'Active' : 'Paused'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(null)
                                setEditingProdId(p.id)
                              }}
                              className="inline-flex h-8 items-center gap-1 rounded-full border border-berry/25 bg-white px-3 text-xs font-bold text-berry transition hover:bg-pink"
                            >
                              <Pencil size={12} aria-hidden="true" />
                              Edit
                            </button>
                            {confirmDeleteId === p.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={busy === p.id}
                                  onClick={() => void deleteProduct(p)}
                                  className="h-8 rounded-full bg-berry px-3 text-xs font-bold text-white shadow-soft hover:opacity-95"
                                >
                                  {busy === p.id ? 'Removing…' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  aria-label="Cancel remove"
                                  className="grid h-8 w-8 place-items-center rounded-full border border-ink/15 bg-white text-ink/70 hover:bg-pink"
                                >
                                  <X size={13} />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                aria-label={`Remove ${p.name}`}
                                onClick={() => setConfirmDeleteId(p.id)}
                                className="grid h-8 w-8 place-items-center rounded-full border border-berry/20 bg-white text-berry/75 transition hover:bg-pink hover:text-berry"
                              >
                                <Trash2 size={13} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="grid gap-3 rounded-2xl border border-berry/25 bg-pink/25 p-3.5 sm:grid-cols-[1.5fr_1fr_95px_95px_auto] sm:items-end">
                          <label className="grid gap-1 text-xs font-bold">
                            Name
                            <input
                              className={input}
                              value={p.name}
                              onChange={(e) =>
                                setProds((prev) => prev.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x)))
                              }
                            />
                          </label>
                          <div className="grid gap-1 text-xs font-bold">
                            <span>Category</span>
                            <Select
                              ariaLabel={`Category for ${p.name}`}
                              value={p.category_id}
                              onChange={(val) =>
                                setProds((prev) =>
                                  prev.map((x) => (x.id === p.id ? { ...x, category_id: val } : x)),
                                )
                              }
                              options={cats.map((c) => ({ value: c.id, label: c.name }))}
                            />
                          </div>
                          <label className="grid gap-1 text-xs font-bold">
                            ½ kg (₹)
                            <input
                              type="number"
                              min={0}
                              className={input}
                              value={p.p05}
                              onChange={(e) =>
                                setProds((prev) => prev.map((x) => (x.id === p.id ? { ...x, p05: e.target.value } : x)))
                              }
                            />
                          </label>
                          <label className="grid gap-1 text-xs font-bold">
                            1 kg (₹)
                            <input
                              type="number"
                              min={0}
                              className={input}
                              value={p.p1}
                              onChange={(e) =>
                                setProds((prev) => prev.map((x) => (x.id === p.id ? { ...x, p1: e.target.value } : x)))
                              }
                            />
                          </label>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              disabled={busy === p.id}
                              onClick={() => void saveProduct(p)}
                              className="inline-flex h-[42px] items-center gap-1 rounded-full bg-berry px-4 text-xs font-bold text-white shadow-soft hover:opacity-95"
                            >
                              <Check size={14} aria-hidden="true" />
                              {busy === p.id ? 'Saving…' : 'Save'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingProdId(null)}
                              aria-label="Cancel edit"
                              className="grid h-[42px] w-[42px] place-items-center rounded-full border border-ink/15 bg-white text-ink/70 hover:bg-pink"
                            >
                              <X size={15} />
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        </div>
      )}

      {/* BUILDER OPTIONS TAB */}
      {tab === 'options' && (
        <div className="grid gap-4">
          <AnimatePresence initial={false}>
            {showAddOpt && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.25, ease: EXPO }}
              >
                <Card>
                  <h2 className="text-lg font-black text-coral">New builder option</h2>
                  <form onSubmit={(e) => void addOption(e)} className="mt-3 grid gap-3 sm:grid-cols-[130px_1.4fr_100px_auto_auto] sm:items-end">
                    <div className="grid gap-1 text-xs font-bold">
                      <span>Type</span>
                      <Select
                        ariaLabel="Option type"
                        value={optType}
                        onChange={(v) => setOptType(v as OptionType)}
                        options={OPTION_TYPES.map((t) => ({ value: t, label: t }))}
                      />
                    </div>
                    <label className="grid gap-1 text-xs font-bold">
                      Option name *
                      <input className={input} value={optName} onChange={(e) => setOptName(e.target.value)} placeholder="Gold leaf" required />
                    </label>
                    <label className="grid gap-1 text-xs font-bold">
                      Extra (₹)
                      <input type="number" min={0} className={input} value={optPrice} onChange={(e) => setOptPrice(e.target.value)} />
                    </label>
                    <label className="flex h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-ink/15 bg-white px-3 text-xs font-bold">
                      <input type="checkbox" checked={opt72} onChange={(e) => setOpt72(e.target.checked)} className="accent-berry" />
                      72h notice
                    </label>
                    <Button type="submit" disabled={busy === 'new-opt'}>
                      {busy === 'new-opt' ? 'Adding…' : 'Create'}
                    </Button>
                  </form>
                </Card>
              </motion.div>
            )}
          </AnimatePresence>

          <Card className="grid gap-4">
            {/* Option Type Chips & Search */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 pb-3">
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={() => setOptTypeFilter('all')} className={pillBtn(optTypeFilter === 'all')}>
                  All ({opts.length})
                </button>
                {OPTION_TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setOptTypeFilter(t)}
                    className={`${pillBtn(optTypeFilter === t)} capitalize`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <label className="relative min-w-[200px] flex-1 sm:max-w-xs">
                <span className="sr-only">Search options</span>
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink/45" aria-hidden="true" />
                <input
                  type="search"
                  value={optQuery}
                  onChange={(e) => setOptQuery(e.target.value)}
                  placeholder="Search fillings, frostings…"
                  className="h-10 w-full rounded-full border border-ink/15 bg-white pl-9 pr-4 text-sm focus:border-berry focus:outline-none"
                />
              </label>
            </div>

            {filteredOpts.length === 0 ? (
              <p className="py-8 text-center text-sm text-ink/65">No options match your filter.</p>
            ) : (
              <ul className="divide-y divide-ink/10">
                {filteredOpts.map((o) => {
                  const isEditing = editingOptId === o.id
                  const extra = Number(o.extra_price)
                  return (
                    <li key={o.id} className="py-3 first:pt-1 last:pb-1">
                      {!isEditing ? (
                        <div className="flex flex-col gap-2.5 rounded-2xl px-2 py-2 transition hover:bg-pink/30 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-berry/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-berry">
                                {o.type}
                              </span>
                              <span className={`font-bold ${o.active ? 'text-ink' : 'text-ink/50 line-through'}`}>
                                {o.name}
                              </span>
                              {o.needs_72h && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#FBEED3] px-2 py-0.5 text-[11px] font-bold text-[#85580A]">
                                  <Clock size={11} aria-hidden="true" /> 72h
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-ink/70">
                              Extra charge:{' '}
                              <strong className="text-berry">{extra > 0 ? `+${inr(extra)}` : 'Included (₹0)'}</strong>
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busy === o.id}
                              onClick={() => void toggleOptionActive(o)}
                              className={`h-8 rounded-full px-3 text-xs font-bold transition ${
                                o.active
                                  ? 'bg-[#DFF2E6] text-[#1D6B4A] hover:opacity-90'
                                  : 'bg-ink/10 text-ink/70 hover:bg-ink/15'
                              }`}
                            >
                              {o.active ? 'Active' : 'Paused'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(null)
                                setEditingOptId(o.id)
                              }}
                              className="inline-flex h-8 items-center gap-1 rounded-full border border-berry/25 bg-white px-3 text-xs font-bold text-berry transition hover:bg-pink"
                            >
                              <Pencil size={12} aria-hidden="true" />
                              Edit
                            </button>
                            {confirmDeleteId === o.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={busy === o.id}
                                  onClick={() => void deleteOption(o)}
                                  className="h-8 rounded-full bg-berry px-3 text-xs font-bold text-white shadow-soft hover:opacity-95"
                                >
                                  {busy === o.id ? 'Removing…' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  aria-label="Cancel remove"
                                  className="grid h-8 w-8 place-items-center rounded-full border border-ink/15 bg-white text-ink/70 hover:bg-pink"
                                >
                                  <X size={13} />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                aria-label={`Remove ${o.name}`}
                                onClick={() => setConfirmDeleteId(o.id)}
                                className="grid h-8 w-8 place-items-center rounded-full border border-berry/20 bg-white text-berry/75 transition hover:bg-pink hover:text-berry"
                              >
                                <Trash2 size={13} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="grid gap-3 rounded-2xl border border-berry/25 bg-pink/25 p-3.5 sm:grid-cols-[1.5fr_100px_auto_auto] sm:items-end">
                          <label className="grid gap-1 text-xs font-bold">
                            Option name ({o.type})
                            <input
                              className={input}
                              value={o.name}
                              onChange={(e) =>
                                setOpts((prev) => prev.map((x) => (x.id === o.id ? { ...x, name: e.target.value } : x)))
                              }
                            />
                          </label>
                          <label className="grid gap-1 text-xs font-bold">
                            Extra (₹)
                            <input
                              type="number"
                              min={0}
                              className={input}
                              value={o.extra_price}
                              onChange={(e) =>
                                setOpts((prev) =>
                                  prev.map((x) => (x.id === o.id ? { ...x, extra_price: e.target.value } : x)),
                                )
                              }
                            />
                          </label>
                          <label className="flex h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-ink/15 bg-white px-3 text-xs font-bold">
                            <input
                              type="checkbox"
                              checked={o.needs_72h}
                              onChange={(e) =>
                                setOpts((prev) =>
                                  prev.map((x) => (x.id === o.id ? { ...x, needs_72h: e.target.checked } : x)),
                                )
                              }
                              className="accent-berry"
                            />
                            72h notice
                          </label>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              disabled={busy === o.id}
                              onClick={() => void saveOption(o)}
                              className="inline-flex h-[42px] items-center gap-1 rounded-full bg-berry px-4 text-xs font-bold text-white shadow-soft hover:opacity-95"
                            >
                              <Check size={14} aria-hidden="true" />
                              {busy === o.id ? 'Saving…' : 'Save'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingOptId(null)}
                              aria-label="Cancel edit"
                              className="grid h-[42px] w-[42px] place-items-center rounded-full border border-ink/15 bg-white text-ink/70 hover:bg-pink"
                            >
                              <X size={15} />
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        </div>
      )}
    </div>
  )
}
