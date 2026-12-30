import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { motion } from 'framer-motion'
import { Award, Building2, CalendarOff, Check, Clock, MapPin, Plus, Sliders, Store, Trash2, Truck, X } from 'lucide-react'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import DatePicker from '../../components/ui/DatePicker'
import { ListPageSkeleton } from '../../components/ui/Skeleton'
import { formatDisplayDate, istDate } from '../../features/checkout/dates'
import {
  fetchDeliveryZones,
  invalidateDeliveryZonesCache,
  type DeliveryZone,
} from '../../features/checkout/useDeliveryZones'
import { readCache, writeCache } from '../../lib/cache'
import { publishBusinessDetails, siteConfig } from '../../lib/siteConfig'
import { supabase } from '../../lib/supabase'

interface BlockedRow {
  blocked_on: string
  reason: string | null
}

const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1]

type SettingsCache = {
  capacity: string
  deliveryFee: string
  eggless: string
  pickupEnabled: boolean
  pickupInstructions: string
  loyaltyEnabled: boolean
  pincodes: string
  stdHours: string
  customHours: string
  businessName: string
  businessAddress: string
  contactEmail: string
  contactPhone: string
  whatsapp: string
  fssaiNumber: string
  supportHours: string
  blocked: BlockedRow[]
}

export default function AdminSettings() {
  const cached = readCache<SettingsCache>('admin:settings')
  const [tab, setTab] = useState<'store' | 'dates'>('store')
  const [capacity, setCapacity] = useState(() => cached?.capacity ?? '20')
  const [deliveryFee, setDeliveryFee] = useState(() => cached?.deliveryFee ?? '60')
  const [eggless, setEggless] = useState(() => cached?.eggless ?? '0')
  const [pickupEnabled, setPickupEnabled] = useState(() => cached?.pickupEnabled ?? true)
  const [pickupInstructions, setPickupInstructions] = useState(() => cached?.pickupInstructions ?? '')
  const [loyaltyEnabled, setLoyaltyEnabled] = useState(() => cached?.loyaltyEnabled ?? true)
  const [pincodes, setPincodes] = useState(() => cached?.pincodes ?? '')
  const [stdHours, setStdHours] = useState(() => cached?.stdHours ?? '48')
  const [customHours, setCustomHours] = useState(() => cached?.customHours ?? '72')

  const [businessName, setBusinessName] = useState(() => cached?.businessName ?? siteConfig.name)
  const [businessAddress, setBusinessAddress] = useState(() => cached?.businessAddress ?? siteConfig.address)
  const [contactEmail, setContactEmail] = useState(() => cached?.contactEmail ?? siteConfig.email)
  const [contactPhone, setContactPhone] = useState(() => cached?.contactPhone ?? siteConfig.phone)
  const [whatsapp, setWhatsapp] = useState(() => cached?.whatsapp ?? siteConfig.whatsapp)
  const [fssaiNumber, setFssaiNumber] = useState(() => cached?.fssaiNumber ?? siteConfig.fssai)
  const [supportHours, setSupportHours] = useState(() => cached?.supportHours ?? siteConfig.hours)

  const [blocked, setBlocked] = useState<BlockedRow[]>(() => cached?.blocked ?? [])
  const [blockDate, setBlockDate] = useState('')
  const [blockReason, setBlockReason] = useState('')

  const [zones, setZones] = useState<DeliveryZone[]>([])
  const [zPin, setZPin] = useState('')
  const [zArea, setZArea] = useState('')
  const [zKm, setZKm] = useState('')
  const [zFee, setZFee] = useState('')
  const [savingZone, setSavingZone] = useState(false)

  const [loading, setLoading] = useState(!cached)
  const [saving, setSaving] = useState(false)
  const [blocking, setBlocking] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let alive = true

    void (async () => {
      const [{ data: s }, { data: b }, zoneRows] = await Promise.all([
        client.from('settings').select('*').eq('id', 1).maybeSingle(),
        client.from('blocked_dates').select('blocked_on,reason').order('blocked_on'),
        fetchDeliveryZones(true),
      ])
      if (!alive) return
      setZones(zoneRows)
      const nextBlocked = (b ?? []) as BlockedRow[]
      if (s) {
        const sRow = s as Record<string, unknown>
        const nextCap = String(s.daily_capacity)
        const nextFee = String(s.delivery_fee)
        const nextEgg = String(s.eggless_surcharge)
        const nextPickupEnabled = sRow.pickup_enabled !== false
        const nextPickupInstructions = typeof sRow.pickup_instructions === 'string' ? sRow.pickup_instructions : ''
        const nextLoyaltyEnabled = sRow.loyalty_enabled !== false
        const nextPins = (s.serviceable_pincodes ?? []).join(', ')
        const nextStd = String(s.standard_lead_hours)
        const nextCst = String(s.custom_lead_hours)
        const nextBName = typeof sRow.business_name === 'string' && sRow.business_name ? sRow.business_name : siteConfig.name
        const nextBAddr = typeof sRow.business_address === 'string' ? sRow.business_address : siteConfig.address
        const nextBEmail = typeof sRow.contact_email === 'string' ? sRow.contact_email : siteConfig.email
        const nextBPhone = typeof sRow.contact_phone === 'string' ? sRow.contact_phone : siteConfig.phone
        const nextBWa = typeof sRow.whatsapp === 'string' ? sRow.whatsapp : siteConfig.whatsapp
        const nextBFssai = typeof sRow.fssai_number === 'string' ? sRow.fssai_number : siteConfig.fssai
        const nextBHours = typeof sRow.support_hours === 'string' && sRow.support_hours ? sRow.support_hours : siteConfig.hours
        setCapacity(nextCap)
        setDeliveryFee(nextFee)
        setEggless(nextEgg)
        setPickupEnabled(nextPickupEnabled)
        setPickupInstructions(nextPickupInstructions)
        setLoyaltyEnabled(nextLoyaltyEnabled)
        setPincodes(nextPins)
        setStdHours(nextStd)
        setCustomHours(nextCst)
        setBusinessName(nextBName)
        setBusinessAddress(nextBAddr)
        setContactEmail(nextBEmail)
        setContactPhone(nextBPhone)
        setWhatsapp(nextBWa)
        setFssaiNumber(nextBFssai)
        setSupportHours(nextBHours)
        writeCache('admin:settings', {
          capacity: nextCap,
          deliveryFee: nextFee,
          eggless: nextEgg,
          pickupEnabled: nextPickupEnabled,
          pickupInstructions: nextPickupInstructions,
          loyaltyEnabled: nextLoyaltyEnabled,
          pincodes: nextPins,
          stdHours: nextStd,
          customHours: nextCst,
          businessName: nextBName,
          businessAddress: nextBAddr,
          contactEmail: nextBEmail,
          contactPhone: nextBPhone,
          whatsapp: nextBWa,
          fssaiNumber: nextBFssai,
          supportHours: nextBHours,
          blocked: nextBlocked,
        })
      }
      setBlocked(nextBlocked)
      setLoading(false)
    })()

    return () => {
      alive = false
    }
  }, [])

  const parsedPincodes = useMemo(
    () =>
      pincodes
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    [pincodes],
  )

  async function saveSettings(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    const cap = Number(capacity)
    const fee = Number(deliveryFee)
    const egg = Number(eggless)
    const std = Number(stdHours)
    const cst = Number(customHours)
    if ([cap, fee, egg, std, cst].some((n) => Number.isNaN(n) || n < 0)) {
      setMsg('All numbers must be 0 or higher.')
      return
    }
    if (parsedPincodes.some((p) => !/^641[0-9]{3}$/.test(p))) {
      setMsg('Every pincode must be a 6-digit Coimbatore pincode (e.g., 641001, 641023).')
      return
    }

    setSaving(true)
    setMsg('')
    const corePayload = {
      daily_capacity: cap,
      delivery_fee: fee,
      eggless_surcharge: egg,
      serviceable_pincodes: parsedPincodes,
      standard_lead_hours: std,
      custom_lead_hours: cst,
    }
    const { error } = await supabase
      .from('settings')
      .update({
        ...corePayload,
        pickup_enabled: pickupEnabled,
        pickup_instructions: pickupInstructions.trim(),
        loyalty_enabled: loyaltyEnabled,
        business_name: businessName.trim() || 'Happy Times Bakes',
        business_address: businessAddress.trim(),
        contact_email: contactEmail.trim(),
        contact_phone: contactPhone.trim(),
        whatsapp: whatsapp.trim(),
        fssai_number: fssaiNumber.trim(),
        support_hours: supportHours.trim() || 'Daily, 9:00 AM – 8:00 PM IST',
      })
      .eq('id', 1)

    if (error && /column .* does not exist/i.test(error.message)) {
      const fallback = await supabase.from('settings').update(corePayload).eq('id', 1)
      setSaving(false)
      setMsg(
        fallback.error?.message ??
          'Store pricing saved. Run migration 000015 on Supabase to persist public business details.',
      )
      return
    }

    setSaving(false)
    if (!error) {
      publishBusinessDetails({
        name: businessName.trim() || 'Happy Times Bakes',
        address: businessAddress.trim(),
        email: contactEmail.trim(),
        phone: contactPhone.trim(),
        whatsapp: whatsapp.trim(),
        fssai: fssaiNumber.trim(),
        hours: supportHours.trim() || 'Daily, 9:00 AM – 8:00 PM IST',
      })
    }
    setMsg(error?.message ?? 'Store & business settings saved.')
  }

  async function addBlockedDate(e: FormEvent) {
    e.preventDefault()
    if (!supabase || blocking) return
    if (!blockDate) {
      setMsg('Pick a date to block.')
      return
    }
    setMsg('')
    setBlocking(true)
    const reason = blockReason.trim() || null
    const { error } = await supabase
      .from('blocked_dates')
      .upsert({ blocked_on: blockDate, reason }, { onConflict: 'blocked_on' })
    setBlocking(false)
    if (error) {
      setMsg(error.message)
      return
    }
    setBlocked((prev) =>
      [...prev.filter((d) => d.blocked_on !== blockDate), { blocked_on: blockDate, reason }].sort((a, b) =>
        a.blocked_on.localeCompare(b.blocked_on),
      ),
    )
    setBlockDate('')
    setBlockReason('')
    setMsg(`Blocked ${formatDisplayDate(blockDate)}.`)
  }

  async function unblockDate(date: string) {
    if (!supabase) return
    setMsg('')
    const { error } = await supabase.from('blocked_dates').delete().eq('blocked_on', date)
    if (error) {
      setMsg(error.message)
      return
    }
    setBlocked((prev) => prev.filter((d) => d.blocked_on !== date))
    setMsg(`Unblocked ${formatDisplayDate(date)}.`)
  }

  async function saveZone(e: FormEvent) {
    e.preventDefault()
    if (!supabase || savingZone) return
    const pin = zPin.trim()
    const area = zArea.trim()
    const km = Number(zKm || 0)
    const fee = Number(zFee)
    if (!/^641[0-9]{3}$/.test(pin)) {
      setMsg('Zone pincode must be a 6-digit Coimbatore pincode (641xxx).')
      return
    }
    if (area.length < 2) {
      setMsg('Enter an area name (at least 2 characters).')
      return
    }
    if (Number.isNaN(km) || km < 0 || km > 100 || Number.isNaN(fee) || fee < 0) {
      setMsg('Enter valid approx km (0-100) and fee (₹0 or more).')
      return
    }
    setSavingZone(true)
    setMsg('')
    const { error } = await supabase.from('delivery_zones').upsert(
      { pincode: pin, area_name: area, approx_km: km, fee, active: true },
      { onConflict: 'pincode' },
    )
    setSavingZone(false)
    if (error) {
      setMsg(error.message)
      return
    }
    invalidateDeliveryZonesCache()
    setZones((prev) =>
      [...prev.filter((z) => z.pincode !== pin), { pincode: pin, area_name: area, approx_km: km, fee, active: true }].sort(
        (a, b) => a.approx_km - b.approx_km,
      ),
    )
    setZPin('')
    setZArea('')
    setZKm('')
    setZFee('')
    setMsg(`Saved zone ${pin} (${area}) at ₹${fee}.`)
  }

  async function deleteZone(pincode: string) {
    if (!supabase) return
    setMsg('')
    const { error } = await supabase.from('delivery_zones').delete().eq('pincode', pincode)
    if (error) {
      setMsg(error.message)
      return
    }
    invalidateDeliveryZonesCache()
    setZones((prev) => prev.filter((z) => z.pincode !== pincode))
    setMsg(`Removed ${pincode}; it will use the default Coimbatore delivery fee (₹${deliveryFee}).`)
  }

  const input = 'min-h-[42px] w-full rounded-xl border border-ink/20 bg-white px-3 text-sm focus:border-berry focus:outline-none'

  if (loading) return <ListPageSkeleton tiles={0} rows={4} />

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

      {/* Segmented Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative inline-grid grid-cols-2 rounded-full bg-berry/10 p-1" role="tablist" aria-label="Settings sections">
          <span className="pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-4px)]" aria-hidden="true">
            <motion.span
              className="block h-full rounded-full bg-berry shadow-soft"
              initial={false}
              animate={{ x: tab === 'store' ? '0%' : '100%' }}
              transition={{ duration: 0.4, ease: EXPO }}
            />
          </span>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'store'}
            onClick={() => setTab('store')}
            className={`relative z-[1] h-9 rounded-full px-4 text-xs font-bold transition-colors sm:text-sm ${
              tab === 'store' ? 'text-white' : 'text-berry/80 hover:text-berry'
            }`}
          >
            Store settings
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'dates'}
            onClick={() => setTab('dates')}
            className={`relative z-[1] h-9 rounded-full px-4 text-xs font-bold transition-colors sm:text-sm ${
              tab === 'dates' ? 'text-white' : 'text-berry/80 hover:text-berry'
            }`}
          >
            Blocked dates ({blocked.length})
          </button>
        </div>
      </div>

      {tab === 'store' && (
        <div className="grid gap-4">
        <form onSubmit={(e) => void saveSettings(e)} className="grid gap-4">
          <Card className="grid gap-4">
            <div className="flex items-center gap-2 border-b border-ink/10 pb-3">
              <Sliders size={16} className="text-berry" aria-hidden="true" />
              <h2 className="text-lg font-black text-coral">Capacity &amp; pricing</h2>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="grid gap-1 text-xs font-bold text-ink/80">
                Daily capacity (orders/day)
                <input type="number" min={0} className={input} value={capacity} onChange={(e) => setCapacity(e.target.value)} />
              </label>
              <label className="grid gap-1 text-xs font-bold text-ink/80">
                Default delivery fee (₹, unlisted 641xxx)
                <input type="number" min={0} className={input} value={deliveryFee} onChange={(e) => setDeliveryFee(e.target.value)} />
              </label>
              <label className="grid gap-1 text-xs font-bold text-ink/80">
                Eggless surcharge (₹)
                <input type="number" min={0} className={input} value={eggless} onChange={(e) => setEggless(e.target.value)} />
              </label>
            </div>
          </Card>

          <Card className="grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 pb-3">
              <div className="flex items-center gap-2">
                <Store size={16} className="text-berry" aria-hidden="true" />
                <h2 className="text-lg font-black text-coral">Self-Pickup settings</h2>
              </div>
              <span
                className={`rounded-full px-3 py-0.5 text-[11px] font-bold ${
                  pickupEnabled ? 'bg-[#DFF2E6] text-[#1D6B4A]' : 'bg-ink/10 text-ink/60'
                }`}
              >
                {pickupEnabled ? 'Enabled (₹0 fee)' : 'Disabled'}
              </span>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-bold text-ink">
              <input
                type="checkbox"
                checked={pickupEnabled}
                onChange={(e) => setPickupEnabled(e.target.checked)}
                className="h-4 w-4 accent-berry"
              />
              <span>Allow customers to choose Self-Pickup from our Podanur kitchen (₹0 fee)</span>
            </label>

            <label className="grid gap-1.5 text-xs font-bold text-ink/80">
              Pickup instructions (shown on Cart, Checkout &amp; Track Order)
              <input
                className={input}
                value={pickupInstructions}
                onChange={(e) => setPickupInstructions(e.target.value)}
                placeholder="Call 8072482840 when you reach Srinivasa Nagar corner"
              />
            </label>
          </Card>

          <Card className="grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 pb-3">
              <div className="flex items-center gap-2">
                <Award size={16} className="text-berry" aria-hidden="true" />
                <h2 className="text-lg font-black text-coral">Loyalty Stamp Card</h2>
              </div>
              <span
                className={`rounded-full px-3 py-0.5 text-[11px] font-bold ${
                  loyaltyEnabled ? 'bg-[#DFF2E6] text-[#1D6B4A]' : 'bg-ink/10 text-ink/60'
                }`}
              >
                {loyaltyEnabled ? 'Active (6 orders)' : 'Paused'}
              </span>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-bold text-ink">
              <input
                type="checkbox"
                checked={loyaltyEnabled}
                onChange={(e) => setLoyaltyEnabled(e.target.checked)}
                className="h-4 w-4 accent-berry"
              />
              <span>
                Award 1 stamp per confirmed paid order toward a Free Box of 6 Cupcakes at 6 stamps
              </span>
            </label>
          </Card>

          <Card className="grid gap-4">
            <div className="flex items-center gap-2 border-b border-ink/10 pb-3">
              <Clock size={16} className="text-berry" aria-hidden="true" />
              <h2 className="text-lg font-black text-coral">Lead times</h2>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs font-bold text-ink/80">
                Standard notice (hours)
                <input type="number" min={0} className={input} value={stdHours} onChange={(e) => setStdHours(e.target.value)} />
              </label>
              <label className="grid gap-1 text-xs font-bold text-ink/80">
                Custom / tiered notice (hours)
                <input type="number" min={0} className={input} value={customHours} onChange={(e) => setCustomHours(e.target.value)} />
              </label>
            </div>
          </Card>

          <Card className="grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 pb-3">
              <div className="flex items-center gap-2">
                <MapPin size={16} className="text-berry" aria-hidden="true" />
                <h2 className="text-lg font-black text-coral">Serviceable pincodes</h2>
              </div>
              <span className="rounded-full bg-pink/70 px-3 py-0.5 text-[11px] font-bold text-berry">
                {parsedPincodes.length === 0 ? 'All Coimbatore (641xxx)' : `${parsedPincodes.length} active`}
              </span>
            </div>

            <label className="grid gap-1.5 text-xs font-bold text-ink/80">
              Coimbatore 6-digit pincodes (leave blank to deliver across all 641xxx Coimbatore pincodes)
              <textarea
                rows={2}
                className="w-full rounded-xl border border-ink/20 bg-white p-3 text-sm focus:border-berry focus:outline-none"
                placeholder="641001, 641002, 641023"
                value={pincodes}
                onChange={(e) => setPincodes(e.target.value)}
              />
            </label>
          </Card>

          <Card className="grid gap-4">
            <div className="flex items-center gap-2 border-b border-ink/10 pb-3">
              <Building2 size={16} className="text-berry" aria-hidden="true" />
              <h2 className="text-lg font-black text-coral">Business &amp; contact details</h2>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs font-bold text-ink/80">
                Bakery / Trading name
                <input className={input} value={businessName} onChange={(e) => setBusinessName(e.target.value)} />
              </label>
              <label className="grid gap-1 text-xs font-bold text-ink/80">
                Support hours
                <input className={input} value={supportHours} onChange={(e) => setSupportHours(e.target.value)} />
              </label>
              <label className="grid gap-1 text-xs font-bold text-ink/80">
                Public support email
                <input type="email" className={input} value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="orders@yourbakery.com" />
              </label>
              <label className="grid gap-1 text-xs font-bold text-ink/80">
                Phone number
                <input type="tel" className={input} value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder="+91 98765 43210" />
              </label>
              <label className="grid gap-1 text-xs font-bold text-ink/80">
                WhatsApp number
                <input type="tel" className={input} value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="+91 98765 43210" />
              </label>
              <label className="grid gap-1 text-xs font-bold text-ink/80">
                FSSAI license number
                <input className={input} value={fssaiNumber} onChange={(e) => setFssaiNumber(e.target.value)} placeholder="Optional" />
              </label>
            </div>

            <label className="grid gap-1 text-xs font-bold text-ink/80">
              Kitchen / Service address
              <input className={input} value={businessAddress} onChange={(e) => setBusinessAddress(e.target.value)} placeholder="City / Area" />
            </label>

            <div>
              <Button type="submit" disabled={saving}>
                <Check size={15} className="mr-1.5" aria-hidden="true" />
                {saving ? 'Saving…' : 'Save settings'}
              </Button>
            </div>
          </Card>
        </form>

          <Card className="grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 pb-3">
              <div className="flex items-center gap-2">
                <Truck size={16} className="text-berry" aria-hidden="true" />
                <h2 className="text-lg font-black text-coral">Coimbatore distance zones ({zones.length})</h2>
              </div>
              <span className="rounded-full bg-pink/70 px-3 py-0.5 text-[11px] font-bold text-berry">
                Distance from Podanur (641023)
              </span>
            </div>

            <form onSubmit={(e) => void saveZone(e)} className="grid gap-2.5 sm:grid-cols-[120px_1fr_95px_95px_auto] sm:items-end">
              <label className="grid gap-1 text-xs font-bold text-ink/80">
                Pincode *
                <input
                  className={input}
                  maxLength={6}
                  inputMode="numeric"
                  placeholder="641023"
                  value={zPin}
                  onChange={(e) => setZPin(e.target.value)}
                />
              </label>
              <label className="grid gap-1 text-xs font-bold text-ink/80">
                Area name *
                <input
                  className={input}
                  placeholder="Podanur / RS Puram"
                  value={zArea}
                  onChange={(e) => setZArea(e.target.value)}
                />
              </label>
              <label className="grid gap-1 text-xs font-bold text-ink/80">
                Approx km
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={100}
                  className={input}
                  placeholder="5"
                  value={zKm}
                  onChange={(e) => setZKm(e.target.value)}
                />
              </label>
              <label className="grid gap-1 text-xs font-bold text-ink/80">
                Fee (₹) *
                <input
                  type="number"
                  min={0}
                  className={input}
                  placeholder="50"
                  value={zFee}
                  onChange={(e) => setZFee(e.target.value)}
                />
              </label>
              <Button type="submit" disabled={savingZone}>
                <Plus size={15} className="mr-1" aria-hidden="true" />
                {savingZone ? 'Saving…' : 'Save zone'}
              </Button>
            </form>

            {zones.length > 0 && (
              <ul className="max-h-72 divide-y divide-ink/10 overflow-y-auto rounded-2xl border border-ink/10 bg-cream/60 px-3">
                {zones.map((z) => (
                  <li key={z.pincode} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs sm:text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-pink/70 px-2 py-0.5 font-mono text-xs font-black text-berry">
                        {z.pincode}
                      </span>
                      <span className="font-bold text-ink">{z.area_name}</span>
                      <span className="text-xs text-ink/65">~{z.approx_km} km</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-black text-berry">₹{z.fee}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setZPin(z.pincode)
                          setZArea(z.area_name)
                          setZKm(String(z.approx_km))
                          setZFee(String(z.fee))
                        }}
                        className="rounded-lg border border-berry/20 bg-white px-2.5 py-1 text-[11px] font-bold text-berry transition hover:bg-pink"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteZone(z.pincode)}
                        aria-label={`Delete zone ${z.pincode}`}
                        className="grid h-7 w-7 place-items-center rounded-lg border border-berry/20 bg-white text-berry/75 transition hover:bg-pink hover:text-berry"
                      >
                        <Trash2 size={12} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {tab === 'dates' && (
        <div className="grid gap-4">
          <Card>
            <div className="flex items-center gap-2 border-b border-ink/10 pb-3">
              <CalendarOff size={16} className="text-berry" aria-hidden="true" />
              <h2 className="text-lg font-black text-coral">Block a delivery date</h2>
            </div>

            <form onSubmit={(e) => void addBlockedDate(e)} className="mt-4 grid gap-3 sm:grid-cols-[200px_1fr_auto] sm:items-end">
              <div className="grid gap-1 text-xs font-bold text-ink/80">
                <span>Date *</span>
                <DatePicker
                  ariaLabel="Date to block"
                  value={blockDate}
                  onChange={setBlockDate}
                  minDate={istDate()}
                  placeholder="Pick date…"
                />
              </div>
              <label className="grid gap-1 text-xs font-bold text-ink/80">
                Reason (optional)
                <input className={input} value={blockReason} onChange={(e) => setBlockReason(e.target.value)} placeholder="Holiday / sold out" />
              </label>
              <Button type="submit" disabled={blocking}>
                <Plus size={15} className="mr-1" aria-hidden="true" />
                {blocking ? 'Blocking…' : 'Block date'}
              </Button>
            </form>
          </Card>

          <Card>
            <h2 className="border-b border-ink/10 pb-3 text-lg font-black text-coral">
              Blocked dates ({blocked.length})
            </h2>

            {blocked.length === 0 ? (
              <p className="py-6 text-center text-sm text-ink/65">No dates are currently blocked.</p>
            ) : (
              <ul className="divide-y divide-ink/10">
                {blocked.map((b) => (
                  <li key={b.blocked_on} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-ink">{formatDisplayDate(b.blocked_on)}</span>
                      {b.reason && (
                        <span className="rounded-full bg-pink/70 px-2.5 py-0.5 text-xs font-bold text-berry">
                          {b.reason}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void unblockDate(b.blocked_on)}
                      aria-label={`Unblock ${b.blocked_on}`}
                      className="inline-flex h-8 items-center gap-1 rounded-full border border-berry/20 bg-white px-3 text-xs font-bold text-berry transition hover:bg-pink"
                    >
                      <Trash2 size={12} aria-hidden="true" />
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </div>
  )
}
