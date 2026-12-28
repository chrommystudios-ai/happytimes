import { useEffect, useState, type FormEvent } from 'react'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import type { OptionType } from '../../features/menu/menuData'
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

export default function AdminMenu() {
  const [cats, setCats] = useState<CatRow[]>([])
  const [prods, setProds] = useState<ProdRow[]>([])
  const [opts, setOpts] = useState<OptRow[]>([])
  const [loading, setLoading] = useState(true)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  const [newName, setNewName] = useState('')
  const [newCat, setNewCat] = useState('')
  const [newP1, setNewP1] = useState('')
  const [newP05, setNewP05] = useState('')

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
      setProds(
        ((p.data ?? []) as RawProd[]).map((r) => ({
          id: r.id,
          category_id: r.category_id,
          name: r.name,
          active: r.active,
          p1: String(r.product_prices.find((x) => Number(x.weight_kg) === 1)?.price ?? 0),
          p05: String(r.product_prices.find((x) => Number(x.weight_kg) === 0.5)?.price ?? 0),
        })),
      )
      setOpts(
        (o.data ?? []).map((x) => ({
          id: x.id,
          type: x.type as OptionType,
          name: x.name,
          extra_price: String(x.extra_price),
          needs_72h: Boolean(x.needs_72h),
          active: Boolean(x.active),
        })),
      )
      setLoading(false)
    })()

    return () => {
      alive = false
    }
  }, [])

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
    setMsg(uErr?.message || prErr?.message || `Saved ${p.name}.`)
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
    setMsg(`Added ${prod.name}.`)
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
    setMsg(error?.message ?? `Saved ${o.name}.`)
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
    setMsg(`Added option ${data.name}.`)
  }

  const input = 'min-h-[40px] w-full rounded-xl border border-ink/25 bg-white px-3 text-sm'

  if (loading) return <Card><p role="status">Loading menu…</p></Card>

  return (
    <div className="grid gap-6">
      {msg && (
        <p role="status" className="rounded-xl bg-cream p-3 text-sm font-bold text-berry shadow-soft">
          {msg}
        </p>
      )}

      {/* Products */}
      <Card>
        <h2 className="text-xl font-black text-coral">Products &amp; prices</h2>
        <div className="mt-4 space-y-3">
          {prods.map((p) => (
            <div key={p.id} className="grid gap-2 rounded-xl border border-ink/15 bg-pink/30 p-3 sm:grid-cols-[1.5fr_1fr_80px_80px_auto_auto] sm:items-center">
              <input
                aria-label="Product name"
                className={input}
                value={p.name}
                onChange={(e) =>
                  setProds((prev) => prev.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x)))
                }
              />
              <select
                aria-label={`Category for ${p.name}`}
                className={input}
                value={p.category_id}
                onChange={(e) =>
                  setProds((prev) => prev.map((x) => (x.id === p.id ? { ...x, category_id: e.target.value } : x)))
                }
              >
                {cats.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <label className="grid text-[11px] font-bold">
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
              <label className="grid text-[11px] font-bold">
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
              <label className="flex items-center gap-1.5 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={p.active}
                  onChange={(e) =>
                    setProds((prev) => prev.map((x) => (x.id === p.id ? { ...x, active: e.target.checked } : x)))
                  }
                />
                Active
              </label>
              <Button type="button" disabled={busy === p.id} onClick={() => void saveProduct(p)}>
                {busy === p.id ? 'Saving…' : 'Save'}
              </Button>
            </div>
          ))}
        </div>

        <form onSubmit={addProduct} className="mt-6 grid gap-2 border-t border-ink/15 pt-4 sm:grid-cols-[1.5fr_1fr_90px_90px_auto] sm:items-end">
          <label className="grid gap-1 text-xs font-bold">
            New product name
            <input className={input} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Lotus Biscoff" />
          </label>
          <label className="grid gap-1 text-xs font-bold">
            Category
            <select className={input} value={newCat} onChange={(e) => setNewCat(e.target.value)}>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-bold">
            1 kg (₹)
            <input type="number" min={0} className={input} value={newP1} onChange={(e) => setNewP1(e.target.value)} />
          </label>
          <label className="grid gap-1 text-xs font-bold">
            ½ kg (₹)
            <input type="number" min={0} className={input} value={newP05} onChange={(e) => setNewP05(e.target.value)} />
          </label>
          <Button type="submit" disabled={busy === 'new-prod'}>
            {busy === 'new-prod' ? 'Adding…' : 'Add product'}
          </Button>
        </form>
      </Card>

      {/* Builder options */}
      <Card>
        <h2 className="text-xl font-black text-coral">Builder options</h2>
        <div className="mt-4 space-y-2">
          {opts.map((o) => (
            <div key={o.id} className="grid gap-2 rounded-xl border border-ink/15 bg-pink/30 p-3 sm:grid-cols-[90px_1fr_90px_auto_auto_auto] sm:items-center">
              <span className="text-xs font-bold uppercase text-berry">{o.type}</span>
              <input
                aria-label="Option name"
                className={input}
                value={o.name}
                onChange={(e) =>
                  setOpts((prev) => prev.map((x) => (x.id === o.id ? { ...x, name: e.target.value } : x)))
                }
              />
              <label className="grid text-[11px] font-bold">
                Extra (₹)
                <input
                  type="number"
                  min={0}
                  className={input}
                  value={o.extra_price}
                  onChange={(e) =>
                    setOpts((prev) => prev.map((x) => (x.id === o.id ? { ...x, extra_price: e.target.value } : x)))
                  }
                />
              </label>
              <label className="flex items-center gap-1.5 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={o.needs_72h}
                  onChange={(e) =>
                    setOpts((prev) => prev.map((x) => (x.id === o.id ? { ...x, needs_72h: e.target.checked } : x)))
                  }
                />
                72h notice
              </label>
              <label className="flex items-center gap-1.5 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={o.active}
                  onChange={(e) =>
                    setOpts((prev) => prev.map((x) => (x.id === o.id ? { ...x, active: e.target.checked } : x)))
                  }
                />
                Active
              </label>
              <Button type="button" disabled={busy === o.id} onClick={() => void saveOption(o)}>
                {busy === o.id ? 'Saving…' : 'Save'}
              </Button>
            </div>
          ))}
        </div>

        <form onSubmit={addOption} className="mt-6 grid gap-2 border-t border-ink/15 pt-4 sm:grid-cols-[110px_1fr_90px_auto_auto] sm:items-end">
          <label className="grid gap-1 text-xs font-bold">
            Type
            <select className={input} value={optType} onChange={(e) => setOptType(e.target.value as OptionType)}>
              {OPTION_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-bold">
            Option name
            <input className={input} value={optName} onChange={(e) => setOptName(e.target.value)} placeholder="Gold leaf" />
          </label>
          <label className="grid gap-1 text-xs font-bold">
            Extra (₹)
            <input type="number" min={0} className={input} value={optPrice} onChange={(e) => setOptPrice(e.target.value)} />
          </label>
          <label className="flex min-h-[40px] items-center gap-1.5 text-xs font-bold">
            <input type="checkbox" checked={opt72} onChange={(e) => setOpt72(e.target.checked)} />
            72h notice
          </label>
          <Button type="submit" disabled={busy === 'new-opt'}>
            {busy === 'new-opt' ? 'Adding…' : 'Add option'}
          </Button>
        </form>
      </Card>
    </div>
  )
}
