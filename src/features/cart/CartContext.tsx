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

export interface CartItem {
  id: string
  cakeId: string
  name: string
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
  photoVersion: number
  drawerOpen: boolean
  openDrawer: () => void
  closeDrawer: () => void
  add: (item: Omit<CartItem, 'id'>, openMiniCart?: boolean) => string
  updateItem: (id: string, patch: Partial<Omit<CartItem, 'id'>>) => void
  restoreItem: (item: CartItem, photo?: File) => void
  remove: (id: string) => void
  setQuantity: (id: string, quantity: number) => void
  clear: () => void
}

const KEY = 'happytimes.cart.v1'
const CartContext = createContext<CartValue | null>(null)

function load(): CartItem[] {
  try {
    const raw = localStorage.getItem(KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? (parsed as CartItem[]) : []
  } catch {
    return []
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
  const [photoVersion, setPhotoVersion] = useState(0)
  const [drawerOpen, setDrawerOpen] = useState(false)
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
      setDrawerOpen(false)
    }
    window.addEventListener('happytimes:logout', onLogout)
    return () => window.removeEventListener('happytimes:logout', onLogout)
  }, [])

  // Keep cart in sync across multiple open browser tabs
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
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

  const openDrawer = useCallback(() => setDrawerOpen(true), [])
  const closeDrawer = useCallback(() => setDrawerOpen(false), [])

  const add = useCallback((item: Omit<CartItem, 'id'>, openMiniCart = true) => {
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

    if (openMiniCart) setDrawerOpen(true)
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
    setDrawerOpen(false)
  }, [])

  const value = useMemo<CartValue>(
    () => ({
      items,
      count: items.reduce((n, i) => n + i.quantity, 0),
      subtotal: items.reduce((n, i) => n + i.unitPrice * i.quantity, 0),
      photoVersion,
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
    [items, photoVersion, drawerOpen, openDrawer, closeDrawer, add, updateItem, restoreItem, remove, setQuantity, clear],
  )
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCart(): CartValue {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside CartProvider')
  return ctx
}
