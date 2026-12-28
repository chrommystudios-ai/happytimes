import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { staticMenu, type MenuData, type OptionType } from './menuData'

export interface MenuState extends MenuData {
  loading: boolean
  live: boolean
  error: string
}

/** Static menu (same as the seed) until Supabase is configured; then the live menu. */
export function useMenu(): MenuState {
  const [state, setState] = useState<MenuState>({
    ...staticMenu,
    loading: Boolean(supabase),
    live: false,
    error: '',
  })

  useEffect(() => {
    if (!supabase) return
    let alive = true
    void (async () => {
      const [c, p, o] = await Promise.all([
        supabase.from('categories').select('slug,name,kind,sort_order').order('sort_order'),
        supabase
          .from('products')
          .select('id,slug,name,description,sort_order,categories(slug,kind),product_prices(weight_kg,price)')
          .eq('active', true)
          .order('sort_order'),
        supabase
          .from('custom_options')
          .select('id,type,name,extra_price,needs_72h')
          .eq('active', true)
          .order('sort_order'),
      ])
      if (!alive) return
      if (c.error || p.error || o.error || !c.data?.length) {
        setState((prev) => ({
          ...prev,
          loading: false,
          error: c.error?.message || p.error?.message || o.error?.message || '',
        }))
        return
      }
      const catOrder = new Map(c.data.map((x, i) => [x.slug, i]))
      type Row = {
        id: string
        slug: string
        name: string
        description?: string
        categories: { slug: string; kind: 'cake' | 'brownie' } | null
        product_prices: { weight_kg: number; price: number }[]
      }
      const products = (p.data as unknown as Row[])
        .filter((r) => r.categories)
        .map((r) => ({
          id: r.id,
          slug: r.slug,
          name: r.name,
          description: r.description || '',
          category: r.categories!.slug,
          kind: r.categories!.kind,
          p1: Number(r.product_prices.find((x) => Number(x.weight_kg) === 1)?.price ?? 0),
          p05: Number(r.product_prices.find((x) => Number(x.weight_kg) === 0.5)?.price ?? 0),
        }))
        .sort((a, b) => (catOrder.get(a.category) ?? 0) - (catOrder.get(b.category) ?? 0))
      setState({
        categories: c.data.map((x) => ({ slug: x.slug, name: x.name, kind: x.kind })),
        products,
        options: o.data.map((x) => ({
          id: x.id,
          type: x.type as OptionType,
          name: x.name,
          price: Number(x.extra_price),
          needs72h: Boolean(x.needs_72h),
        })),
        loading: false,
        live: true,
        error: '',
      })
    })()
    return () => {
      alive = false
    }
  }, [])

  return state
}
