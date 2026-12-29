import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../auth/AuthContext'
import {
  clearPendingPhotos,
  getPendingPhoto,
  hydratePhotosFromIDB,
  removePendingPhoto,
  setPendingPhoto,
} from './photoStore'
import type { CategoryKind } from '../menu/menuData'
import type { FulfillmentType } from '../order/orderTypes'
import { validateCouponCode, type AppliedCoupon } from './coupons'

export interface LoyaltyReward {
  productId: string
  productName: string
  egg: 'egg' | 'eggless'
}

export interface CartItem {
  id: string
  cakeId: string
  name: string
  kind?: CategoryKind
  weightKg: number
  unitPrice: number // display only; server recomputes & Cart re-checks
  quantity: number
  options?: Record<string, string | string[]>
  message?: string
  messageColour?: string
  egg?: 'egg' | 'eggless'
  optionIds?: string[]
  notes?: string
  colour?: string
  rawNotes?: string
  photoName?: string
  photoPath?: string // storage path once uploaded after login
  needs72h?: boolean
}

interface CartValue {
  items: CartItem[]
  count: number
  subtotal: number
  coupon: AppliedCoupon | null
  discount: number
  setCoupon: (coupon: AppliedCoupon | null) => void
  fulfillment: FulfillmentType
  setFulfillment: (next: FulfillmentType) => void
  loyaltyReward: LoyaltyReward | null
  setLoyaltyReward: (next: LoyaltyReward | null) => void
  photoVersion: number
  lastAdded: { seq: number; name: string; weightKg: number; kind?: CategoryKind } | null
  dismissAdded: () => void
  drawerOpen: boolean
  openDrawer: () => void
  closeDrawer: () => void
  add: (item: Omit<CartItem, 'id'>, showToast?: boolean) => string
  updateItem: (id: string, patch: Partial<Omit<CartItem, 'id'>>) => void
  restoreItem: (item: CartItem, photo?: File) => void
  remove: (id: string) => void
  setQuantity: (id: string, quantity: number) => void
  clear: () => void
}

const KEY = 'happytimes.cart.v1'
const COUPON_KEY = 'happytimes.coupon.v1'
const FULFILLMENT_KEY = 'happytimes.fulfillment.v1'
const REWARD_KEY = 'happytimes.loyalty_reward.v1'
const CartContext = createContext<CartValue | null>(null)

function loadReward(): LoyaltyReward | null {
  try {
    const raw = localStorage.getItem(REWARD_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (
      parsed &&
      typeof parsed === 'object' &&
      'productId' in parsed &&
      typeof (parsed as LoyaltyReward).productId === 'string' &&
      typeof (parsed as LoyaltyReward).productName === 'string'
    ) {
      const r = parsed as LoyaltyReward
      return {
        productId: r.productId,
        productName: r.productName,
        egg: r.egg === 'eggless' ? 'eggless' : 'egg',
      }
    }
    return null
  } catch {
    return null
  }
}

function loadFulfillment(): FulfillmentType {
  try {
    return localStorage.getItem(FULFILLMENT_KEY) === 'pickup' ? 'pickup' : 'delivery'
  } catch {
    return 'delivery'
  }
}

function load(): CartItem[] {
  try {
    const raw = localStorage.getItem(KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? (parsed as CartItem[]) : []
  } catch {
    return []
  }
}

function loadCoupon(): AppliedCoupon | null {
  try {
    const raw = localStorage.getItem(COUPON_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (parsed && typeof parsed === 'object' && 'code' in parsed) {
      return parsed as AppliedCoupon
    }
    return null
  } catch {
    return null
  }
}

function itemSignature(item: Omit<CartItem, 'id'>): string {
  const opts = [...(item.optionIds ?? [])].sort().join(',')
  return [
    item.cakeId,
    item.weightKg,
    item.egg ?? 'egg',
    opts,
    (item.message ?? '').trim(),
    (item.messageColour ?? '').trim(),
    (item.notes ?? '').trim(),
  ].join('|')
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [items, setItems] = useState<CartItem[]>(load)
  const [coupon, setCouponState] = useState<AppliedCoupon | null>(loadCoupon)
  const [fulfillment, setFulfillmentState] = useState<FulfillmentType>(loadFulfillment)
  const [loyaltyReward, setLoyaltyRewardState] = useState<LoyaltyReward | null>(loadReward)
  const [photoVersion, setPhotoVersion] = useState(0)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [lastAdded, setLastAdded] = useState<{
    seq: number
    name: string
    weightKg: number
    kind?: CategoryKind
  } | null>(null)
  const addedTimerRef = useRef<number | null>(null)
  const uploadingRef = useRef<Set<string>>(new Set())

  // Hydrate any reference photos persisted in IndexedDB across refresh / OAuth redirect
  useEffect(() => {
    let alive = true
    void hydratePhotosFromIDB().then((loadedAny) => {
      if (alive && loadedAny) setPhotoVersion((v) => v + 1)
    })
    return () => {
      alive = false
    }
  }, [])

  // Upload pending IndexedDB reference photos automatically once signed in
  const uid = user?.id
  useEffect(() => {
    if (!supabase || !uid) return
    const client = supabase
    let alive = true

    for (const item of items) {
      if (item.photoPath || uploadingRef.current.has(item.id)) continue
      const file = getPendingPhoto(item.id)
      if (!file) continue

      uploadingRef.current.add(item.id)
      const ext = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
      const path = `${uid}/${crypto.randomUUID()}.${ext}`
      void client.storage
        .from('reference-photos')
        .upload(path, file, { contentType: file.type, upsert: false })
        .then(({ error }) => {
          uploadingRef.current.delete(item.id)
          if (!alive || error) return
          setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, photoPath: path } : x)))
        })
    }

    return () => {
      alive = false
    }
  }, [uid, items, photoVersion])

  // Clear cart state on logout
  useEffect(() => {
    const onLogout = () => {
      void clearPendingPhotos()
      setItems([])
      setCouponState(null)
      setFulfillmentState('delivery')
      setLoyaltyRewardState(null)
      setDrawerOpen(false)
    }
    window.addEventListener('happytimes:logout', onLogout)
    return () => window.removeEventListener('happytimes:logout', onLogout)
  }, [])

  // Keep cart in sync across multiple open browser tabs
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === FULFILLMENT_KEY) {
        setFulfillmentState(loadFulfillment())
        return
      }
      if (e.key === REWARD_KEY) {
        setLoyaltyRewardState(loadReward())
        return
      }
      if (e.key === COUPON_KEY) {
        setCouponState(loadCoupon())
        return
      }
      if (e.key !== KEY) return
      const next = load()
      setItems(next)
      if (next.length === 0) setDrawerOpen(false)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(items))
    } catch {
      /* storage unavailable */
    }
  }, [items])

  useEffect(() => {
    try {
      localStorage.setItem(FULFILLMENT_KEY, fulfillment)
    } catch {
      /* storage unavailable */
    }
  }, [fulfillment])

  useEffect(() => {
    try {
      if (coupon) localStorage.setItem(COUPON_KEY, JSON.stringify(coupon))
      else localStorage.removeItem(COUPON_KEY)
    } catch {
      /* storage unavailable */
    }
  }, [coupon])

  useEffect(() => {
    try {
      if (loyaltyReward) localStorage.setItem(REWARD_KEY, JSON.stringify(loyaltyReward))
      else localStorage.removeItem(REWARD_KEY)
    } catch {
      /* storage unavailable */
    }
  }, [loyaltyReward])

  const subtotal = useMemo(
    () => items.reduce((n, i) => n + i.unitPrice * i.quantity, 0),
    [items],
  )

  const couponCode = coupon?.code
  useEffect(() => {
    if (!couponCode) return
    let alive = true
    if (items.length === 0) {
      void Promise.resolve().then(() => {
        if (alive) setCouponState(null)
      })
      return () => {
        alive = false
      }
    }
    void validateCouponCode(couponCode, subtotal).then((res) => {
      if (!alive) return
      if (res.valid) setCouponState(res.coupon)
      else setCouponState(null)
    })
    return () => {
      alive = false
    }
  }, [couponCode, subtotal, items.length, uid])

  const setCoupon = useCallback((next: AppliedCoupon | null) => {
    setCouponState(next)
  }, [])

  const setFulfillment = useCallback((next: FulfillmentType) => {
    setFulfillmentState(next)
  }, [])

  const setLoyaltyReward = useCallback((next: LoyaltyReward | null) => {
    setLoyaltyRewardState(next)
  }, [])

  const openDrawer = useCallback(() => setDrawerOpen(true), [])
  const closeDrawer = useCallback(() => setDrawerOpen(false), [])
  const dismissAdded = useCallback(() => setLastAdded(null), [])

  const add = useCallback((item: Omit<CartItem, 'id'>, showToast = true) => {
    const sig = itemSignature(item)
    const hasCustomPhoto = Boolean(item.photoName || item.photoPath)
    let targetId = ''

    setItems((prev) => {
      if (!hasCustomPhoto) {
        const idx = prev.findIndex(
          (existing) => !existing.photoName && !existing.photoPath && itemSignature(existing) === sig,
        )
        if (idx >= 0) {
          targetId = prev[idx].id
          return prev.map((existing, i) =>
            i === idx
              ? { ...existing, quantity: Math.min(10, existing.quantity + item.quantity) }
              : existing,
          )
        }
      }
      targetId = crypto.randomUUID()
      return [...prev, { ...item, id: targetId }]
    })

    if (showToast) {
      if (addedTimerRef.current) window.clearTimeout(addedTimerRef.current)
      setLastAdded({ seq: Date.now() + Math.random(), name: item.name, weightKg: item.weightKg, kind: item.kind })
      addedTimerRef.current = window.setTimeout(() => setLastAdded(null), 2600)
    }
    return targetId
  }, [])

  const updateItem = useCallback((id: string, patch: Partial<Omit<CartItem, 'id'>>) => {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)))
  }, [])

  const restoreItem = useCallback((item: CartItem, photo?: File) => {
    if (photo) {
      setPendingPhoto(item.id, photo)
      setPhotoVersion((v) => v + 1)
    }
    setItems((prev) => (prev.some((i) => i.id === item.id) ? prev : [...prev, item]))
  }, [])

  const remove = useCallback((id: string) => {
    removePendingPhoto(id)
    setItems((p) => p.filter((i) => i.id !== id))
  }, [])

  const setQuantity = useCallback(
    (id: string, quantity: number) =>
      setItems((p) =>
        p.map((i) => (i.id === id ? { ...i, quantity: Math.max(1, Math.min(10, quantity)) } : i)),
      ),
    [],
  )

  const clear = useCallback(() => {
    void clearPendingPhotos()
    setItems([])
    setCouponState(null)
    setFulfillmentState('delivery')
    setLoyaltyRewardState(null)
    setDrawerOpen(false)
  }, [])

  const discount = coupon ? Math.min(subtotal, coupon.discountAmount) : 0

  const value = useMemo<CartValue>(
    () => ({
      items,
      count: items.reduce((n, i) => n + i.quantity, 0) + (loyaltyReward ? 1 : 0),
      subtotal,
      coupon,
      discount,
      setCoupon,
      fulfillment,
      setFulfillment,
      loyaltyReward,
      setLoyaltyReward,
      photoVersion,
      lastAdded,
      dismissAdded,
      drawerOpen,
      openDrawer,
      closeDrawer,
      add,
      updateItem,
      restoreItem,
      remove,
      setQuantity,
      clear,
    }),
    [items, subtotal, coupon, discount, setCoupon, fulfillment, setFulfillment, loyaltyReward, setLoyaltyReward, photoVersion, lastAdded, dismissAdded, drawerOpen, openDrawer, closeDrawer, add, updateItem, restoreItem, remove, setQuantity, clear],
  )
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCart(): CartValue {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside CartProvider')
  return ctx
}
