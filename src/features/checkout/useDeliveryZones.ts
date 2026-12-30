import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'

export interface DeliveryZone {
  pincode: string
  area_name: string
  approx_km: number
  fee: number
  active: boolean
}

let cachedZones: DeliveryZone[] | null = null
let inFlightZones: Promise<DeliveryZone[]> | null = null
let lastZonesFetchedAt = 0

export function invalidateDeliveryZonesCache(): void {
  cachedZones = null
  lastZonesFetchedAt = 0
}

export async function fetchDeliveryZones(includeInactive = false): Promise<DeliveryZone[]> {
  if (!supabase) return []
  if (!includeInactive && inFlightZones) return inFlightZones

  const client = supabase
  const req = (async () => {
    let query = client
      .from('delivery_zones')
      .select('pincode,area_name,approx_km,fee,active')
      .order('approx_km', { ascending: true })
    if (!includeInactive) query = query.eq('active', true)

    const { data, error } = await query
    if (error || !Array.isArray(data)) return cachedZones ?? []

    const normalized = data.map((row) => ({
      pincode: String(row.pincode),
      area_name: String(row.area_name),
      approx_km: Number(row.approx_km ?? 0),
      fee: Number(row.fee ?? 0),
      active: Boolean(row.active),
    }))
    if (!includeInactive) {
      cachedZones = normalized
      lastZonesFetchedAt = Date.now()
    }
    return normalized
  })().finally(() => {
    if (inFlightZones === req) inFlightZones = null
  })

  if (!includeInactive) inFlightZones = req
  return req
}

export function resolveDeliveryZoneFee(
  zones: DeliveryZone[],
  pincode: string,
  fallbackFee: number,
): { fee: number; zone: DeliveryZone | null } {
  const pin = pincode.trim()
  if (/^641[0-9]{3}$/.test(pin)) {
    const match = zones.find((z) => z.active && z.pincode === pin)
    if (match) return { fee: match.fee, zone: match }
  }
  return { fee: fallbackFee, zone: null }
}

export function deliveryFeeBounds(zones: DeliveryZone[], fallbackFee: number): { min: number; max: number } {
  const fees = zones.filter((z) => z.active).map((z) => z.fee)
  if (fees.length === 0) return { min: fallbackFee, max: fallbackFee }
  fees.push(fallbackFee)
  return {
    min: Math.min(...fees),
    max: Math.max(...fees),
  }
}

export function useDeliveryZones(): { zones: DeliveryZone[]; loading: boolean } {
  const [zones, setZones] = useState<DeliveryZone[]>(() => cachedZones ?? [])
  const [loading, setLoading] = useState(() => Boolean(supabase) && !cachedZones)

  useEffect(() => {
    if (!supabase) return
    if (cachedZones && Date.now() - lastZonesFetchedAt < 15000) return
    let alive = true
    void fetchDeliveryZones(false).then((rows) => {
      if (!alive) return
      setZones(rows)
      setLoading(false)
    })
    return () => {
      alive = false
    }
  }, [])

  return { zones, loading }
}
