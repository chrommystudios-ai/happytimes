import { useCallback, useEffect, useState } from 'react'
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

export function useLoyalty(): LoyaltyState {
  const { user } = useAuth()
  const uid = user?.id
  const [fetchedUid, setFetchedUid] = useState('')
  const [loyaltyEnabled, setLoyaltyEnabled] = useState(true)
  const [target, setTarget] = useState(6)
  const [stampsEarned, setStampsEarned] = useState(0)
  const [stampsRedeemed, setStampsRedeemed] = useState(0)
  const [pendingOrders, setPendingOrders] = useState(0)
  const [pickupEnabled, setPickupEnabled] = useState(true)
  const [deliveryFee, setDeliveryFee] = useState(60)
  const [tick, setTick] = useState(0)

  const refresh = useCallback(() => {
    setTick((n) => n + 1)
  }, [])

  useEffect(() => {
    if (!supabase || !uid) return

    const client = supabase
    let alive = true

    void Promise.all([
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
    ]).then(([cardRes, pendingRes, settingsRes]) => {
      if (!alive) return
      if (!cardRes.error && cardRes.data) {
        setStampsEarned(Number(cardRes.data.stamps_earned ?? 0))
        setStampsRedeemed(Number(cardRes.data.stamps_redeemed ?? 0))
      } else if (!cardRes.error) {
        setStampsEarned(0)
        setStampsRedeemed(0)
      }

      if (!pendingRes.error) {
        setPendingOrders(Number(pendingRes.count ?? 0))
      }

      if (!settingsRes.error && settingsRes.data) {
        const s = settingsRes.data as Record<string, unknown>
        if (typeof s.loyalty_enabled === 'boolean') setLoyaltyEnabled(s.loyalty_enabled)
        if (s.loyalty_target !== undefined) setTarget(Math.max(1, Number(s.loyalty_target) || 6))
        if (typeof s.pickup_enabled === 'boolean') setPickupEnabled(s.pickup_enabled)
        if (s.delivery_fee !== undefined) setDeliveryFee(Number(s.delivery_fee) || 0)
      }
      setFetchedUid(uid)
    })

    const channel = client
      .channel(`loyalty-${uid}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'loyalty_cards', filter: `user_id=eq.${uid}` },
        () => refresh(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders', filter: `user_id=eq.${uid}` },
        () => refresh(),
      )
      .subscribe()

    return () => {
      alive = false
      void client.removeChannel(channel)
    }
  }, [uid, tick, refresh])

  const hasAuth = Boolean(supabase && uid)
  const loading = hasAuth && fetchedUid !== uid
  const activeStampsEarned = hasAuth ? stampsEarned : 0
  const activeStampsRedeemed = hasAuth ? stampsRedeemed : 0
  const activePendingOrders = hasAuth ? pendingOrders : 0
  const safeTarget = Math.max(1, target)
  const availableStamps = Math.max(0, activeStampsEarned - activeStampsRedeemed)
  const unlockedBoxes = loyaltyEnabled ? Math.floor(availableStamps / safeTarget) : 0
  const canClaim = unlockedBoxes > 0
  const currentCycleStamps = canClaim ? safeTarget : availableStamps % safeTarget
  const ordersRemaining = canClaim ? 0 : Math.max(1, safeTarget - currentCycleStamps)

  return {
    loading,
    loyaltyEnabled,
    target: safeTarget,
    stampsEarned: activeStampsEarned,
    stampsRedeemed: activeStampsRedeemed,
    availableStamps,
    currentCycleStamps,
    ordersRemaining,
    unlockedBoxes,
    canClaim,
    pendingOrders: activePendingOrders,
    pickupEnabled,
    deliveryFee,
    refresh,
  }
}
