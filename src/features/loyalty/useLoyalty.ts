import { useCallback, useEffect, useSyncExternalStore } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { readCache, writeCache } from '../../lib/cache'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../auth/AuthContext'

export interface LoyaltyState {
  loading: boolean
  loyaltyEnabled: boolean
  target: number
  stampsEarned: number
  stampsRedeemed: number
  availableStamps: number
  currentCycleStamps: number
  ordersRemaining: number
  unlockedBoxes: number
  canClaim: boolean
  pendingOrders: number
  pickupEnabled: boolean
  deliveryFee: number
  refresh: () => void
}

interface RawLoyalty {
  fetched: boolean
  loyaltyEnabled: boolean
  target: number
  stampsEarned: number
  stampsRedeemed: number
  pendingOrders: number
  pickupEnabled: boolean
  deliveryFee: number
}

const EMPTY_RAW: RawLoyalty = Object.freeze({
  fetched: false,
  loyaltyEnabled: true,
  target: 6,
  stampsEarned: 0,
  stampsRedeemed: 0,
  pendingOrders: 0,
  pickupEnabled: true,
  deliveryFee: 50,
})

const snapshots = new Map<string, RawLoyalty>()
const inFlight = new Map<string, Promise<void>>()
const lastFetchedAt = new Map<string, number>()
const channels = new Map<string, { refs: number; ch: RealtimeChannel | null }>()
const listeners = new Set<() => void>()

function emit() {
  for (const fn of listeners) fn()
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

function getRawSnapshot(uid: string): RawLoyalty {
  if (!uid || !supabase) return EMPTY_RAW
  const mem = snapshots.get(uid)
  if (mem) return mem
  const cached = readCache<RawLoyalty>(`user:loyalty:${uid}`)
  if (cached) {
    snapshots.set(uid, cached)
    return cached
  }
  return EMPTY_RAW
}

function fetchLoyaltyFor(uid: string, force = false): Promise<void> {
  if (!supabase || !uid) return Promise.resolve()
  if (!force) {
    const existing = inFlight.get(uid)
    if (existing) return existing
    const age = Date.now() - (lastFetchedAt.get(uid) ?? 0)
    if (age < 3000 && snapshots.get(uid)?.fetched) return Promise.resolve()
  }

  const client = supabase
  const req = Promise.all([
    client
      .from('loyalty_cards')
      .select('stamps_earned,stamps_redeemed')
      .eq('user_id', uid)
      .maybeSingle(),
    client
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', uid)
      .eq('counts_toward_loyalty', true)
      .eq('status', 'placed'),
    client
      .from('settings')
      .select('loyalty_enabled,loyalty_target,pickup_enabled,delivery_fee')
      .eq('id', 1)
      .maybeSingle(),
  ])
    .then(([cardRes, pendingRes, settingsRes]) => {
      const prev = getRawSnapshot(uid)
      let stampsEarned = prev.stampsEarned
      let stampsRedeemed = prev.stampsRedeemed
      if (!cardRes.error && cardRes.data) {
        stampsEarned = Number(cardRes.data.stamps_earned ?? 0)
        stampsRedeemed = Number(cardRes.data.stamps_redeemed ?? 0)
      } else if (!cardRes.error) {
        stampsEarned = 0
        stampsRedeemed = 0
      }

      const pendingOrders = !pendingRes.error ? Number(pendingRes.count ?? 0) : prev.pendingOrders

      let loyaltyEnabled = prev.loyaltyEnabled
      let target = prev.target
      let pickupEnabled = prev.pickupEnabled
      let deliveryFee = prev.deliveryFee
      if (!settingsRes.error && settingsRes.data) {
        const s = settingsRes.data as Record<string, unknown>
        if (typeof s.loyalty_enabled === 'boolean') loyaltyEnabled = s.loyalty_enabled
        if (s.loyalty_target !== undefined) target = Math.max(1, Number(s.loyalty_target) || 6)
        if (typeof s.pickup_enabled === 'boolean') pickupEnabled = s.pickup_enabled
        if (s.delivery_fee !== undefined) deliveryFee = Number(s.delivery_fee) || 0
      }

      const next: RawLoyalty = {
        fetched: true,
        loyaltyEnabled,
        target,
        stampsEarned,
        stampsRedeemed,
        pendingOrders,
        pickupEnabled,
        deliveryFee,
      }
      snapshots.set(uid, next)
      writeCache(`user:loyalty:${uid}`, next)
      lastFetchedAt.set(uid, Date.now())
      emit()
    })
    .finally(() => {
      if (inFlight.get(uid) === req) inFlight.delete(uid)
    })

  inFlight.set(uid, req)
  return req
}

/** Warm the loyalty snapshot right when auth resolves so pages render immediately. */
export function prefetchLoyalty(uid?: string): void {
  if (!uid) return
  void fetchLoyaltyFor(uid, false)
}

if (typeof window !== 'undefined') {
  window.addEventListener('happytimes:logout', () => {
    snapshots.clear()
    lastFetchedAt.clear()
    inFlight.clear()
    const client = supabase
    if (client) {
      for (const entry of channels.values()) {
        if (entry.ch) void client.removeChannel(entry.ch)
      }
    }
    channels.clear()
    emit()
  })
}

export function useLoyalty(): LoyaltyState {
  const { user } = useAuth()
  const uid = supabase && user?.id ? user.id : ''

  const raw = useSyncExternalStore(
    subscribe,
    () => getRawSnapshot(uid),
    () => EMPTY_RAW,
  )

  const refresh = useCallback(() => {
    if (uid) void fetchLoyaltyFor(uid, true)
  }, [uid])

  useEffect(() => {
    if (!supabase || !uid) return
    const client = supabase
    void fetchLoyaltyFor(uid, false)

    let entry = channels.get(uid)
    if (!entry) {
      const ch = client
        .channel(`loyalty-${uid}-${crypto.randomUUID()}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'loyalty_cards', filter: `user_id=eq.${uid}` },
          () => void fetchLoyaltyFor(uid, true),
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'orders', filter: `user_id=eq.${uid}` },
          () => void fetchLoyaltyFor(uid, true),
        )
        .subscribe()
      entry = { refs: 0, ch }
      channels.set(uid, entry)
    }
    entry.refs += 1

    return () => {
      const cur = channels.get(uid)
      if (!cur) return
      cur.refs -= 1
      if (cur.refs <= 0) {
        if (cur.ch) void client.removeChannel(cur.ch)
        channels.delete(uid)
      }
    }
  }, [uid])

  const hasAuth = Boolean(uid)
  const loading = hasAuth && !raw.fetched
  const safeTarget = Math.max(1, raw.target)
  const availableStamps = Math.max(0, raw.stampsEarned - raw.stampsRedeemed)
  const unlockedBoxes = raw.loyaltyEnabled ? Math.floor(availableStamps / safeTarget) : 0
  const canClaim = unlockedBoxes > 0
  const currentCycleStamps = canClaim ? safeTarget : availableStamps % safeTarget
  const ordersRemaining = canClaim ? 0 : Math.max(1, safeTarget - currentCycleStamps)

  return {
    loading,
    loyaltyEnabled: raw.loyaltyEnabled,
    target: safeTarget,
    stampsEarned: raw.stampsEarned,
    stampsRedeemed: raw.stampsRedeemed,
    availableStamps,
    currentCycleStamps,
    ordersRemaining,
    unlockedBoxes,
    canClaim,
    pendingOrders: raw.pendingOrders,
    pickupEnabled: raw.pickupEnabled,
    deliveryFee: raw.deliveryFee,
    refresh,
  }
}
