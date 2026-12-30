import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { Check, Gift, MapPin, Minus, Plus, Store, Trash2, Truck } from 'lucide-react'
import CouponBox from '../components/CouponBox'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import DatePicker from '../components/ui/DatePicker'
import Select from '../components/ui/Select'
import SectionTitle from '../components/ui/SectionTitle'
import { ListPageSkeleton, Skeleton } from '../components/ui/Skeleton'
import StripedSection from '../components/ui/StripedSection'
import { useAuth, type AppUser } from '../features/auth/AuthContext'
import { useCart, type CartItem, type LoyaltyReward } from '../features/cart/CartContext'
import { getPendingPhoto, removePendingPhoto, setPendingPhoto } from '../features/cart/photoStore'
import DeliveryCalendar from '../features/checkout/DeliveryCalendar'
import { clearCheckoutDraft, loadCheckoutDraft, saveCheckoutDraft, type CheckoutStep } from '../features/checkout/draftStore'
import { deliveryFeeBounds, resolveDeliveryZoneFee, useDeliveryZones } from '../features/checkout/useDeliveryZones'
import { formatDisplayDate, formatSlot, maxDeliveryDate, minDeliveryDate } from '../features/checkout/dates'
import {
  checkoutSchema,
  COIMBATORE_PIN_RE,
  DELIVERY_STEP_FIELDS,
  normalizeIndianPhone,
  SCHEDULE_STEP_FIELDS,
  type CheckoutFormValues,
} from '../features/checkout/schema'
import { useLoyalty } from '../features/loyalty/useLoyalty'
import { useMenu } from '../features/menu/useMenu'
import { basePrice, inr, weightLabel, type Weight } from '../features/menu/pricing'
import type { FulfillmentType } from '../features/order/orderTypes'
import { useBusinessDetails } from '../lib/siteConfig'
import { supabase } from '../lib/supabase'

interface StoreSettings {
  delivery_fee: number
  eggless_surcharge: number
  serviceable_pincodes: string[]
  time_slots: string[]
  standard_lead_hours: number
  custom_lead_hours: number
  pickup_enabled: boolean
  pickup_instructions: string
}

interface SavedAddress {
  id: string
  label: string
  recipient_name: string
  phone: string
  address: string
  landmark: string | null
  pincode: string
  is_default: boolean
}

const DEFAULT_SETTINGS: StoreSettings = {
  delivery_fee: 60,
  eggless_surcharge: 0,
  serviceable_pincodes: [],
  time_slots: ['10-12', '12-2', '2-4', '4-6', '6-8'],
  standard_lead_hours: 48,
  custom_lead_hours: 72,
  pickup_enabled: true,
  pickup_instructions: '',
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/heic']
const OCCASIONS = ['Birthday', 'Anniversary', 'Baby Shower', 'Congratulations', 'Wedding', 'Housewarming', 'Other']
const STEPS: { id: CheckoutStep; label: string }[] = [
  { id: 1, label: 'Delivery' },
  { id: 2, label: 'Schedule' },
  { id: 3, label: 'Review' },
]

export default function Checkout() {
  const { user, loading: authLoading } = useAuth()
  const { items, loyaltyReward } = useCart()
  const { products } = useMenu()
  const loyalty = useLoyalty()
  const [searchParams] = useSearchParams()
  const [orderPlaced, setOrderPlaced] = useState(false)

  const isStandaloneReward = searchParams.get('reward') === 'only'
  const rewardProductIdParam = searchParams.get('product') ?? ''
  const rewardEggParam: 'egg' | 'eggless' = searchParams.get('egg') === 'eggless' ? 'eggless' : 'egg'

  const resolvedStandaloneReward = useMemo<LoyaltyReward | null>(() => {
    if (!isStandaloneReward) return null
    const cupcakes = products.filter((p) => p.kind === 'cupcake')
    const match = cupcakes.find((c) => c.id === rewardProductIdParam) ?? cupcakes[0]
    if (!match) return null
    return { productId: match.id, productName: match.name, egg: rewardEggParam }
  }, [isStandaloneReward, products, rewardProductIdParam, rewardEggParam])

  const candidateReward = isStandaloneReward ? resolvedStandaloneReward : loyaltyReward
  const awaitingLoyalty = Boolean(candidateReward || isStandaloneReward) && loyalty.loading

  if (authLoading || awaitingLoyalty) {
    return (
      <StripedSection className="min-h-[60vh] px-4 py-10">
        <div className="mx-auto max-w-3xl">
          <SectionTitle as="h1">Checkout</SectionTitle>
          <div className="mt-6">
            <ListPageSkeleton tiles={0} rows={3} />
          </div>
        </div>
      </StripedSection>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  const canClaimReward = Boolean(candidateReward && loyalty.loyaltyEnabled && loyalty.canClaim)
  const checkoutItems = isStandaloneReward ? [] : items

  if (!orderPlaced && checkoutItems.length === 0 && !canClaimReward) {
    return <Navigate to="/cart" replace />
  }

  return (
    <CheckoutFlow
      key={`${user.id}-${isStandaloneReward ? 'reward-only' : 'cart'}`}
      user={user}
      orderPlaced={orderPlaced}
      onOrderPlaced={() => setOrderPlaced(true)}
      standaloneReward={isStandaloneReward && canClaimReward ? resolvedStandaloneReward : null}
      isStandaloneReward={isStandaloneReward}
    />
  )
}

function CheckoutFlow({
  user,
  orderPlaced,
  onOrderPlaced,
  standaloneReward,
  isStandaloneReward,
}: {
  user: AppUser
  orderPlaced: boolean
  onOrderPlaced: () => void
  standaloneReward: LoyaltyReward | null
  isStandaloneReward: boolean
}) {
  const {
    items,
    coupon,
    discount,
    fulfillment,
    setFulfillment,
    loyaltyReward,
    setLoyaltyReward,
    photoVersion,
    setQuantity,
    remove,
    clear,
  } = useCart()
  const { profile } = useAuth()
  const loyalty = useLoyalty()
  const { zones } = useDeliveryZones()
  const business = useBusinessDetails()
  const { products, options } = useMenu()
  const nav = useNavigate()

  const activeReward = isStandaloneReward
    ? standaloneReward
    : loyalty.loyaltyEnabled && (loyalty.loading || loyalty.canClaim)
      ? loyaltyReward
      : null
  const checkoutItems = useMemo(() => (isStandaloneReward ? [] : items), [isStandaloneReward, items])

  const initialDraft = useMemo(() => loadCheckoutDraft(user.id), [user.id])
  const [step, setStep] = useState<CheckoutStep>(() => initialDraft?.step ?? 1)
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS)
  const [settingsLoading, setSettingsLoading] = useState(Boolean(supabase))
  const [loadError, setLoadError] = useState('')
  const [unavailable, setUnavailable] = useState<Set<string>>(() => new Set())
  const [addresses, setAddresses] = useState<SavedAddress[]>([])
  const [addressesLoading, setAddressesLoading] = useState(Boolean(supabase))
  const [photoTick, setPhotoTick] = useState(0)
  const [photoErrors, setPhotoErrors] = useState<Record<string, string>>({})
  const [submitError, setSubmitError] = useState('')
  const [placing, setPlacing] = useState(false)
  const [offline, setOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false)

  // Track online/offline state for checkout submissions
  useEffect(() => {
    const onOffline = () => setOffline(true)
    const onOnline = () => setOffline(false)
    window.addEventListener('offline', onOffline)
    window.addEventListener('online', onOnline)
    return () => {
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('online', onOnline)
    }
  }, [])

  // One idempotency key per cart fingerprint across retries / double-taps
  const idempotencyKeyRef = useRef<string>(crypto.randomUUID())
  const submittingRef = useRef(false)
  const cartFingerprint = useMemo(
    () =>
      [
        checkoutItems.map((i) => `${i.id}:${i.quantity}:${i.weightKg}:${(i.optionIds ?? []).join(',')}`).join('|'),
        activeReward ? `reward:${activeReward.productId}:${activeReward.egg}:${isStandaloneReward ? 'only' : 'with'}` : '',
      ].join('::'),
    [checkoutItems, activeReward, isStandaloneReward],
  )
  useEffect(() => {
    idempotencyKeyRef.current = crypto.randomUUID()
  }, [cartFingerprint])

  // Longest lead time across every item in the cart applies to the whole order
  const custom72hItems = useMemo(() => {
    return checkoutItems.filter((item) => {
      if (item.needs72h || item.photoName || item.photoPath || getPendingPhoto(item.id)) return true
      return (item.optionIds ?? []).some((id) => {
        const found = options.find((o) => o.id === id || `${o.type}:${o.name}` === id)
        return Boolean(found?.needs72h)
      })
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkoutItems, options, photoTick, photoVersion])

  const hasCustom72h = custom72hItems.length > 0
  const leadHours = hasCustom72h ? settings.custom_lead_hours : settings.standard_lead_hours
  const minDate = useMemo(() => minDeliveryDate(leadHours), [leadHours])
  const maxDate = useMemo(() => maxDeliveryDate(), [])

  const {
    register,
    control,
    trigger,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutFormValues>({
    // @ts-expect-error zod v4 optional().default() input vs output inference with RHF
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      fulfillment_type: fulfillment,
      selected_address_id: initialDraft?.values.selected_address_id ?? 'new',
      customer_name: initialDraft?.values.customer_name ?? profile?.full_name ?? user.fullName ?? '',
      phone: initialDraft?.values.phone ?? profile?.phone ?? '',
      address: initialDraft?.values.address ?? '',
      landmark: initialDraft?.values.landmark ?? '',
      pincode: initialDraft?.values.pincode ?? '',
      save_address: initialDraft?.values.save_address ?? false,
      delivery_date: initialDraft?.values.delivery_date ?? '',
      time_slot: initialDraft?.values.time_slot ?? '10-12',
      occasion: initialDraft?.values.occasion ?? '',
      occasion_date: initialDraft?.values.occasion_date ?? '',
      person_name: initialDraft?.values.person_name ?? '',
      notes: initialDraft?.values.notes ?? '',
      accept_terms: initialDraft?.values.accept_terms ?? false,
    },
  })

  const watchedValues = useWatch({ control })
  const isPickup = settings.pickup_enabled && watchedValues.fulfillment_type === 'pickup'
  const selectedAddressId = watchedValues.selected_address_id ?? 'new'
  const selectedDate = watchedValues.delivery_date ?? ''
  const selectedPincode = (watchedValues.pincode ?? '').trim()

  // Persist every edit + active step to localStorage draft (cleared on order or logout)
  useEffect(() => {
    if (orderPlaced) return
    saveCheckoutDraft(user.id, step, watchedValues)
  }, [user.id, step, watchedValues, orderPlaced])

  const refreshUnavailableDates = useCallback(async () => {
    if (!supabase) return
    const { data: bad, error: bErr } = await supabase.rpc('unavailable_dates', { p_from: minDate, p_to: maxDate })
    if (!bErr && Array.isArray(bad)) {
      setUnavailable(new Set(bad.map((d) => String(d).slice(0, 10))))
    }
  }, [minDate, maxDate])

  // Load settings, blocked/full dates, and saved delivery addresses
  useEffect(() => {
    if (!supabase) return
    let alive = true
    void (async () => {
      const [{ data: s, error: sErr }, { data: bad, error: bErr }, { data: addrRows }] = await Promise.all([
        supabase
          .from('settings')
          .select('delivery_fee,eggless_surcharge,serviceable_pincodes,time_slots,standard_lead_hours,custom_lead_hours,pickup_enabled,pickup_instructions')
          .eq('id', 1)
          .maybeSingle(),
        supabase.rpc('unavailable_dates', { p_from: minDate, p_to: maxDate }),
        supabase
          .from('user_addresses')
          .select('id,label,recipient_name,phone,address,landmark,pincode,is_default')
          .order('is_default', { ascending: false })
          .order('created_at', { ascending: false }),
      ])
      if (!alive) return

      if (sErr || bErr) {
        setLoadError('Could not refresh live delivery settings right now. Your inputs are saved.')
      } else {
        setLoadError('')
      }

      if (s) {
        const sRow = s as Record<string, unknown>
        const pickupOk = sRow.pickup_enabled !== false
        setSettings({
          delivery_fee: Number(s.delivery_fee ?? 60),
          eggless_surcharge: Number(s.eggless_surcharge ?? 0),
          serviceable_pincodes: s.serviceable_pincodes ?? [],
          time_slots: s.time_slots?.length ? s.time_slots : DEFAULT_SETTINGS.time_slots,
          standard_lead_hours: Number(s.standard_lead_hours ?? 48),
          custom_lead_hours: Number(s.custom_lead_hours ?? 72),
          pickup_enabled: pickupOk,
          pickup_instructions: typeof sRow.pickup_instructions === 'string' ? sRow.pickup_instructions : '',
        })
        if (!pickupOk) {
          setValue('fulfillment_type', 'delivery')
          setFulfillment('delivery')
        }
      }
      if (Array.isArray(bad)) {
        setUnavailable(new Set(bad.map((d) => String(d).slice(0, 10))))
      }

      const list = (addrRows ?? []) as SavedAddress[]
      setAddresses(list)
      setAddressesLoading(false)
      setSettingsLoading(false)

      // Prefill default saved address only if user hasn't already entered address details in draft
      if (!initialDraft?.values.address && list.length > 0) {
        const def = list.find((a) => a.is_default) ?? list[0]
        setValue('selected_address_id', def.id, { shouldDirty: false })
        setValue('customer_name', def.recipient_name, { shouldDirty: false })
        setValue('phone', def.phone, { shouldDirty: false })
        setValue('address', def.address, { shouldDirty: false })
        setValue('landmark', def.landmark ?? '', { shouldDirty: false })
        setValue('pincode', def.pincode, { shouldDirty: false })
        setValue('save_address', false, { shouldDirty: false })
      }
    })()
    return () => {
      alive = false
    }
  }, [minDate, maxDate, initialDraft, setValue, setFulfillment])

  // Refresh live capacity & blocked dates whenever returning to this tab
  useEffect(() => {
    if (!supabase) return
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshUnavailableDates()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refreshUnavailableDates])

  // Clear selected delivery_date if lead-time escalation or blocked list invalidates it
  useEffect(() => {
    if (selectedDate && (selectedDate < minDate || selectedDate > maxDate || unavailable.has(selectedDate))) {
      setValue('delivery_date', '')
    }
  }, [selectedDate, minDate, maxDate, unavailable, setValue])

  // Live unit price aligned with latest menu + settings (final price still verified on server)
  const livePricing = useMemo(() => {
    return checkoutItems.map((item) => {
      const prod =
        products.find((p) => p.id === item.cakeId) ??
        products.find((p) => p.name.toLowerCase() === item.name.toLowerCase())
      if (!prod) return { id: item.id, unitPrice: item.unitPrice }
      const rawW = Number(item.weightKg)
      const weight: Weight = rawW === 0.5 || rawW === 1 || rawW === 1.5 || rawW === 2 ? rawW : 1
      const optsPrice = (item.optionIds ?? []).reduce((sum, oid) => {
        const direct = options.find((o) => o.id === oid)
        if (direct) return sum + direct.price
        const [type, ...rest] = oid.split(':')
        const fallback = options.find((o) => o.type === type && o.name === rest.join(':'))
        return sum + (fallback?.price ?? 0)
      }, 0)
      const liveUnit =
        basePrice(prod, weight) + optsPrice + (item.egg === 'eggless' ? settings.eggless_surcharge : 0)
      return { id: item.id, unitPrice: liveUnit }
    })
  }, [checkoutItems, products, options, settings.eggless_surcharge])

  const liveSubtotal = useMemo(
    () =>
      checkoutItems.reduce((sum, item) => {
        const match = livePricing.find((p) => p.id === item.id)
        return sum + (match ? match.unitPrice : item.unitPrice) * item.quantity
      }, 0),
    [checkoutItems, livePricing],
  )

  // Pincode check & live Coimbatore distance zone fee
  const validPinFormat = /^[0-9]{6}$/.test(selectedPincode)
  const isCoimbatorePin = !validPinFormat || COIMBATORE_PIN_RE.test(selectedPincode)
  const pincodeRestricted = settings.serviceable_pincodes.length > 0
  const pincodeServiceable =
    !validPinFormat ||
    (isCoimbatorePin && (!pincodeRestricted || settings.serviceable_pincodes.includes(selectedPincode)))
  const { fee: zoneDeliveryFee, zone: matchedZone } = resolveDeliveryZoneFee(
    zones,
    selectedPincode,
    settings.delivery_fee,
  )
  const feeBounds = deliveryFeeBounds(zones, settings.delivery_fee)

  const effectiveDiscount = checkoutItems.length > 0 && coupon ? Math.min(liveSubtotal, discount) : 0
  const effectiveDeliveryFee = isPickup ? 0 : zoneDeliveryFee
  const total = Math.max(0, liveSubtotal - effectiveDiscount) + effectiveDeliveryFee

  function chooseFulfillment(next: FulfillmentType) {
    clearErrors(['address', 'pincode'])
    setValue('fulfillment_type', next, { shouldValidate: true })
    setFulfillment(next)
  }

  function selectSavedAddress(addr: SavedAddress) {
    clearErrors(DELIVERY_STEP_FIELDS)
    setValue('selected_address_id', addr.id, { shouldValidate: true })
    setValue('customer_name', addr.recipient_name, { shouldValidate: true })
    setValue('phone', addr.phone, { shouldValidate: true })
    setValue('address', addr.address, { shouldValidate: true })
    setValue('landmark', addr.landmark ?? '', { shouldValidate: true })
    setValue('pincode', addr.pincode, { shouldValidate: true })
    setValue('save_address', false)
  }

  function switchToNewAddress() {
    clearErrors(DELIVERY_STEP_FIELDS)
    setValue('selected_address_id', 'new')
    setValue('customer_name', profile?.full_name ?? user.fullName ?? '')
    setValue('phone', profile?.phone ?? '')
    setValue('address', '')
    setValue('landmark', '')
    setValue('pincode', '')
    setValue('save_address', addresses.length === 0)
  }

  async function validateDeliveryStep(): Promise<boolean> {
    const ok = await trigger([...DELIVERY_STEP_FIELDS], { shouldFocus: true })
    if (!ok) return false
    if (watchedValues.fulfillment_type === 'pickup') return true
    const pin = (watchedValues.pincode ?? '').trim()
    if (!COIMBATORE_PIN_RE.test(pin)) {
      setError(
        'pincode',
        { message: 'Home delivery is available in Coimbatore only (641xxx pincodes).' },
        { shouldFocus: true },
      )
      return false
    }
    if (settings.serviceable_pincodes.length > 0 && !settings.serviceable_pincodes.includes(pin)) {
      setError(
        'pincode',
        { message: `Sorry, we currently deliver only to: ${settings.serviceable_pincodes.join(', ')}` },
        { shouldFocus: true },
      )
      return false
    }
    return true
  }

  async function validateScheduleStep(): Promise<boolean> {
    const ok = await trigger([...SCHEDULE_STEP_FIELDS], { shouldFocus: true })
    if (!ok) return false
    const d = watchedValues.delivery_date ?? ''
    if (!d || d < minDate || d > maxDate || unavailable.has(d)) {
      setError('delivery_date', { message: 'That delivery date is unavailable. Please choose another.' })
      return false
    }
    return true
  }

  async function handleStepClick(target: CheckoutStep) {
    if (target === step) return
    if (target < step) {
      if (target === 2) void refreshUnavailableDates()
      setStep(target)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    if (step === 1 && !(await validateDeliveryStep())) return
    if (target === 2) void refreshUnavailableDates()
    if (target === 3 && !(await validateScheduleStep())) return
    setStep(target)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function onAttachPhoto(itemId: string, file?: File) {
    setPhotoErrors((p) => ({ ...p, [itemId]: '' }))
    if (!file) return
    if (!ALLOWED_MIME.includes(file.type)) {
      setPhotoErrors((p) => ({ ...p, [itemId]: 'Use JPG, PNG, WebP or HEIC image.' }))
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoErrors((p) => ({ ...p, [itemId]: 'Image must be 5 MB or smaller.' }))
      return
    }
    setPendingPhoto(itemId, file)
    setPhotoTick((n) => n + 1)
  }

  function resolveProductId(item: CartItem): string | null {
    if (UUID_RE.test(item.cakeId)) return item.cakeId
    const byName = products.find(
      (p) => p.name.toLowerCase() === item.name.toLowerCase() || p.id === item.cakeId,
    )
    return byName && UUID_RE.test(byName.id) ? byName.id : null
  }

  function resolveOptionIds(item: CartItem): string[] {
    return (item.optionIds ?? [])
      .map((id) => {
        if (UUID_RE.test(id)) return id
        const [type, ...rest] = id.split(':')
        const name = rest.join(':')
        const found = options.find((o) => o.type === type && o.name === name)
        return found && UUID_RE.test(found.id) ? found.id : null
      })
      .filter((id): id is string => Boolean(id))
  }

  async function onSubmit(values: CheckoutFormValues) {
    if (submittingRef.current) return
    setSubmitError('')

    if (offline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      setSubmitError('You appear to be offline. Reconnect to place your order.')
      return
    }
    if (!supabase) {
      setSubmitError('Order service is temporarily unavailable.')
      return
    }
    const isOrderPickup = values.fulfillment_type === 'pickup'
    const pinTrimmed = (values.pincode ?? '').trim()
    if (!isOrderPickup && !COIMBATORE_PIN_RE.test(pinTrimmed)) {
      setStep(1)
      setError('pincode', {
        message: 'Home delivery is available in Coimbatore only (641xxx pincodes).',
      })
      return
    }
    if (
      !isOrderPickup &&
      settings.serviceable_pincodes.length > 0 &&
      !settings.serviceable_pincodes.includes(pinTrimmed)
    ) {
      setStep(1)
      setError('pincode', {
        message: `Sorry, we currently deliver only to: ${settings.serviceable_pincodes.join(', ')}`,
      })
      return
    }
    if (values.delivery_date < minDate || values.delivery_date > maxDate || unavailable.has(values.delivery_date)) {
      setStep(2)
      setError('delivery_date', { message: 'That delivery date is unavailable. Please choose another.' })
      return
    }
    if (activeReward && (!loyalty.loyaltyEnabled || !loyalty.canClaim)) {
      setSubmitError('You need 6 confirmed orders to redeem a free Box of 6 Cupcakes.')
      return
    }

    submittingRef.current = true
    setPlacing(true)
    try {
      // 1. Resolve live product UUIDs & upload any pending reference photos
      const payloadItems = []
      for (const item of checkoutItems) {
        const productId = resolveProductId(item)
        if (!productId) {
          throw new Error(`Could not match "${item.name}" to the live menu. Please re-add it from the menu.`)
        }
        let photoPath: string | null = item.photoPath ?? null
        const file = getPendingPhoto(item.id)
        if (!photoPath && file) {
          const ext = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
          const path = `${user.id}/${crypto.randomUUID()}.${ext}`
          const { error: upErr } = await supabase.storage
            .from('reference-photos')
            .upload(path, file, { contentType: file.type, upsert: false })
          if (upErr) throw new Error(`Photo upload failed: ${upErr.message}`)
          photoPath = path
        }

        payloadItems.push({
          product_id: productId,
          weight_kg: item.weightKg,
          quantity: item.quantity,
          egg: item.egg ?? 'egg',
          option_ids: resolveOptionIds(item),
          message: item.message ?? null,
          message_colour: item.messageColour ?? null,
          reference_photo_path: photoPath,
          notes: item.notes ?? null,
        })
      }

      // 2. Call place_order RPC with persistent idempotency key
      const cleanPhone = normalizeIndianPhone(values.phone)
      const { data: order, error: rpcErr } = await supabase.rpc('place_order', {
        p: {
          fulfillment_type: values.fulfillment_type,
          customer_name: values.customer_name.trim(),
          phone: cleanPhone,
          address: isOrderPickup ? null : (values.address ?? '').trim(),
          landmark: isOrderPickup ? null : values.landmark?.trim() || null,
          pincode: isOrderPickup ? null : (values.pincode ?? '').trim(),
          delivery_date: values.delivery_date,
          time_slot: values.time_slot,
          occasion: values.occasion?.trim() || null,
          occasion_date: values.occasion_date || null,
          person_name: values.person_name?.trim() || null,
          notes: values.notes?.trim() || null,
          coupon_code: checkoutItems.length > 0 ? coupon?.code ?? null : null,
          claim_loyalty_reward: Boolean(activeReward),
          reward_cupcake: activeReward
            ? { product_id: activeReward.productId, egg: activeReward.egg }
            : null,
          items: payloadItems,
        },
        p_idempotency_key: idempotencyKeyRef.current,
      })

      if (rpcErr || !order) {
        const msg = rpcErr?.message ?? 'Order could not be placed. Please try again.'
        if (/date fully booked|date unavailable|delivery date too soon/i.test(msg)) {
          await refreshUnavailableDates()
          setValue('delivery_date', '')
          setStep(2)
          setError('delivery_date', {
            message: 'That date just filled up or became unavailable — please choose another open date.',
          })
          return
        }
        throw new Error(msg)
      }

      // 3. Optionally save new address to user's address book (delivery only, best-effort)
      if (!isOrderPickup && values.save_address && selectedAddressId === 'new') {
        void supabase
          .from('user_addresses')
          .insert({
            user_id: user.id,
            label: 'Saved from checkout',
            recipient_name: values.customer_name.trim(),
            phone: cleanPhone,
            address: (values.address ?? '').trim(),
            landmark: values.landmark?.trim() || null,
            pincode: (values.pincode ?? '').trim(),
            is_default: addresses.length === 0,
          })
          .then(() => {}, () => {})
      }

      // 4. Snapshot receipt items, then clear cart & draft ONLY after server confirms
      const receiptItems = checkoutItems.map((i) => {
        const prod = products.find((p) => p.id === i.cakeId)
        return {
          name: `${i.name} (${weightLabel(i.weightKg, prod?.kind)})`,
          quantity: i.quantity,
          price: livePricing.find((p) => p.id === i.id)?.unitPrice ?? i.unitPrice,
          detail: i.egg === 'eggless' ? 'Eggless' : undefined,
        }
      })
      if (activeReward) {
        receiptItems.push({
          name: `${activeReward.productName} Cupcakes (Box of 6 · Free Reward)`,
          quantity: 1,
          price: 0,
          detail: activeReward.egg === 'eggless' ? 'Eggless' : undefined,
        })
      }
      onOrderPlaced()
      clearCheckoutDraft()
      if (isStandaloneReward) {
        if (loyaltyReward) setLoyaltyReward(null)
      } else {
        clear()
      }
      loyalty.refresh()

      // 5. Best-effort owner email notification through Edge Function
      void supabase.functions.invoke('notify-owner', { body: { order_id: order.id } }).catch(() => {})

      nav(`/order/${order.id}/confirmed`, { state: { order, receiptItems }, replace: true })
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      submittingRef.current = false
      setPlacing(false)
    }
  }

  const inputCls = 'min-h-[44px] w-full rounded-xl border border-ink/20 bg-white px-3 py-2 text-sm focus:border-berry focus:outline-none'

  return (
    <StripedSection className="min-h-[65vh] px-4 py-8">
      <div className="mx-auto w-full min-w-0 max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionTitle as="h1">Checkout</SectionTitle>
          <span className="rounded-full bg-berry px-3.5 py-1 text-xs font-bold text-white shadow-soft">
            {isPickup ? 'Pay at Pickup' : 'Cash on Delivery'}
          </span>
        </div>

        {/* 3-Step Indicator */}
        <nav aria-label="Checkout steps" className="mt-5">
          <ol className="grid grid-cols-3 gap-2 rounded-full bg-berry/10 p-1.5">
            {STEPS.map((s) => {
              const active = step === s.id
              const completed = step > s.id
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => void handleStepClick(s.id)}
                    aria-current={active ? 'step' : undefined}
                    className={`flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-full px-2 text-xs font-bold transition sm:text-sm ${
                      active
                        ? 'bg-berry text-white shadow-soft'
                        : completed
                          ? 'bg-cream text-berry hover:bg-pink'
                          : 'text-berry/75 hover:bg-cream/60'
                    }`}
                  >
                    <span
                      className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-black ${
                        active ? 'bg-white text-berry' : completed ? 'bg-berry text-white' : 'bg-berry/15 text-berry'
                      }`}
                    >
                      {completed ? <Check size={12} strokeWidth={3} aria-hidden="true" /> : s.id}
                    </span>
                    <span className="truncate">{s.id === 1 ? (isPickup ? 'Pickup' : 'Delivery') : s.label}</span>
                  </button>
                </li>
              )
            })}
          </ol>
        </nav>

        {loadError && (
          <p role="status" className="mt-4 rounded-xl bg-cream px-4 py-2 text-xs font-bold text-berry shadow-soft">
            {loadError}
          </p>
        )}

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1.35fr_0.95fr]">
          {/* Active Step Form */}
          <Card>
            <form onSubmit={(e) => void handleSubmit(onSubmit as never)(e)} noValidate className="grid gap-5">
              {/* STEP 1: DELIVERY OR PICKUP */}
              {step === 1 && (
                <div className="grid gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-xl font-black text-coral">
                      {isPickup ? '1. Pickup & contact details' : '1. Delivery details'}
                    </h2>
                    {!isPickup && (
                      <Link to="/account/addresses" className="text-xs font-bold text-berry underline">
                        Manage saved addresses
                      </Link>
                    )}
                  </div>
                  <p className="text-xs text-ink/75">
                    {isPickup
                      ? 'Collect fresh from our Podanur kitchen with zero delivery fee. Enter your contact info so we can coordinate pickup.'
                      : 'We only collect contact & delivery details necessary to prepare and deliver your order.'}
                  </p>

                  {settings.pickup_enabled && (
                    <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Fulfillment option">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={!isPickup}
                        onClick={() => chooseFulfillment('delivery')}
                        className={`flex flex-col items-start gap-0.5 rounded-2xl border-2 px-3.5 py-3 text-left transition ${
                          !isPickup
                            ? 'border-berry bg-pink/65 text-berry shadow-soft'
                            : 'border-ink/15 bg-white text-ink hover:bg-pink/25'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 text-xs font-black sm:text-sm">
                          <Truck size={15} aria-hidden="true" />
                          Home Delivery
                        </span>
                        <span className="text-[11px] font-semibold opacity-80">
                          {validPinFormat && isCoimbatorePin
                            ? matchedZone
                              ? `${matchedZone.area_name} · ${inr(zoneDeliveryFee)}`
                              : `Coimbatore · ${inr(zoneDeliveryFee)}`
                            : `Coimbatore · ${inr(feeBounds.min)}–${inr(feeBounds.max)} by km`}
                        </span>
                      </button>

                      <button
                        type="button"
                        role="radio"
                        aria-checked={isPickup}
                        onClick={() => chooseFulfillment('pickup')}
                        className={`flex flex-col items-start gap-0.5 rounded-2xl border-2 px-3.5 py-3 text-left transition ${
                          isPickup
                            ? 'border-berry bg-pink/65 text-berry shadow-soft'
                            : 'border-ink/15 bg-white text-ink hover:bg-pink/25'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 text-xs font-black sm:text-sm">
                          <Store size={15} aria-hidden="true" />
                          Self-Pickup
                        </span>
                        <span className="text-[11px] font-semibold text-[#1D6B4A]">
                          Free (₹0) · Podanur
                        </span>
                      </button>
                    </div>
                  )}

                  {isPickup && (
                    <div className="rounded-2xl border border-berry/20 bg-pink/40 p-3.5 text-xs text-ink">
                      <div className="flex items-start gap-2.5">
                        <MapPin size={16} className="mt-0.5 shrink-0 text-berry" aria-hidden="true" />
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="font-black text-berry">Kitchen Pickup Point · {business.name}</p>
                          <p className="leading-relaxed text-ink/85">
                            {business.address || '21, RAJARAJESHWARI LAYOUT, SRINIVASA NAGAR, Coimbatore South, Podanur, Coimbatore, Tamil Nadu - 641023'}
                          </p>
                          <p className="text-ink/75">Hours: {business.hours}</p>
                          {settings.pickup_instructions && (
                            <p className="font-bold text-berry">Note: {settings.pickup_instructions}</p>
                          )}
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                              business.address || 'Happy Times Bakes Podanur Coimbatore 641023',
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-block pt-0.5 font-bold text-berry underline"
                          >
                            View kitchen on Google Maps ↗
                          </a>
                        </div>
                      </div>
                    </div>
                  )}

                  {!isPickup && (addressesLoading ? (
                    <Skeleton className="h-12 w-full rounded-xl" />
                  ) : addresses.length > 0 && (
                    <div className="grid gap-2">
                      <p className="text-xs font-bold uppercase tracking-wide text-ink/70">Saved addresses</p>
                      <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Saved addresses">
                        {addresses.map((addr) => {
                          const isSelected = selectedAddressId === addr.id
                          const pinOk =
                            COIMBATORE_PIN_RE.test(addr.pincode) &&
                            (!pincodeRestricted || settings.serviceable_pincodes.includes(addr.pincode))
                          const addrFee = resolveDeliveryZoneFee(zones, addr.pincode, settings.delivery_fee)
                          return (
                            <button
                              key={addr.id}
                              type="button"
                              role="radio"
                              aria-checked={isSelected}
                              onClick={() => selectSavedAddress(addr)}
                              className={`rounded-xl border-2 p-3 text-left text-xs transition ${
                                isSelected ? 'border-berry bg-pink/60' : 'border-ink/20 bg-white hover:bg-pink/30'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-black text-coral">{addr.label}</span>
                                <span className="flex items-center gap-1">
                                  {pinOk && (
                                    <span className="rounded-lg bg-pink/70 px-2 py-0.5 text-[10px] font-bold text-berry">
                                      {inr(addrFee.fee)}
                                    </span>
                                  )}
                                  {addr.is_default && (
                                    <span className="rounded-full bg-berry px-2 py-0.5 text-[10px] font-bold text-white">
                                      Default
                                    </span>
                                  )}
                                </span>
                              </div>
                              <p className="mt-1 font-bold text-ink">{addr.recipient_name} · {addr.phone}</p>
                              <p className="mt-0.5 line-clamp-2 text-ink/80">
                                {addr.address}{addr.landmark ? `, ${addr.landmark}` : ''} — {addr.pincode}
                              </p>
                              {!pinOk && (
                                <p className="mt-1 font-bold text-berry">Outside current pincode area</p>
                              )}
                            </button>
                          )
                        })}

                        <button
                          type="button"
                          role="radio"
                          aria-checked={selectedAddressId === 'new'}
                          onClick={switchToNewAddress}
                          className={`flex min-h-[72px] items-center justify-center rounded-xl border-2 border-dashed p-3 text-xs font-bold transition ${
                            selectedAddressId === 'new'
                              ? 'border-berry bg-pink/60 text-berry'
                              : 'border-ink/30 bg-white text-ink hover:bg-pink/30'
                          }`}
                        >
                          + Enter a new address
                        </button>
                      </div>
                    </div>
                  ))}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="grid gap-1 text-sm font-bold">
                      Full name *
                      <input {...register('customer_name')} autoComplete="name" className={inputCls} />
                      {errors.customer_name && (
                        <span className="text-xs text-berry">{errors.customer_name.message}</span>
                      )}
                    </label>

                    <label className="grid gap-1 text-sm font-bold">
                      Mobile number *
                      <input
                        {...register('phone')}
                        type="tel"
                        autoComplete="tel"
                        placeholder="9876543210"
                        className={inputCls}
                      />
                      {errors.phone && <span className="text-xs text-berry">{errors.phone.message}</span>}
                    </label>
                  </div>

                  {!isPickup && (
                    <>
                      <label className="grid gap-1 text-sm font-bold">
                        Delivery address *
                        <textarea
                          {...register('address')}
                          rows={2}
                          autoComplete="street-address"
                          placeholder="House / flat no., building, street, area"
                          className={inputCls}
                        />
                        {errors.address && <span className="text-xs text-berry">{errors.address.message}</span>}
                      </label>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="grid gap-1 text-sm font-bold">
                          Landmark
                          <input {...register('landmark')} placeholder="Near park or gate" className={inputCls} />
                          {errors.landmark && <span className="text-xs text-berry">{errors.landmark.message}</span>}
                        </label>

                        <label className="grid gap-1 text-sm font-bold">
                          Pincode (Coimbatore only) *
                          <input
                            {...register('pincode')}
                            inputMode="numeric"
                            maxLength={6}
                            placeholder="641023"
                            className={inputCls}
                          />
                          {errors.pincode ? (
                            <span className="text-xs text-berry">{errors.pincode.message}</span>
                          ) : validPinFormat ? (
                            pincodeServiceable ? (
                              <span className="text-xs font-bold text-emerald-700">
                                {matchedZone
                                  ? `${matchedZone.area_name} (~${matchedZone.approx_km} km from Podanur) — Delivery fee ${inr(zoneDeliveryFee)}.`
                                  : `Coimbatore pincode ${selectedPincode} — Default delivery fee ${inr(zoneDeliveryFee)}.`}
                              </span>
                            ) : !isCoimbatorePin ? (
                              <span className="text-xs font-bold text-berry">
                                Home delivery is available in Coimbatore only (641xxx pincodes). Switch to Self-Pickup to collect from Podanur.
                              </span>
                            ) : (
                              <span className="text-xs font-bold text-berry">
                                Sorry, we currently deliver only to: {settings.serviceable_pincodes.join(', ')}
                              </span>
                            )
                          ) : (
                            <span className="text-xs font-normal text-ink/70">
                              {pincodeRestricted
                                ? `Coimbatore pincodes: ${settings.serviceable_pincodes.join(', ')}`
                                : 'Coimbatore home delivery only (641xxx pincodes).'}
                            </span>
                          )}
                        </label>
                      </div>

                      {selectedAddressId === 'new' && (
                        <label className="flex cursor-pointer items-center gap-2 text-sm font-bold text-ink">
                          <input
                            type="checkbox"
                            {...register('save_address')}
                            className="h-4 w-4 accent-berry"
                          />
                          <span>Save this address to my account</span>
                        </label>
                      )}
                    </>
                  )}

                  <div className="flex justify-end pt-2">
                    <Button
                      type="button"
                      onClick={() => void handleStepClick(2)}
                      disabled={settingsLoading}
                    >
                      Continue to schedule →
                    </Button>
                  </div>
                </div>
              )}

              {/* STEP 2: SCHEDULE */}
              {step === 2 && (
                <div className="grid gap-4">
                  <h2 className="text-xl font-black text-coral">2. Schedule &amp; celebration</h2>

                  <div className="rounded-xl bg-pink/60 p-3 text-xs">
                    <p className="font-bold text-berry">
                      {hasCustom72h
                        ? `${settings.custom_lead_hours}-hour minimum notice applies`
                        : `${settings.standard_lead_hours}-hour minimum notice applies`}
                    </p>
                    <p className="mt-0.5 text-ink/80">
                      {hasCustom72h
                        ? `Longest lead time in your cart sets ${isPickup ? 'pickup' : 'delivery'} from ${formatDisplayDate(minDate)} (${custom72hItems.map((i) => i.name).join(', ')}).`
                        : `Earliest available ${isPickup ? 'pickup' : 'delivery'} date is ${formatDisplayDate(minDate)}.`}
                    </p>
                  </div>

                  <div>
                    <p className="mb-1 text-sm font-bold">{isPickup ? 'Pickup date *' : 'Delivery date *'}</p>
                    <Controller
                      name="delivery_date"
                      control={control}
                      render={({ field }) => (
                        <DeliveryCalendar
                          value={field.value}
                          onChange={field.onChange}
                          minDate={minDate}
                          maxDate={maxDate}
                          unavailable={unavailable}
                        />
                      )}
                    />
                    {selectedDate && (
                      <p className="mt-1.5 text-xs font-bold text-berry">
                        Selected: {formatDisplayDate(selectedDate)}
                      </p>
                    )}
                    {errors.delivery_date && (
                      <p className="mt-1 text-xs font-bold text-berry">{errors.delivery_date.message}</p>
                    )}
                  </div>

                  <div>
                    <p className="mb-1.5 text-sm font-bold">{isPickup ? 'Pickup time slot *' : 'Delivery time slot *'}</p>
                    <Controller
                      name="time_slot"
                      control={control}
                      render={({ field }) => (
                        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={isPickup ? 'Pickup time slot' : 'Delivery time slot'}>
                          {settings.time_slots.map((slot) => {
                            const active = field.value === slot
                            return (
                              <button
                                key={slot}
                                type="button"
                                role="radio"
                                aria-checked={active}
                                onClick={() => field.onChange(slot)}
                                className={`min-h-[44px] rounded-full border-2 px-4 text-sm font-bold ${
                                  active ? 'border-berry bg-berry text-white' : 'border-ink/25 bg-white text-ink'
                                }`}
                              >
                                {formatSlot(slot)}
                              </button>
                            )
                          })}
                        </div>
                      )}
                    />
                    {errors.time_slot && (
                      <p className="mt-1 text-xs font-bold text-berry">{errors.time_slot.message}</p>
                    )}
                  </div>

                  <h3 className="mt-1 text-base font-black text-coral">Celebration details (optional — share only if helpful)</h3>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="grid gap-1 text-sm font-bold">
                      <span>Occasion</span>
                      <Controller
                        name="occasion"
                        control={control}
                        render={({ field }) => (
                          <Select
                            ariaLabel="Occasion"
                            value={field.value ?? ''}
                            onChange={field.onChange}
                            options={[
                              { value: '', label: 'Select…' },
                              ...OCCASIONS.map((o) => ({ value: o, label: o })),
                            ]}
                          />
                        )}
                      />
                    </div>

                    <div className="grid gap-1 text-sm font-bold">
                      <span>Occasion date</span>
                      <Controller
                        name="occasion_date"
                        control={control}
                        render={({ field }) => (
                          <DatePicker
                            ariaLabel="Occasion date"
                            value={field.value ?? ''}
                            onChange={field.onChange}
                            placeholder="Optional"
                          />
                        )}
                      />
                      {errors.occasion_date && (
                        <span className="text-xs text-berry">{errors.occasion_date.message}</span>
                      )}
                    </div>

                    <label className="grid gap-1 text-sm font-bold">
                      Person&apos;s name
                      <input {...register('person_name')} placeholder="Who is it for?" className={inputCls} />
                    </label>
                  </div>

                  <label className="grid gap-1 text-sm font-bold">
                    {isPickup ? 'Pickup notes' : 'Delivery notes'}
                    <textarea
                      {...register('notes')}
                      rows={2}
                      placeholder={isPickup ? 'Packing request, who is collecting…' : 'Gate code, call on arrival…'}
                      className={inputCls}
                    />
                  </label>

                  <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-between">
                    <Button type="button" variant="ghost" onClick={() => setStep(1)} className="w-full sm:w-auto">
                      ← Back to {isPickup ? 'pickup details' : 'delivery'}
                    </Button>
                    <Button type="button" onClick={() => void handleStepClick(3)} className="w-full sm:w-auto">
                      Review order →
                    </Button>
                  </div>
                </div>
              )}

              {/* STEP 3: REVIEW & PLACE ORDER */}
              {step === 3 && (
                <div className="grid gap-4">
                  <h2 className="text-xl font-black text-coral">3. Review &amp; place order</h2>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-ink/15 bg-white p-3 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-black uppercase tracking-wide text-coral">
                          {isPickup ? 'Pickup from' : 'Deliver to'}
                        </p>
                        <button
                          type="button"
                          onClick={() => setStep(1)}
                          className="text-xs font-bold text-berry underline"
                        >
                          Edit
                        </button>
                      </div>
                      <p className="mt-1 font-bold">{watchedValues.customer_name}</p>
                      <p className="text-xs text-ink/80">{watchedValues.phone}</p>
                      {isPickup ? (
                        <p className="mt-1 text-xs text-ink/80">
                          <strong>Self-Pickup:</strong>{' '}
                          {business.address || '21, RAJARAJESHWARI LAYOUT, SRINIVASA NAGAR, Coimbatore South, Podanur, Coimbatore, Tamil Nadu - 641023'}
                        </p>
                      ) : (
                        <p className="mt-1 text-xs text-ink/80">
                          {watchedValues.address}
                          {watchedValues.landmark ? `, ${watchedValues.landmark}` : ''} — {watchedValues.pincode}
                        </p>
                      )}
                    </div>

                    <div className="rounded-xl border border-ink/15 bg-white p-3 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-black uppercase tracking-wide text-coral">Schedule</p>
                        <button
                          type="button"
                          onClick={() => setStep(2)}
                          className="text-xs font-bold text-berry underline"
                        >
                          Edit
                        </button>
                      </div>
                      <p className="mt-1 font-bold">
                        {watchedValues.delivery_date ? formatDisplayDate(watchedValues.delivery_date) : '—'}
                      </p>
                      <p className="text-xs text-ink/80">
                        Slot: {watchedValues.time_slot ? formatSlot(watchedValues.time_slot) : '—'}
                      </p>
                      {(watchedValues.occasion || watchedValues.person_name) && (
                        <p className="mt-1 text-xs text-ink/80">
                          {[watchedValues.occasion, watchedValues.person_name && `For ${watchedValues.person_name}`]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                      {watchedValues.notes && (
                        <p className="mt-1 text-xs text-ink/75">Note: {watchedValues.notes}</p>
                      )}
                    </div>
                  </div>

                  {/* Items & cake messages review */}
                  <div className="rounded-xl border border-ink/15 bg-white p-3">
                    <div className="flex items-center justify-between gap-2 border-b border-ink/15 pb-2">
                      <p className="text-xs font-black uppercase tracking-wide text-coral">
                        Items &amp; cake messages
                      </p>
                      <Link to="/cart" className="text-xs font-bold text-berry underline">
                        Edit cart
                      </Link>
                    </div>
                    <ul className="divide-y divide-ink/10">
                      {checkoutItems.map((item) => {
                        const unit = livePricing.find((p) => p.id === item.id)?.unitPrice ?? item.unitPrice
                        const matchedProd = products.find((p) => p.id === item.cakeId)
                        const pendingFile = getPendingPhoto(item.id)
                        const optList = Object.entries(item.options ?? {}).map(([, v]) =>
                          Array.isArray(v) ? v.join(', ') : v,
                        )
                        return (
                          <li key={item.id} className="py-2.5 text-sm">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="font-bold">
                                  {item.quantity} × {item.name} ({weightLabel(item.weightKg, matchedProd?.kind)})
                                </p>
                                <p className="text-xs text-ink/80">
                                  {item.egg === 'eggless' ? 'Eggless' : 'With egg'}
                                  {optList.length ? ` · ${optList.join(', ')}` : ''}
                                </p>
                                {item.message && (
                                  <p className="text-xs font-bold text-berry">
                                    Message on cake: “{item.message}”
                                    {item.messageColour ? ` (${item.messageColour})` : ''}
                                  </p>
                                )}
                                {item.notes && <p className="text-xs text-ink/75">{item.notes}</p>}
                                {(item.photoPath || pendingFile) && (
                                  <p className="text-xs font-bold text-berry">
                                    Reference photo: {pendingFile?.name ?? item.photoName ?? 'Attached'}
                                  </p>
                                )}
                              </div>
                              <span className="shrink-0 font-bold text-berry">
                                {inr(unit * item.quantity)}
                              </span>
                            </div>
                          </li>
                        )
                      })}
                      {activeReward && (
                        <li className="py-2.5 text-sm">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="inline-flex flex-wrap items-center gap-1.5 font-bold">
                                <span>1 × {activeReward.productName} Cupcakes (Box of 6)</span>
                                <span className="rounded-xl bg-berry px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-cream">
                                  Cupcake Reward
                                </span>
                              </p>
                              <p className="text-xs text-ink/80">
                                {activeReward.egg === 'eggless' ? 'Eggless' : 'With egg'} · Free reward box unlocked
                              </p>
                            </div>
                            <span className="shrink-0 font-bold text-berry">Free (₹0)</span>
                          </div>
                        </li>
                      )}
                    </ul>
                  </div>

                  {/* Explicit unchecked consent & 18+ age verification (no pre-ticked dark patterns) */}
                  <div className="rounded-xl bg-pink/60 p-3 text-sm">
                    <label className="flex cursor-pointer items-start gap-2.5 font-bold">
                      <input
                        type="checkbox"
                        {...register('accept_terms')}
                        aria-required="true"
                        className="mt-0.5 h-4 w-4 shrink-0 accent-berry"
                      />
                      <span className="text-xs leading-relaxed">
                        I confirm I am 18+ (or ordering with parent/guardian permission), accept the{' '}
                        <Link to="/terms" target="_blank" rel="noreferrer" className="text-berry underline">
                          Terms &amp; Conditions
                        </Link>
                        ,{' '}
                        <Link to="/privacy" target="_blank" rel="noreferrer" className="text-berry underline">
                          Privacy Policy
                        </Link>
                        , and{' '}
                        <Link to="/refund-policy" target="_blank" rel="noreferrer" className="text-berry underline">
                          Cancellation &amp; Refund Policy
                        </Link>
                        , and confirm payment by{' '}
                        <strong>
                          {isPickup
                            ? total === 0
                              ? 'Self-Pickup (Free · ₹0)'
                              : 'Pay at Pickup (Cash / UPI)'
                            : 'Cash on Delivery'}
                        </strong>{' '}
                        ({inr(total)}).
                      </span>
                    </label>
                    {errors.accept_terms && (
                      <p role="alert" className="mt-1.5 text-xs font-bold text-berry">{errors.accept_terms.message}</p>
                    )}
                  </div>

                  {offline && (
                    <p role="alert" className="rounded-xl bg-pink p-3 text-sm font-bold text-berry">
                      You are offline. Reconnect to place your order — your checkout details are saved.
                    </p>
                  )}

                  {submitError && (
                    <p role="alert" className="rounded-xl bg-pink p-3 text-sm font-bold text-berry">
                      {submitError}
                    </p>
                  )}

                  <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
                    <Button type="button" variant="ghost" onClick={() => setStep(2)} disabled={placing} className="w-full sm:w-auto">
                      ← Back to schedule
                    </Button>
                    <Button
                      type="submit"
                      disabled={placing || isSubmitting || settingsLoading || offline}
                      className="w-full sm:w-auto"
                    >
                      {placing || isSubmitting
                        ? 'Placing your order…'
                        : isPickup
                          ? total === 0
                            ? 'Place free pickup order · ₹0'
                            : `Place pickup order · ${inr(total)}`
                          : `Place order (COD) · ${inr(total)}`}
                    </Button>
                  </div>
                </div>
              )}
            </form>
          </Card>

          {/* Persistent Order Summary Sidebar */}
          <Card>
            <div className="flex items-center justify-between gap-2 border-b border-ink/15 pb-3">
              <h2 className="text-xl font-black text-coral">Order summary</h2>
              <Link to="/cart" className="text-xs font-bold text-berry underline">
                Edit cart
              </Link>
            </div>

            <ul className="divide-y divide-ink/15">
              {checkoutItems.map((item) => {
                const matchedProd = products.find((p) => p.id === item.cakeId)
                const pendingFile = getPendingPhoto(item.id)
                const needsReattach = Boolean(item.photoName && !pendingFile && !item.photoPath)
                const optList = Object.entries(item.options ?? {}).map(([, v]) =>
                  Array.isArray(v) ? v.join(', ') : v,
                )
                const unit = livePricing.find((p) => p.id === item.id)?.unitPrice ?? item.unitPrice

                return (
                  <li key={item.id} className="py-3 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold">
                          {item.name} · {weightLabel(item.weightKg, matchedProd?.kind)}
                        </p>
                        <p className="text-xs text-ink/75">
                          {item.egg === 'eggless' ? 'Eggless' : 'With egg'}
                          {optList.length ? ` · ${optList.join(', ')}` : ''}
                        </p>
                        {item.message && (
                          <p className="text-xs text-ink/75">
                            Message: “{item.message}”{item.messageColour ? ` (${item.messageColour})` : ''}
                          </p>
                        )}
                        {item.notes && <p className="text-xs text-ink/75">{item.notes}</p>}
                      </div>
                      <p className="shrink-0 font-bold text-berry">{inr(unit * item.quantity)}</p>
                    </div>

                    {/* Reference photo attachment / re-attach */}
                    <div className="mt-2">
                      {item.photoPath ? (
                        <div className="rounded-lg bg-pink/60 px-3 py-1.5 text-xs">
                          Photo uploaded: {item.photoName ?? 'Reference photo'}
                        </div>
                      ) : pendingFile ? (
                        <div className="flex items-center justify-between rounded-lg bg-pink/60 px-3 py-1.5 text-xs">
                          <span className="truncate">Photo attached: {pendingFile.name}</span>
                          <button
                            type="button"
                            className="shrink-0 font-bold text-berry underline"
                            onClick={() => {
                              removePendingPhoto(item.id)
                              setPhotoTick((n) => n + 1)
                            }}
                          >
                            Remove
                          </button>
                        </div>
                      ) : (
                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-berry">
                          <span className="underline">
                            {needsReattach
                              ? `Re-attach reference photo (${item.photoName})`
                              : 'Attach reference photo (optional)'}
                          </span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/heic"
                            className="sr-only"
                            onChange={(e) => onAttachPhoto(item.id, e.target.files?.[0])}
                          />
                        </label>
                      )}
                      {photoErrors[item.id] && (
                        <p role="alert" className="mt-1 text-xs font-bold text-berry">
                          {photoErrors[item.id]}
                        </p>
                      )}
                    </div>

                    <div className="mt-2 flex items-center justify-between">
                      <div className="inline-flex items-center gap-1 rounded-full border border-berry/20 bg-white px-1.5 py-0.5">
                        <button
                          type="button"
                          aria-label={`Decrease ${item.name} quantity`}
                          className="grid h-8 w-8 place-items-center rounded-full text-berry transition hover:bg-pink"
                          onClick={() =>
                            item.quantity <= 1 ? remove(item.id) : setQuantity(item.id, item.quantity - 1)
                          }
                        >
                          <Minus size={12} aria-hidden="true" />
                        </button>
                        <span className="min-w-[1.5rem] text-center text-xs font-black">{item.quantity}</span>
                        <button
                          type="button"
                          aria-label={`Increase ${item.name} quantity`}
                          className="grid h-8 w-8 place-items-center rounded-full text-berry transition hover:bg-pink"
                          onClick={() => setQuantity(item.id, item.quantity + 1)}
                        >
                          <Plus size={12} aria-hidden="true" />
                        </button>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${item.name}`}
                        className="grid h-8 w-8 place-items-center rounded-full border border-berry/20 bg-white text-berry/75 transition hover:bg-pink hover:text-berry"
                        onClick={() => remove(item.id)}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                )
              })}
              {activeReward && (
                <li className="py-3 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-berry text-cream shadow-soft">
                        <Gift size={15} aria-hidden="true" />
                      </span>
                      <div>
                        <p className="font-bold text-ink">
                          {activeReward.productName} Cupcakes · Box of 6
                        </p>
                        <p className="text-xs text-ink/75">
                          {activeReward.egg === 'eggless' ? 'Eggless' : 'With egg'} · Free Cupcake Reward
                        </p>
                      </div>
                    </div>
                    <p className="shrink-0 font-bold text-berry">Free (₹0)</p>
                  </div>
                </li>
              )}
            </ul>

            {checkoutItems.length > 0 && (
              <div className="mt-4 border-t border-ink/20 pt-3">
                <CouponBox subtotal={liveSubtotal} />
              </div>
            )}

            <dl className="mt-4 space-y-1 border-t border-ink/20 pt-3 text-sm">
              <div className="flex justify-between">
                <dt>Subtotal</dt>
                <dd className="font-bold">{inr(liveSubtotal)}</dd>
              </div>
              {effectiveDiscount > 0 && coupon && (
                <div className="flex justify-between text-berry">
                  <dt>Discount ({coupon.code})</dt>
                  <dd className="font-bold">-{inr(effectiveDiscount)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <dt>
                  {isPickup
                    ? 'Self-Pickup'
                    : matchedZone
                      ? `Delivery (${matchedZone.area_name} · ~${matchedZone.approx_km} km)`
                      : 'Delivery fee'}
                </dt>
                <dd className={`shrink-0 font-bold ${isPickup ? 'text-[#1D6B4A]' : ''}`}>
                  {isPickup ? 'Free (₹0)' : inr(effectiveDeliveryFee)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-ink/20 pt-2 text-base font-black text-berry">
                <dt>{isPickup ? 'Total (Pay at Pickup)' : 'Total (Cash on Delivery)'}</dt>
                <dd>{inr(total)}</dd>
              </div>
            </dl>
            <p className="mt-2 text-xs text-ink/75">
              {isPickup
                ? 'Pay in cash or UPI when collecting your order from our Podanur kitchen. Final prices are verified on the server.'
                : 'Cash on Delivery only — pay in cash or UPI when your cake arrives. Final prices are verified on the server.'}
            </p>
          </Card>
        </div>
      </div>
    </StripedSection>
  )
}
