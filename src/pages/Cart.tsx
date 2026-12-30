import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Gift, MapPin, Minus, Pencil, Plus, ShoppingBag, Sparkles, Store, Trash2, Truck } from 'lucide-react'
import CouponBox from '../components/CouponBox'
import LoyaltyStampCard from '../components/LoyaltyStampCard'
import Button, { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import { useAuth } from '../features/auth/AuthContext'
import { useCart, type CartItem } from '../features/cart/CartContext'
import { getPendingPhoto } from '../features/cart/photoStore'
import { loadCheckoutDraft } from '../features/checkout/draftStore'
import { deliveryFeeBounds, resolveDeliveryZoneFee, useDeliveryZones } from '../features/checkout/useDeliveryZones'
import { useLoyalty } from '../features/loyalty/useLoyalty'
import { basePrice, inr, weightLabel, type Weight } from '../features/menu/pricing'
import { useMenu } from '../features/menu/useMenu'
import { useBusinessDetails } from '../lib/siteConfig'
import { supabase } from '../lib/supabase'

function PhotoThumb({ itemId }: { itemId: string; photoVersion: number }) {
  const file = getPendingPhoto(itemId)
  const url = useMemo(() => (file ? URL.createObjectURL(file) : ''), [file])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  if (!url) return null
  return (
    <img
      src={url}
      alt="Uploaded custom cake reference photo"
      className="h-14 w-14 rounded-lg border border-ink/20 object-cover"
    />
  )
}

export default function Cart() {
  const {
    items,
    subtotal,
    coupon,
    discount,
    fulfillment,
    setFulfillment,
    loyaltyReward,
    setLoyaltyReward,
    photoVersion,
    setQuantity,
    remove,
    updateItem,
    restoreItem,
  } = useCart()
  const { user, needsProfile, openLogin } = useAuth()
  const loyalty = useLoyalty()
  const { zones } = useDeliveryZones()
  const business = useBusinessDetails()
  const menu = useMenu()
  const nav = useNavigate()

  const [deliveryFee, setDeliveryFee] = useState(50)
  const [savedDefaultPin, setSavedDefaultPin] = useState('')
  const [egglessSurcharge, setEgglessSurcharge] = useState(0)
  const [pickupEnabled, setPickupEnabled] = useState(true)
  const [pickupInstructions, setPickupInstructions] = useState('')
  const [settingsLoaded, setSettingsLoaded] = useState(!supabase)
  const [priceNotices, setPriceNotices] = useState<string[]>([])
  const [lastRemoved, setLastRemoved] = useState<{ item: CartItem; photo?: File } | null>(null)
  const checkedRef = useRef(false)

  // Fetch live delivery_fee, eggless_surcharge & pickup availability when opening /cart
  useEffect(() => {
    if (!supabase) return
    let alive = true
    void supabase
      .from('settings')
      .select('delivery_fee,eggless_surcharge,pickup_enabled,pickup_instructions')
      .eq('id', 1)
      .maybeSingle()
      .then(({ data }) => {
        if (!alive) return
        if (data) {
          const row = data as Record<string, unknown>
          setDeliveryFee(Number(row.delivery_fee ?? 50))
          setEgglessSurcharge(Number(row.eggless_surcharge ?? 0))
          const pEnabled = row.pickup_enabled !== false
          setPickupEnabled(pEnabled)
          setPickupInstructions(typeof row.pickup_instructions === 'string' ? row.pickup_instructions : '')
          if (!pEnabled) setFulfillment('delivery')
        }
        setSettingsLoaded(true)
      })
    return () => {
      alive = false
    }
  }, [setFulfillment])

  useEffect(() => {
    if (!supabase || !user?.id) return
    let alive = true
    void supabase
      .from('user_addresses')
      .select('pincode')
      .eq('user_id', user.id)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (!alive || !data?.pincode) return
        setSavedDefaultPin(String(data.pincode))
      })
    return () => {
      alive = false
    }
  }, [user?.id])

  // Compute availability & live price checks once live menu + settings arrive
  const availability = useMemo(() => {
    const unavailableIds = new Set<string>()
    const updates: { id: string; nextPrice: number; label: string }[] = []

    if (menu.loading || !settingsLoaded) return { unavailableIds, updates }

    for (const item of items) {
      const product =
        menu.products.find((p) => p.id === item.cakeId) ??
        menu.products.find((p) => p.name.toLowerCase() === item.name.toLowerCase())

      if (!product) {
        unavailableIds.add(item.id)
        continue
      }

      const rawW = Number(item.weightKg)
      const weight: Weight = rawW === 0.5 || rawW === 1 || rawW === 1.5 || rawW === 2 ? rawW : 1
      if ((product.kind === 'brownie' || product.kind === 'cupcake') && weight !== 0.5 && weight !== 1) {
        unavailableIds.add(item.id)
        continue
      }

      const activeOpts = (item.optionIds ?? []).map((id) => {
        const direct = menu.options.find((o) => o.id === id)
        if (direct) return direct
        const [type, ...rest] = id.split(':')
        return menu.options.find((o) => o.type === type && o.name === rest.join(':'))
      })
      const missingOption = activeOpts.some((o) => !o)

      if (missingOption) {
        unavailableIds.add(item.id)
        continue
      }

      const liveUnit =
        basePrice(product, weight) +
        activeOpts.reduce((sum, o) => sum + (o?.price ?? 0), 0) +
        (item.egg === 'eggless' ? egglessSurcharge : 0)

      if (Math.round(liveUnit) !== Math.round(item.unitPrice)) {
        updates.push({
          id: item.id,
          nextPrice: liveUnit,
          label: `${item.name} (${weightLabel(weight, product.kind)}): ${inr(item.unitPrice)} → ${inr(liveUnit)}`,
        })
      }
    }

    return { unavailableIds, updates }
  }, [items, menu.loading, menu.products, menu.options, settingsLoaded, egglessSurcharge])

  // Apply detected price changes once live data finishes loading
  useEffect(() => {
    if (menu.loading || !settingsLoaded || checkedRef.current || availability.updates.length === 0) return
    checkedRef.current = true
    const notices = availability.updates.map((u) => {
      updateItem(u.id, { unitPrice: u.nextPrice })
      return u.label
    })
    // Defer notification state slightly to avoid synchronous effect cascade
    const t = window.setTimeout(() => setPriceNotices(notices), 0)
    return () => window.clearTimeout(t)
  }, [menu.loading, settingsLoaded, availability.updates, updateItem])

  function handleRemove(item: CartItem) {
    const file = getPendingPhoto(item.id)
    setLastRemoved({ item, photo: file })
    remove(item.id)
  }

  function handleUndo() {
    if (!lastRemoved) return
    restoreItem(lastRemoved.item, lastRemoved.photo)
    setLastRemoved(null)
  }

  const activeReward =
    loyalty.loyaltyEnabled && (loyalty.loading || loyalty.canClaim) ? loyaltyReward : null

  useEffect(() => {
    if (user && !loyalty.loading && (!loyalty.loyaltyEnabled || !loyalty.canClaim) && loyaltyReward) {
      setLoyaltyReward(null)
    }
  }, [user, loyalty.loading, loyalty.loyaltyEnabled, loyalty.canClaim, loyaltyReward, setLoyaltyReward])

  const draftPin = user?.id ? (loadCheckoutDraft(user.id)?.values.pincode ?? '').trim() : ''
  const activeCartPin = /^641[0-9]{3}$/.test(draftPin) ? draftPin : savedDefaultPin
  const { fee: zoneDeliveryFee, zone: matchedZone } = resolveDeliveryZoneFee(zones, activeCartPin, deliveryFee)
  const feeBounds = deliveryFeeBounds(zones, deliveryFee)

  const hasUnavailable = availability.unavailableIds.size > 0
  const hasCheckoutItems = items.length > 0 || Boolean(activeReward)
  const effectiveDiscount = coupon ? Math.min(subtotal, discount) : 0
  const activeFulfillment = pickupEnabled ? fulfillment : 'delivery'
  const effectiveDeliveryFee = hasCheckoutItems && activeFulfillment === 'delivery' ? zoneDeliveryFee : 0
  const total = Math.max(0, subtotal - effectiveDiscount) + effectiveDeliveryFee

  return (
    <StripedSection className="min-h-[65vh] px-4 py-8">
      <div className="mx-auto w-full min-w-0 max-w-2xl">
        <SectionTitle as="h1">Your cart</SectionTitle>

        {lastRemoved && (
          <div
            role="status"
            className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-card bg-cream px-4 py-3 text-sm shadow-soft"
          >
            <span>
              Removed <strong>{lastRemoved.item.name}</strong> from your cart.
            </span>
            <button type="button" onClick={handleUndo} className="font-bold text-berry underline">
              Undo
            </button>
          </div>
        )}

        {priceNotices.length > 0 && (
          <div role="status" className="mt-4 rounded-card border border-berry/30 bg-cream p-4 text-sm shadow-soft">
            <p className="font-bold text-berry">Menu prices updated</p>
            <ul className="mt-1 list-disc pl-5 text-xs">
              {priceNotices.map((msg) => (
                <li key={msg}>{msg}</li>
              ))}
            </ul>
          </div>
        )}

        {hasUnavailable && (
          <div role="alert" className="mt-4 rounded-card border-2 border-berry bg-pink p-4 text-sm font-bold text-berry">
            One or more items in your cart are no longer available. Please remove them before checkout.
          </div>
        )}

        <LoyaltyStampCard variant="cart" className="mt-6" />

        {!hasCheckoutItems ? (
          <Card className="mt-6 py-10 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-pink text-berry">
              <ShoppingBag size={24} aria-hidden="true" />
            </span>
            <p className="mt-4 text-lg font-black text-ink">Your cart is empty.</p>
            <p className="mt-1 text-sm text-ink/70">Pick a cake from our menu or design your own.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <ButtonLink to="/menu">See the menu</ButtonLink>
              <ButtonLink to="/builder" variant="ghost">
                <Sparkles size={14} className="mr-1.5" aria-hidden="true" />
                Build your cake
              </ButtonLink>
            </div>
          </Card>
        ) : (
          <Card className="mt-6 grid gap-4">
            <ul className="grid gap-3">
              <AnimatePresence initial={false}>
                {items.map((item) => {
                  const isBad = availability.unavailableIds.has(item.id)
                  const matchedProduct =
                    menu.products.find((p) => p.id === item.cakeId) ??
                    menu.products.find((p) => p.name.toLowerCase() === item.name.toLowerCase())
                  const optSummary = Object.entries(item.options ?? {})
                    .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
                    .join(' · ')
                  return (
                    <motion.li
                      key={item.id}
                      layout
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.96 }}
                      transition={{ duration: 0.18 }}
                      className="grid gap-3 rounded-2xl border border-ink/10 bg-pink/25 p-3.5 text-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <PhotoThumb itemId={item.id} photoVersion={photoVersion} />
                          <div>
                            <p className="font-black text-coral">
                              {item.name} · {weightLabel(item.weightKg, matchedProduct?.kind)}
                            </p>
                            <p className="text-xs text-ink/80">
                              {item.egg === 'eggless' ? 'Eggless' : 'With egg'}
                              {optSummary ? ` · ${optSummary}` : ''}
                            </p>
                            {item.message && (
                              <p className="text-xs text-ink/80">
                                Message: “{item.message}”{item.messageColour ? ` (${item.messageColour})` : ''}
                              </p>
                            )}
                            {item.notes && <p className="text-xs text-ink/75">{item.notes}</p>}
                            {(item.photoPath || item.photoName) && (
                              <p className="mt-1 text-xs font-bold text-berry">
                                {item.photoPath
                                  ? `Photo uploaded: ${item.photoName ?? 'Reference'}`
                                  : `Reference photo saved: ${item.photoName}`}
                              </p>
                            )}
                            {isBad && (
                              <p className="mt-1 text-xs font-bold text-berry">
                                Currently unavailable — please remove this item.
                              </p>
                            )}
                          </div>
                        </div>

                        <span className="shrink-0 font-black text-berry">
                          {inr(item.unitPrice * item.quantity)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-1 rounded-full border border-berry/20 bg-white px-1.5 py-0.5">
                          <button
                            type="button"
                            aria-label={`Decrease ${item.name} quantity`}
                            className="grid h-8 w-8 place-items-center rounded-full text-berry transition hover:bg-pink"
                            onClick={() =>
                              item.quantity <= 1 ? handleRemove(item) : setQuantity(item.id, item.quantity - 1)
                            }
                          >
                            <Minus size={13} aria-hidden="true" />
                          </button>
                          <span className="min-w-[1.5rem] text-center text-xs font-black">{item.quantity}</span>
                          <button
                            type="button"
                            aria-label={`Increase ${item.name} quantity`}
                            className="grid h-8 w-8 place-items-center rounded-full text-berry transition hover:bg-pink"
                            onClick={() => setQuantity(item.id, item.quantity + 1)}
                          >
                            <Plus size={13} aria-hidden="true" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2 text-xs font-bold text-berry">
                          <Link
                            to={`/builder?edit=${encodeURIComponent(item.id)}`}
                            className="inline-flex h-8 items-center gap-1 rounded-full border border-berry/20 bg-white px-3 transition hover:bg-pink"
                          >
                            <Pencil size={11} aria-hidden="true" />
                            Edit
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleRemove(item)}
                            aria-label={`Remove ${item.name}`}
                            className="grid h-8 w-8 place-items-center rounded-full border border-berry/20 bg-white text-berry/75 transition hover:bg-pink hover:text-berry"
                          >
                            <Trash2 size={13} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ul>

            {activeReward && (
              <div className="flex items-start justify-between gap-3 rounded-2xl border-2 border-berry/25 bg-pink/30 p-3.5 text-sm">
                <div className="flex items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-berry text-cream shadow-soft">
                    <Gift size={18} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="inline-flex flex-wrap items-center gap-1.5 font-black text-ink">
                      <span>{activeReward.productName} Cupcakes · Box of 6</span>
                      <span className="rounded-xl bg-berry px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-cream">
                        Cupcake Reward
                      </span>
                    </p>
                    <p className="text-xs text-ink/75">
                      {activeReward.egg === 'eggless' ? 'Eggless' : 'With egg'} · Free reward box unlocked
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <span className="font-black text-berry">Free (₹0)</span>
                  <button
                    type="button"
                    onClick={() => setLoyaltyReward(null)}
                    aria-label="Remove loyalty reward"
                    className="inline-flex items-center gap-1 rounded-xl border border-berry/20 bg-white px-2.5 py-1 text-[11px] font-bold text-berry transition hover:bg-pink"
                  >
                    <Trash2 size={11} aria-hidden="true" />
                    Remove
                  </button>
                </div>
              </div>
            )}

            {items.length > 0 && (
              <div className="border-t border-ink/10 pt-4">
                <CouponBox subtotal={subtotal} />
              </div>
            )}

            {pickupEnabled && (
              <div className="border-t border-ink/10 pt-4">
                <p className="mb-2 text-xs font-black uppercase tracking-wider text-berry">
                  How would you like to get your order?
                </p>
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Fulfillment method">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={activeFulfillment === 'delivery'}
                    onClick={() => setFulfillment('delivery')}
                    className={`flex flex-col items-start gap-0.5 rounded-2xl border-2 px-3.5 py-2.5 text-left transition ${
                      activeFulfillment === 'delivery'
                        ? 'border-berry bg-pink/65 text-berry shadow-soft'
                        : 'border-ink/15 bg-white text-ink hover:bg-pink/25'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 text-xs font-black sm:text-sm">
                      <Truck size={14} aria-hidden="true" />
                      Home Delivery
                    </span>
                    <span className="text-[11px] font-semibold opacity-80">
                      {matchedZone
                        ? `${matchedZone.area_name} · ${inr(zoneDeliveryFee)}`
                        : `Coimbatore · ${inr(feeBounds.min)}–${inr(feeBounds.max)}`}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={activeFulfillment === 'pickup'}
                    onClick={() => setFulfillment('pickup')}
                    className={`flex flex-col items-start gap-0.5 rounded-2xl border-2 px-3.5 py-2.5 text-left transition ${
                      activeFulfillment === 'pickup'
                        ? 'border-berry bg-pink/65 text-berry shadow-soft'
                        : 'border-ink/15 bg-white text-ink hover:bg-pink/25'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 text-xs font-black sm:text-sm">
                      <Store size={14} aria-hidden="true" />
                      Self-Pickup
                    </span>
                    <span className="text-[11px] font-semibold text-[#1D6B4A]">Free (₹0)</span>
                  </button>
                </div>

                {activeFulfillment === 'pickup' && (
                  <div className="mt-2.5 flex items-start gap-2 rounded-2xl bg-pink/40 p-3 text-xs text-ink/85">
                    <MapPin size={14} className="mt-0.5 shrink-0 text-berry" aria-hidden="true" />
                    <div>
                      <p className="font-bold text-ink">Pickup from {business.name} Kitchen</p>
                      {business.address && <p className="mt-0.5 text-ink/75">{business.address}</p>}
                      {pickupInstructions && <p className="mt-0.5 text-berry">{pickupInstructions}</p>}
                    </div>
                  </div>
                )}
              </div>
            )}

            <dl className="space-y-1.5 border-t border-ink/10 pt-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-ink/75">Subtotal</dt>
                <dd className="font-bold">{inr(subtotal)}</dd>
              </div>
              {effectiveDiscount > 0 && coupon && (
                <div className="flex justify-between text-berry">
                  <dt>Discount ({coupon.code})</dt>
                  <dd className="font-bold">-{inr(effectiveDiscount)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <dt className="text-ink/75">
                  {activeFulfillment === 'pickup'
                    ? 'Self-Pickup'
                    : matchedZone
                      ? `Delivery (${matchedZone.area_name} · ~${matchedZone.approx_km} km)`
                      : `Delivery (${inr(feeBounds.min)}–${inr(feeBounds.max)} by pincode)`}
                </dt>
                <dd className={`shrink-0 font-bold ${activeFulfillment === 'pickup' ? 'text-[#1D6B4A]' : ''}`}>
                  {activeFulfillment === 'pickup' ? 'Free (₹0)' : inr(zoneDeliveryFee)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-ink/10 pt-2.5 text-base font-black text-berry">
                <dt>{activeFulfillment === 'pickup' ? 'Total (Pay at Pickup)' : 'Total (Cash on Delivery)'}</dt>
                <dd>{inr(total)}</dd>
              </div>
            </dl>

            <div className="flex flex-wrap gap-3 pt-1">
              <Button
                type="button"
                disabled={hasUnavailable}
                onClick={() => {
                  if (!user || needsProfile) openLogin('/checkout')
                  else nav('/checkout')
                }}
              >
                Proceed to checkout
                <ArrowRight size={15} className="ml-1.5" aria-hidden="true" />
              </Button>
              <ButtonLink to="/menu" variant="ghost">Add more items</ButtonLink>
            </div>
          </Card>
        )}
      </div>
    </StripedSection>
  )
}
