import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Clock, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import Select from '../../components/ui/Select'
import { ListPageSkeleton } from '../../components/ui/Skeleton'
import type { CategoryKind, OptionType } from '../../features/menu/menuData'
import { inr } from '../../features/menu/pricing'
import { readCache, writeCache } from '../../lib/cache'
import { supabase } from '../../lib/supabase'

interface CatRow {
  id: string
  slug: string
  name: string
  kind: CategoryKind
  sort_order: number
}

interface BuilderCatRow {
  slug: string
  name: string
  multi_select: boolean
  applies_to_kinds: CategoryKind[]
  active: boolean
  sort_order: number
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

const KIND_OPTIONS: { value: CategoryKind; label: string }[] = [
  { value: 'cake', label: 'Cakes' },
  { value: 'brownie', label: 'Brownies' },
  { value: 'cupcake', label: 'Cupcakes' },
]

const KIND_LABEL: Record<CategoryKind, string> = {
  cake: 'Cakes',
  brownie: 'Brownies',
  cupcake: 'Cupcakes',
}

const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1]

type MenuCache = {
  cats: CatRow[]
  builderCats: BuilderCatRow[]
  prods: ProdRow[]
  opts: OptRow[]
}

function slugify(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
}

export default function AdminMenu() {
  const cached = readCache<MenuCache>('admin:menu')
  const [tab, setTab] = useState<'products' | 'options' | 'categories'>('products')
  const [cats, setCats] = useState<CatRow[]>(() => cached?.cats ?? [])
  const [builderCats, setBuilderCats] = useState<BuilderCatRow[]>(() => cached?.builderCats ?? [])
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

  // Categories tab state (Builder categories + Menu categories)
  const [showAddBc, setShowAddBc] = useState(false)
  const [editingBcSlug, setEditingBcSlug] = useState<string | null>(null)
  const [newBcName, setNewBcName] = useState('')
  const [newBcMulti, setNewBcMulti] = useState(false)
  const [newBcKinds, setNewBcKinds] = useState<CategoryKind[]>(['cake', 'cupcake'])

  const [showAddCat, setShowAddCat] = useState(false)
  const [editingCatId, setEditingCatId] = useState<string | null>(null)
  const [newCatName, setNewCatName] = useState('')
  const [newCatKind, setNewCatKind] = useState<CategoryKind>('cake')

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
      const [c, bc, p, o] = await Promise.all([
        client.from('categories').select('id,slug,name,kind,sort_order').order('sort_order'),
        client
          .from('builder_categories')
          .select('slug,name,multi_select,applies_to_kinds,active,sort_order')
          .order('sort_order'),
        client
          .from('products')
          .select('id,category_id,name,active,sort_order,product_prices(weight_kg,price)')
          .order('sort_order'),
        client
          .from('custom_options')
          .select('id,type,name,extra_price,needs_72h,active')
          .order('type')
          .order('sort_order'),
      ])
      if (!alive) return

      const catList = ((c.data ?? []) as CatRow[]).map((x) => ({
        ...x,
        kind: (x.kind ?? 'cake') as CategoryKind,
        sort_order: Number(x.sort_order ?? 0),
      }))
      const bcList = ((bc.data ?? []) as BuilderCatRow[]).map((x) => ({
        slug: x.slug,
        name: x.name,
        multi_select: Boolean(x.multi_select),
        applies_to_kinds: (x.applies_to_kinds ?? ['cake', 'brownie', 'cupcake']) as CategoryKind[],
        active: Boolean(x.active),
        sort_order: Number(x.sort_order ?? 0),
      }))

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

      setCats(catList)
      if (catList[0]) setNewCat((prev) => prev || catList[0].id)
      setBuilderCats(bcList)
      if (bcList[0]) {
        setOptType((prev) => (bcList.some((b) => b.slug === prev) ? prev : bcList[0].slug))
      }
      setProds(nextProds)
      setOpts(nextOpts)
      writeCache('admin:menu', { cats: catList, builderCats: bcList, prods: nextProds, opts: nextOpts })
      setLoading(false)
    })()

    return () => {
      alive = false
    }
  }, [])

  const catById = useMemo(() => new Map(cats.map((c) => [c.id, c])), [cats])
  const bcBySlug = useMemo(() => new Map(builderCats.map((b) => [b.slug, b])), [builderCats])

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
      const bcName = bcBySlug.get(o.type)?.name.toLowerCase() ?? o.type.toLowerCase()
      return o.name.toLowerCase().includes(q) || bcName.includes(q)
    })
  }, [opts, optQuery, optTypeFilter, bcBySlug])

  function syncMenuCache(next: Partial<MenuCache>) {
    writeCache('admin:menu', {
      cats: next.cats ?? cats,
      builderCats: next.builderCats ?? builderCats,
      prods: next.prods ?? prods,
      opts: next.opts ?? opts,
    })
  }

  /* ---- Product actions ---- */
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
    syncMenuCache({})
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
    const nextProds = prods.map((x) => (x.id === p.id ? { ...x, active: next } : x))
    setProds(nextProds)
    syncMenuCache({ prods: nextProds })
  }

  async function addProduct(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    const p1 = Number(newP1)
    const p05 = Number(newP05)
    if (!newName.trim() || !newCat || Number.isNaN(p1) || p1 < 0 || Number.isNaN(p05) || p05 < 0) {
      setMsg('Enter name, category, 1 kg / Box of 12 price, and ½ kg / Box of 6 price.')
      return
    }
    const slug = `${slugify(newName) || 'item'}-${Date.now().toString(36).slice(-4)}`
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
    const nextProds = [...prods, { ...prod, p1: String(p1), p05: String(p05) }]
    setProds(nextProds)
    syncMenuCache({ prods: nextProds })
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
    const nextProds = prods.filter((x) => x.id !== p.id)
    setProds(nextProds)
    syncMenuCache({ prods: nextProds })
    if (editingProdId === p.id) setEditingProdId(null)
    setMsg(`Removed ${p.name}.`)
  }

  /* ---- Builder option actions ---- */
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
    const nextOpts = opts.filter((x) => x.id !== o.id)
    setOpts(nextOpts)
    syncMenuCache({ opts: nextOpts })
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
      .update({ type: o.type, name: o.name.trim(), extra_price: extra, needs_72h: o.needs_72h, active: o.active })
      .eq('id', o.id)
    setBusy(null)
    if (error) {
      setMsg(error.message)
      return
    }
    setEditingOptId(null)
    syncMenuCache({})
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
    const nextOpts = opts.map((x) => (x.id === o.id ? { ...x, active: next } : x))
    setOpts(nextOpts)
    syncMenuCache({ opts: nextOpts })
  }

  async function addOption(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    const extra = Number(optPrice)
    if (!optType || !optName.trim() || Number.isNaN(extra) || extra < 0) {
      setMsg('Select a builder category and enter a valid option name and price.')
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
    const nextOpts = [
      ...opts,
      {
        id: data.id,
        type: data.type as OptionType,
        name: data.name,
        extra_price: String(data.extra_price),
        needs_72h: Boolean(data.needs_72h),
        active: Boolean(data.active),
      },
    ]
    setOpts(nextOpts)
    syncMenuCache({ opts: nextOpts })
    setOptName('')
    setOptPrice('0')
    setOpt72(false)
    setShowAddOpt(false)
    setMsg(`Added option ${data.name}.`)
  }

  /* ---- Builder category actions ---- */
  function toggleKindInList(list: CategoryKind[], kind: CategoryKind): CategoryKind[] {
    if (list.includes(kind)) {
      return list.length > 1 ? list.filter((k) => k !== kind) : list
    }
    return [...list, kind]
  }

  async function addBuilderCategory(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    const cleanName = newBcName.trim()
    const baseSlug = slugify(cleanName)
    if (!cleanName || !baseSlug) {
      setMsg('Enter a valid builder category name.')
      return
    }
    let slug = baseSlug
    if (builderCats.some((b) => b.slug === slug)) {
      slug = `${baseSlug}-${Date.now().toString(36).slice(-3)}`
    }
    setBusy('new-bc')
    setMsg('')
    const row = {
      slug,
      name: cleanName,
      multi_select: newBcMulti,
      applies_to_kinds: newBcKinds,
      active: true,
      sort_order: builderCats.length + 1,
    }
    const { data, error } = await supabase
      .from('builder_categories')
      .insert(row)
      .select('slug,name,multi_select,applies_to_kinds,active,sort_order')
      .single()
    setBusy(null)
    if (error || !data) {
      setMsg(error?.message ?? 'Could not add builder category.')
      return
    }
    const created: BuilderCatRow = {
      slug: data.slug,
      name: data.name,
      multi_select: Boolean(data.multi_select),
      applies_to_kinds: (data.applies_to_kinds ?? ['cake', 'brownie', 'cupcake']) as CategoryKind[],
      active: Boolean(data.active),
      sort_order: Number(data.sort_order ?? 0),
    }
    const nextBc = [...builderCats, created]
    setBuilderCats(nextBc)
    setOptType(created.slug)
    syncMenuCache({ builderCats: nextBc })
    setNewBcName('')
    setNewBcMulti(false)
    setNewBcKinds(['cake', 'cupcake'])
    setShowAddBc(false)
    setMsg(`Added builder category "${created.name}". Now you can add options to it under Builder options.`)
  }

  async function saveBuilderCategory(bc: BuilderCatRow) {
    if (!supabase) return
    if (!bc.name.trim() || bc.applies_to_kinds.length === 0) {
      setMsg('Enter a category name and select at least one product type.')
      return
    }
    setBusy(`bc:${bc.slug}`)
    setMsg('')
    const { error } = await supabase
      .from('builder_categories')
      .update({
        name: bc.name.trim(),
        multi_select: bc.multi_select,
        applies_to_kinds: bc.applies_to_kinds,
        active: bc.active,
      })
      .eq('slug', bc.slug)
    setBusy(null)
    if (error) {
      setMsg(error.message)
      return
    }
    setEditingBcSlug(null)
    syncMenuCache({})
    setMsg(`Saved builder category "${bc.name.trim()}".`)
  }

  async function toggleBuilderCatActive(bc: BuilderCatRow) {
    if (!supabase) return
    const next = !bc.active
    setBusy(`bc:${bc.slug}`)
    setMsg('')
    const { error } = await supabase.from('builder_categories').update({ active: next }).eq('slug', bc.slug)
    setBusy(null)
    if (error) {
      setMsg(error.message)
      return
    }
    const nextBc = builderCats.map((x) => (x.slug === bc.slug ? { ...x, active: next } : x))
    setBuilderCats(nextBc)
    syncMenuCache({ builderCats: nextBc })
  }

  async function deleteBuilderCategory(bc: BuilderCatRow) {
    if (!supabase) return
    setBusy(`bc:${bc.slug}`)
    setMsg('')
    const { error } = await supabase.from('builder_categories').delete().eq('slug', bc.slug)
    setBusy(null)
    setConfirmDeleteId(null)
    if (error) {
      setMsg(error.message)
      return
    }
    const nextBc = builderCats.filter((x) => x.slug !== bc.slug)
    const nextOpts = opts.filter((o) => o.type !== bc.slug)
    setBuilderCats(nextBc)
    setOpts(nextOpts)
    if (optTypeFilter === bc.slug) setOptTypeFilter('all')
    if (optType === bc.slug) setOptType(nextBc[0]?.slug ?? '')
    syncMenuCache({ builderCats: nextBc, opts: nextOpts })
    if (editingBcSlug === bc.slug) setEditingBcSlug(null)
    setMsg(`Deleted builder category "${bc.name}".`)
  }

  /* ---- Menu category actions ---- */
  async function addMenuCategory(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    const cleanName = newCatName.trim()
    const baseSlug = slugify(cleanName)
    if (!cleanName || !baseSlug) {
      setMsg('Enter a menu category name.')
      return
    }
    const slug = cats.some((c) => c.slug === baseSlug)
      ? `${baseSlug}-${Date.now().toString(36).slice(-3)}`
      : baseSlug
    setBusy('new-cat')
    setMsg('')
    const { data, error } = await supabase
      .from('categories')
      .insert({ slug, name: cleanName, kind: newCatKind, sort_order: cats.length + 1 })
      .select('id,slug,name,kind,sort_order')
      .single()
    setBusy(null)
    if (error || !data) {
      setMsg(error?.message ?? 'Could not add menu category.')
      return
    }
    const created: CatRow = {
      id: data.id,
      slug: data.slug,
      name: data.name,
      kind: data.kind as CategoryKind,
      sort_order: Number(data.sort_order ?? 0),
    }
    const nextCats = [...cats, created]
    setCats(nextCats)
    syncMenuCache({ cats: nextCats })
    setNewCatName('')
    setNewCatKind('cake')
    setShowAddCat(false)
    setMsg(`Added menu category "${created.name}".`)
  }

  async function saveMenuCategory(c: CatRow) {
    if (!supabase) return
    if (!c.name.trim()) {
      setMsg('Enter a category name.')
      return
    }
    setBusy(`cat:${c.id}`)
    setMsg('')
    const { error } = await supabase
      .from('categories')
      .update({ name: c.name.trim(), kind: c.kind })
      .eq('id', c.id)
    setBusy(null)
    if (error) {
      setMsg(error.message)
      return
    }
    setEditingCatId(null)
    syncMenuCache({})
    setMsg(`Saved category "${c.name.trim()}".`)
  }

  async function deleteMenuCategory(c: CatRow) {
    if (!supabase) return
    const prodCount = prods.filter((p) => p.category_id === c.id).length
    if (prodCount > 0) {
      setMsg(`Cannot delete "${c.name}" while ${prodCount} product(s) are assigned to it. Move or delete those products first.`)
      setConfirmDeleteId(null)
      return
    }
    setBusy(`cat:${c.id}`)
    setMsg('')
    const { error } = await supabase.from('categories').delete().eq('id', c.id)
    setBusy(null)
    setConfirmDeleteId(null)
    if (error) {
      setMsg(error.message)
      return
    }
    const nextCats = cats.filter((x) => x.id !== c.id)
    setCats(nextCats)
    if (catFilter === c.id) setCatFilter('all')
    if (newCat === c.id) setNewCat(nextCats[0]?.id ?? '')
    syncMenuCache({ cats: nextCats })
    if (editingCatId === c.id) setEditingCatId(null)
    setMsg(`Deleted menu category "${c.name}".`)
  }

  const input = 'min-h-[42px] w-full rounded-xl border border-ink/20 bg-white px-3 text-sm focus:border-berry focus:outline-none'
  const pillBtn = (active: boolean) =>
    `min-h-[36px] rounded-full px-3.5 text-xs font-bold transition ${
      active ? 'bg-berry text-white shadow-soft' : 'bg-white/80 text-berry hover:bg-pink'
    }`

  if (loading) return <ListPageSkeleton tiles={0} rows={6} />

  const newProdKind = catById.get(newCat)?.kind ?? 'cake'
  const tabIndex = tab === 'products' ? 0 : tab === 'options' ? 1 : 2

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
        <div className="relative inline-grid grid-cols-3 rounded-full bg-berry/10 p-1" role="tablist" aria-label="Menu sections">
          <span
            className="pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-8px)/3)]"
            aria-hidden="true"
          >
            <motion.span
              className="block h-full rounded-full bg-berry shadow-soft"
              initial={false}
              animate={{ x: `${tabIndex * 100}%` }}
              transition={{ duration: 0.4, ease: EXPO }}
            />
          </span>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'products'}
            onClick={() => setTab('products')}
            className={`relative z-[1] h-9 rounded-full px-3 text-xs font-bold transition-colors sm:px-4 sm:text-sm ${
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
            className={`relative z-[1] h-9 rounded-full px-3 text-xs font-bold transition-colors sm:px-4 sm:text-sm ${
              tab === 'options' ? 'text-white' : 'text-berry/80 hover:text-berry'
            }`}
          >
            Options ({opts.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'categories'}
            onClick={() => setTab('categories')}
            className={`relative z-[1] h-9 rounded-full px-3 text-xs font-bold transition-colors sm:px-4 sm:text-sm ${
              tab === 'categories' ? 'text-white' : 'text-berry/80 hover:text-berry'
            }`}
          >
            Categories ({builderCats.length + cats.length})
          </button>
        </div>

        {tab === 'products' ? (
          <Button type="button" onClick={() => setShowAddProd((s) => !s)}>
            {showAddProd ? <X size={15} className="mr-1.5" /> : <Plus size={15} className="mr-1.5" />}
            {showAddProd ? 'Close' : 'Add product'}
          </Button>
        ) : tab === 'options' ? (
          <Button type="button" onClick={() => setShowAddOpt((s) => !s)}>
            {showAddOpt ? <X size={15} className="mr-1.5" /> : <Plus size={15} className="mr-1.5" />}
            {showAddOpt ? 'Close' : 'Add option'}
          </Button>
        ) : (
          <Button type="button" onClick={() => setShowAddBc((s) => !s)}>
            {showAddBc ? <X size={15} className="mr-1.5" /> : <Plus size={15} className="mr-1.5" />}
            {showAddBc ? 'Close' : 'Add builder category'}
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
                  <form onSubmit={(e) => void addProduct(e)} className="mt-3 grid gap-3 sm:grid-cols-[1.6fr_1.1fr_110px_110px_auto] sm:items-end">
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
                      {newProdKind === 'cupcake' ? 'Box of 6 (₹) *' : '½ kg (₹) *'}
                      <input type="number" min={0} className={input} value={newP05} onChange={(e) => setNewP05(e.target.value)} required />
                    </label>
                    <label className="grid gap-1 text-xs font-bold">
                      {newProdKind === 'cupcake' ? 'Box of 12 (₹) *' : '1 kg (₹) *'}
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
                  placeholder="Search cakes, brownies, cupcakes…"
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
                  const prodCat = catById.get(p.category_id)
                  const catName = prodCat?.name ?? 'Cake'
                  const isCupcake = prodCat?.kind === 'cupcake'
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
                              {isCupcake ? 'Box of 6' : '½ kg'}: <strong className="text-berry">{inr(Number(p.p05))}</strong> ·{' '}
                              {isCupcake ? 'Box of 12' : '1 kg'}: <strong className="text-berry">{inr(Number(p.p1))}</strong>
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
                        <div className="grid gap-3 rounded-2xl border border-berry/25 bg-pink/25 p-3.5 sm:grid-cols-[1.5fr_1fr_105px_105px_auto] sm:items-end">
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
                            {isCupcake ? 'Box of 6 (₹)' : '½ kg (₹)'}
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
                            {isCupcake ? 'Box of 12 (₹)' : '1 kg (₹)'}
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
                  <form onSubmit={(e) => void addOption(e)} className="mt-3 grid gap-3 sm:grid-cols-[160px_1.4fr_100px_auto_auto] sm:items-end">
                    <div className="grid gap-1 text-xs font-bold">
                      <span>Builder category</span>
                      <Select
                        ariaLabel="Builder category"
                        value={optType}
                        onChange={(v) => setOptType(v as OptionType)}
                        options={builderCats.map((b) => ({ value: b.slug, label: b.name }))}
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
                    <Button type="submit" disabled={busy === 'new-opt' || builderCats.length === 0}>
                      {busy === 'new-opt' ? 'Adding…' : 'Create'}
                    </Button>
                  </form>
                </Card>
              </motion.div>
            )}
          </AnimatePresence>

          <Card className="grid gap-4">
            {/* Builder Category Chips & Search */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 pb-3">
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={() => setOptTypeFilter('all')} className={pillBtn(optTypeFilter === 'all')}>
                  All ({opts.length})
                </button>
                {builderCats.map((bc) => (
                  <button
                    key={bc.slug}
                    type="button"
                    onClick={() => setOptTypeFilter(bc.slug)}
                    className={pillBtn(optTypeFilter === bc.slug)}
                  >
                    {bc.name}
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
                  placeholder="Search shapes, frostings, toppings…"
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
                  const typeLabel = bcBySlug.get(o.type)?.name ?? o.type
                  return (
                    <li key={o.id} className="py-3 first:pt-1 last:pb-1">
                      {!isEditing ? (
                        <div className="flex flex-col gap-2.5 rounded-2xl px-2 py-2 transition hover:bg-pink/30 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-berry/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-berry">
                                {typeLabel}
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
                            Option name ({typeLabel})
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

      {/* CATEGORIES & BUILDER STEPS TAB */}
      {tab === 'categories' && (
        <div className="grid gap-5">
          <AnimatePresence initial={false}>
            {showAddBc && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.25, ease: EXPO }}
              >
                <Card>
                  <h2 className="text-lg font-black text-coral">New builder category</h2>
                  <p className="mt-1 text-xs text-ink/70">
                    Add custom steps to the Custom Builder (e.g. Boxes, Drizzle, Gift Topper).
                  </p>
                  <form onSubmit={(e) => void addBuilderCategory(e)} className="mt-3 grid gap-3 sm:grid-cols-[1.3fr_auto_auto_auto] sm:items-end">
                    <label className="grid gap-1 text-xs font-bold">
                      Category name *
                      <input
                        className={input}
                        value={newBcName}
                        onChange={(e) => setNewBcName(e.target.value)}
                        placeholder="Gift box"
                        required
                      />
                    </label>
                    <label className="flex h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-ink/15 bg-white px-3 text-xs font-bold">
                      <input
                        type="checkbox"
                        checked={newBcMulti}
                        onChange={(e) => setNewBcMulti(e.target.checked)}
                        className="accent-berry"
                      />
                      Multi-select
                    </label>
                    <div className="grid gap-1 text-xs font-bold">
                      <span>Show for</span>
                      <div className="flex flex-wrap gap-1.5">
                        {KIND_OPTIONS.map((k) => {
                          const on = newBcKinds.includes(k.value)
                          return (
                            <button
                              key={k.value}
                              type="button"
                              aria-pressed={on}
                              onClick={() => setNewBcKinds((prev) => toggleKindInList(prev, k.value))}
                              className={`h-9 rounded-full px-3 text-xs font-bold transition ${
                                on ? 'bg-berry text-white shadow-soft' : 'border border-ink/15 bg-white text-ink/75 hover:bg-pink/40'
                              }`}
                            >
                              {k.label}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                    <Button type="submit" disabled={busy === 'new-bc'}>
                      {busy === 'new-bc' ? 'Adding…' : 'Create'}
                    </Button>
                  </form>
                </Card>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Builder Categories Card */}
          <Card className="grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 pb-3">
              <div>
                <h2 className="text-lg font-black text-coral">Builder categories</h2>
                <p className="text-xs text-ink/70">
                  Control which option categories appear in the Custom Builder. Deleting a builder category removes its options too.
                </p>
              </div>
            </div>

            {builderCats.length === 0 ? (
              <p className="py-6 text-center text-sm text-ink/65">No builder categories configured.</p>
            ) : (
              <ul className="divide-y divide-ink/10">
                {builderCats.map((bc) => {
                  const isEditing = editingBcSlug === bc.slug
                  const optionCount = opts.filter((o) => o.type === bc.slug).length
                  const delKey = `bc:${bc.slug}`
                  return (
                    <li key={bc.slug} className="py-3 first:pt-1 last:pb-1">
                      {!isEditing ? (
                        <div className="flex flex-col gap-2.5 rounded-2xl px-2 py-2 transition hover:bg-pink/30 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`font-bold ${bc.active ? 'text-ink' : 'text-ink/50 line-through'}`}>
                                {bc.name}
                              </span>
                              <span className="rounded-full bg-pink/70 px-2.5 py-0.5 text-[11px] font-bold text-berry">
                                {bc.multi_select ? 'Multi-select' : 'Single pick'}
                              </span>
                              <span className="rounded-full bg-ink/10 px-2.5 py-0.5 text-[11px] font-bold text-ink/75">
                                {optionCount} option{optionCount === 1 ? '' : 's'}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-ink/70">
                              Applies to: <strong>{bc.applies_to_kinds.map((k) => KIND_LABEL[k]).join(', ')}</strong>
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={busy === delKey}
                              onClick={() => void toggleBuilderCatActive(bc)}
                              className={`h-8 rounded-full px-3 text-xs font-bold transition ${
                                bc.active
                                  ? 'bg-[#DFF2E6] text-[#1D6B4A] hover:opacity-90'
                                  : 'bg-ink/10 text-ink/70 hover:bg-ink/15'
                              }`}
                            >
                              {bc.active ? 'Active' : 'Paused'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(null)
                                setEditingBcSlug(bc.slug)
                              }}
                              className="inline-flex h-8 items-center gap-1 rounded-full border border-berry/25 bg-white px-3 text-xs font-bold text-berry transition hover:bg-pink"
                            >
                              <Pencil size={12} aria-hidden="true" />
                              Edit
                            </button>
                            {confirmDeleteId === delKey ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={busy === delKey}
                                  onClick={() => void deleteBuilderCategory(bc)}
                                  className="h-8 rounded-full bg-berry px-3 text-xs font-bold text-white shadow-soft hover:opacity-95"
                                >
                                  {busy === delKey ? 'Deleting…' : optionCount > 0 ? `Delete (${optionCount} opts)` : 'Confirm'}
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
                                aria-label={`Delete builder category ${bc.name}`}
                                onClick={() => setConfirmDeleteId(delKey)}
                                className="grid h-8 w-8 place-items-center rounded-full border border-berry/20 bg-white text-berry/75 transition hover:bg-pink hover:text-berry"
                              >
                                <Trash2 size={13} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="grid gap-3 rounded-2xl border border-berry/25 bg-pink/25 p-3.5 sm:grid-cols-[1.2fr_auto_auto_auto] sm:items-end">
                          <label className="grid gap-1 text-xs font-bold">
                            Category name
                            <input
                              className={input}
                              value={bc.name}
                              onChange={(e) =>
                                setBuilderCats((prev) =>
                                  prev.map((x) => (x.slug === bc.slug ? { ...x, name: e.target.value } : x)),
                                )
                              }
                            />
                          </label>
                          <label className="flex h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-ink/15 bg-white px-3 text-xs font-bold">
                            <input
                              type="checkbox"
                              checked={bc.multi_select}
                              onChange={(e) =>
                                setBuilderCats((prev) =>
                                  prev.map((x) => (x.slug === bc.slug ? { ...x, multi_select: e.target.checked } : x)),
                                )
                              }
                              className="accent-berry"
                            />
                            Multi-select
                          </label>
                          <div className="grid gap-1 text-xs font-bold">
                            <span>Show for</span>
                            <div className="flex flex-wrap gap-1.5">
                              {KIND_OPTIONS.map((k) => {
                                const on = bc.applies_to_kinds.includes(k.value)
                                return (
                                  <button
                                    key={k.value}
                                    type="button"
                                    aria-pressed={on}
                                    onClick={() =>
                                      setBuilderCats((prev) =>
                                        prev.map((x) =>
                                          x.slug === bc.slug
                                            ? { ...x, applies_to_kinds: toggleKindInList(x.applies_to_kinds, k.value) }
                                            : x,
                                        ),
                                      )
                                    }
                                    className={`h-9 rounded-full px-3 text-xs font-bold transition ${
                                      on ? 'bg-berry text-white shadow-soft' : 'border border-ink/15 bg-white text-ink/75 hover:bg-pink/40'
                                    }`}
                                  >
                                    {k.label}
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              disabled={busy === delKey}
                              onClick={() => void saveBuilderCategory(bc)}
                              className="inline-flex h-[42px] items-center gap-1 rounded-full bg-berry px-4 text-xs font-bold text-white shadow-soft hover:opacity-95"
                            >
                              <Check size={14} aria-hidden="true" />
                              {busy === delKey ? 'Saving…' : 'Save'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingBcSlug(null)}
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

          {/* Menu Categories Card */}
          <Card className="grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 pb-3">
              <div>
                <h2 className="text-lg font-black text-coral">Menu categories</h2>
                <p className="text-xs text-ink/70">
                  Organise your menu sections (Cakes, Brownies, Cupcakes).
                </p>
              </div>
              <Button type="button" variant="ghost" onClick={() => setShowAddCat((s) => !s)}>
                {showAddCat ? <X size={14} className="mr-1" /> : <Plus size={14} className="mr-1" />}
                {showAddCat ? 'Close' : 'New menu category'}
              </Button>
            </div>

            <AnimatePresence initial={false}>
              {showAddCat && (
                <motion.form
                  onSubmit={(e) => void addMenuCategory(e)}
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="grid gap-3 rounded-2xl border border-berry/20 bg-pink/25 p-3.5 sm:grid-cols-[1.5fr_160px_auto] sm:items-end"
                >
                  <label className="grid gap-1 text-xs font-bold">
                    Category name *
                    <input
                      className={input}
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      placeholder="Cheesecakes"
                      required
                    />
                  </label>
                  <div className="grid gap-1 text-xs font-bold">
                    <span>Type</span>
                    <Select
                      ariaLabel="Menu category type"
                      value={newCatKind}
                      onChange={(v) => setNewCatKind(v as CategoryKind)}
                      options={KIND_OPTIONS}
                    />
                  </div>
                  <Button type="submit" disabled={busy === 'new-cat'}>
                    {busy === 'new-cat' ? 'Adding…' : 'Create'}
                  </Button>
                </motion.form>
              )}
            </AnimatePresence>

            <ul className="divide-y divide-ink/10">
              {cats.map((c) => {
                const isEditing = editingCatId === c.id
                const prodCount = prods.filter((p) => p.category_id === c.id).length
                const delKey = `cat:${c.id}`
                return (
                  <li key={c.id} className="py-3 first:pt-1 last:pb-1">
                    {!isEditing ? (
                      <div className="flex flex-col gap-2.5 rounded-2xl px-2 py-2 transition hover:bg-pink/30 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-ink">{c.name}</span>
                            <span className="rounded-full bg-berry/10 px-2.5 py-0.5 text-[11px] font-bold text-berry">
                              {KIND_LABEL[c.kind]}
                            </span>
                            <span className="rounded-full bg-ink/10 px-2.5 py-0.5 text-[11px] font-bold text-ink/75">
                              {prodCount} item{prodCount === 1 ? '' : 's'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null)
                              setEditingCatId(c.id)
                            }}
                            className="inline-flex h-8 items-center gap-1 rounded-full border border-berry/25 bg-white px-3 text-xs font-bold text-berry transition hover:bg-pink"
                          >
                            <Pencil size={12} aria-hidden="true" />
                            Edit
                          </button>
                          {confirmDeleteId === delKey ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={busy === delKey}
                                onClick={() => void deleteMenuCategory(c)}
                                className="h-8 rounded-full bg-berry px-3 text-xs font-bold text-white shadow-soft hover:opacity-95"
                              >
                                {busy === delKey ? 'Deleting…' : 'Confirm'}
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
                              aria-label={`Delete category ${c.name}`}
                              onClick={() => setConfirmDeleteId(delKey)}
                              className="grid h-8 w-8 place-items-center rounded-full border border-berry/20 bg-white text-berry/75 transition hover:bg-pink hover:text-berry"
                            >
                              <Trash2 size={13} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="grid gap-3 rounded-2xl border border-berry/25 bg-pink/25 p-3.5 sm:grid-cols-[1.5fr_160px_auto] sm:items-end">
                        <label className="grid gap-1 text-xs font-bold">
                          Category name
                          <input
                            className={input}
                            value={c.name}
                            onChange={(e) =>
                              setCats((prev) => prev.map((x) => (x.id === c.id ? { ...x, name: e.target.value } : x)))
                            }
                          />
                        </label>
                        <div className="grid gap-1 text-xs font-bold">
                          <span>Type</span>
                          <Select
                            ariaLabel={`Type for ${c.name}`}
                            value={c.kind}
                            onChange={(v) =>
                              setCats((prev) => prev.map((x) => (x.id === c.id ? { ...x, kind: v as CategoryKind } : x)))
                            }
                            options={KIND_OPTIONS}
                          />
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={busy === delKey}
                            onClick={() => void saveMenuCategory(c)}
                            className="inline-flex h-[42px] items-center gap-1 rounded-full bg-berry px-4 text-xs font-bold text-white shadow-soft hover:opacity-95"
                          >
                            <Check size={14} aria-hidden="true" />
                            {busy === delKey ? 'Saving…' : 'Save'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCatId(null)}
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
          </Card>
        </div>
      )}
    </div>
  )
}
