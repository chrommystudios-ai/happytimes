import { useEffect, useState } from 'react'
import { supabase } from './supabase'

export interface BusinessDetails {
  name: string
  subtitle: string
  address: string
  phone: string
  whatsapp: string
  email: string
  fssai: string
  hours: string
}

export const siteConfig: BusinessDetails = {
  name: (import.meta.env.VITE_BAKERY_NAME as string | undefined) || 'Happy Times Bakes',
  subtitle: 'Cakes and Brownies',
  address:
    (import.meta.env.VITE_BAKERY_ADDRESS as string | undefined) ||
    '21, RAJARAJESHWARI LAYOUT, SRINIVASA NAGAR, Coimbatore South, Podanur, Coimbatore, Tamil Nadu - 641023',
  phone: (import.meta.env.VITE_BAKERY_PHONE as string | undefined) || '+91 8072482840',
  whatsapp: (import.meta.env.VITE_BAKERY_WHATSAPP as string | undefined) || '+91 8072482840',
  email: (import.meta.env.VITE_BAKERY_EMAIL as string | undefined) || '',
  fssai: (import.meta.env.VITE_BAKERY_FSSAI as string | undefined) || '',
  hours: (import.meta.env.VITE_BAKERY_HOURS as string | undefined) || 'Daily, 9:00 AM – 8:00 PM IST',
}

let cachedBusiness: BusinessDetails | null = null
const listeners = new Set<() => void>()

export function publishBusinessDetails(next: Partial<BusinessDetails>) {
  cachedBusiness = {
    name: next.name?.trim() || siteConfig.name,
    subtitle: siteConfig.subtitle,
    address: next.address?.trim() || siteConfig.address,
    phone: next.phone?.trim() || siteConfig.phone,
    whatsapp: next.whatsapp?.trim() || siteConfig.whatsapp,
    email: next.email?.trim() || siteConfig.email,
    fssai: next.fssai?.trim() || siteConfig.fssai,
    hours: next.hours?.trim() || siteConfig.hours,
  }
  for (const fn of listeners) fn()
}

export function useBusinessDetails(): BusinessDetails {
  const [details, setDetails] = useState<BusinessDetails>(() => cachedBusiness ?? siteConfig)

  useEffect(() => {
    const sync = () => setDetails(cachedBusiness ?? siteConfig)
    listeners.add(sync)

    if (!cachedBusiness && supabase) {
      let alive = true
      void supabase
        .from('settings')
        .select('*')
        .eq('id', 1)
        .maybeSingle()
        .then(({ data }) => {
          if (!alive || !data) return
          const row = data as Record<string, unknown>
          publishBusinessDetails({
            name: typeof row.business_name === 'string' ? row.business_name : undefined,
            address: typeof row.business_address === 'string' ? row.business_address : undefined,
            phone: typeof row.contact_phone === 'string' ? row.contact_phone : undefined,
            whatsapp: typeof row.whatsapp === 'string' ? row.whatsapp : undefined,
            email: typeof row.contact_email === 'string' ? row.contact_email : undefined,
            fssai: typeof row.fssai_number === 'string' ? row.fssai_number : undefined,
            hours: typeof row.support_hours === 'string' ? row.support_hours : undefined,
          })
        })
      return () => {
        alive = false
        listeners.delete(sync)
      }
    }

    return () => {
      listeners.delete(sync)
    }
  }, [])

  return details
}
