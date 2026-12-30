import { useEffect, useState } from 'react'
import { publishBusinessDetails } from '../../lib/siteConfig'
import { supabase } from '../../lib/supabase'
import { staticMenu, type CategoryKind, type MenuData, type OptionType } from './menuData'

export interface StorePublicSettings {
  deliveryFee: number
  egglessSurcharge: number
  standardLeadHours: number
  customLeadHours: number
  loyaltyEnabled: boolean
  loyaltyTarget: number
  pickupEnabled: boolean
}

export interface MenuState extends MenuData {
  settings: StorePublicSettings
  loading: boolean
  live: boolean
  error: string
}

const DEFAULT_STORE_SETTINGS: StorePublicSettings = {
  deliveryFee: 50,
  egglessSurcharge: 0,
  standardLeadHours: 48,
  customLeadHours: 72,
  loyaltyEnabled: true,
  loyaltyTarget: 6,
  pickupEnabled: true,
}

let cachedLiveMenu: MenuState | null = null
let inFlightMenuFetch: Promise<MenuState> | null = null
let lastMenuFetchedAt = 0

async function loadLiveMenu(fallbackState: MenuState): Promise<MenuState> {
  if (!supabase) return fallbackState
  if (inFlightMenuFetch) return inFlightMenuFetch

  const client = supabase
  const req = (async (): Promise<MenuState> => {
    const [c, p, o, bc, s] = await Promise.all([
      client.from('categories').select('slug,name,kind,sort_order').order('sort_order'),
      client
        .from('products')
        .select('id,slug,name,description,sort_order,categories(slug,kind),product_prices(weight_kg,price)')
        .eq('active', true)
        .order('sort_order'),
      client
        .from('custom_options')
        .select('id,type,name,extra_price,needs_72h')
        .eq('active', true)
        .order('sort_order'),
      client
        .from('builder_categories')
        .select('slug,name,multi_select,applies_to_kinds,sort_order')
        .eq('active', true)
        .order('sort_order'),
      client.from('settings').select('*').eq('id', 1).maybeSingle(),
    ])

    const sRow = (s.data ?? null) as Record<string, unknown> | null
    if (sRow) {
      publishBusinessDetails({
        name: typeof sRow.business_name === 'string' ? sRow.business_name : undefined,
        address: typeof sRow.business_address === 'string' ? sRow.business_address : undefined,
        phone: typeof sRow.contact_phone === 'string' ? sRow.contact_phone : undefined,
        whatsapp: typeof sRow.whatsapp === 'string' ? sRow.whatsapp : undefined,
        email: typeof sRow.contact_email === 'string' ? sRow.contact_email : undefined,
        fssai: typeof sRow.fssai_number === 'string' ? sRow.fssai_number : undefined,
        hours: typeof sRow.support_hours === 'string' ? sRow.support_hours : undefined,
      })
    }

    const liveSettings: StorePublicSettings = sRow
      ? {
          deliveryFee: Number(sRow.delivery_fee ?? 50),
          egglessSurcharge: Number(sRow.eggless_surcharge ?? 0),
          standardLeadHours: Number(sRow.standard_lead_hours ?? 48),
          customLeadHours: Number(sRow.custom_lead_hours ?? 72),
          loyaltyEnabled: typeof sRow.loyalty_enabled === 'boolean' ? sRow.loyalty_enabled : true,
          loyaltyTarget: Math.max(1, Number(sRow.loyalty_target ?? 6) || 6),
          pickupEnabled: typeof sRow.pickup_enabled === 'boolean' ? sRow.pickup_enabled : true,
        }
      : DEFAULT_STORE_SETTINGS

    if (c.error || p.error || o.error || !c.data?.length) {
      return {
        ...fallbackState,
        settings: liveSettings,
        loading: false,
        error: c.error?.message || p.error?.message || o.error?.message || '',
      }
    }

    const catOrder = new Map(c.data.map((x, i) => [x.slug, i]))
    type Row = {
      id: string
      slug: string
      name: string
      description?: string
      categories: { slug: string; kind: CategoryKind } | null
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

    const builderCategories = bc.data?.length
      ? bc.data.map((x) => ({
          slug: x.slug,
          name: x.name,
          multiSelect: Boolean(x.multi_select),
          appliesToKinds: (x.applies_to_kinds ?? ['cake', 'brownie', 'cupcake']) as CategoryKind[],
          sortOrder: Number(x.sort_order ?? 0),
        }))
      : staticMenu.builderCategories

    const result: MenuState = {
      categories: c.data.map((x) => ({ slug: x.slug, name: x.name, kind: x.kind as CategoryKind })),
      products,
      options: o.data.map((x) => ({
        id: x.id,
        type: x.type as OptionType,
        name: x.name,
        price: Number(x.extra_price),
        needs72h: Boolean(x.needs_72h),
      })),
      builderCategories,
      settings: liveSettings,
      loading: false,
      live: true,
      error: '',
    }
    cachedLiveMenu = result
    lastMenuFetchedAt = Date.now()
    return result
  })().finally(() => {
    if (inFlightMenuFetch === req) inFlightMenuFetch = null
  })

  inFlightMenuFetch = req
  return req
}

/** Static menu (same as the seed) until Supabase is configured; then the live menu & store settings. */
export function useMenu(): MenuState {
  const [state, setState] = useState<MenuState>(
    () =>
      cachedLiveMenu ?? {
        ...staticMenu,
        settings: DEFAULT_STORE_SETTINGS,
        loading: Boolean(supabase),
        live: false,
        error: '',
      },
  )

  useEffect(() => {
    if (!supabase) return
    if (cachedLiveMenu && Date.now() - lastMenuFetchedAt < 15000) return
    let alive = true
    void loadLiveMenu(state).then((next) => {
      if (alive) setState(next)
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return state
}
