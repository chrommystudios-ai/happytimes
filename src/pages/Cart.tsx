import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Minus, Pencil, Plus, ShoppingBag, Sparkles, Trash2 } from 'lucide-react'
import CouponBox from '../components/CouponBox'
import Button, { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import { useAuth } from '../features/auth/AuthContext'
import { useCart, type CartItem } from '../features/cart/CartContext'
import { getPendingPhoto } from '../features/cart/photoStore'
import { basePrice, inr, weightLabel, type Weight } from '../features/menu/pricing'
import { useMenu } from '../features/menu/useMenu'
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
  const { items, subtotal, coupon, discount, photoVersion, setQuantity, remove, updateItem, restoreItem } = useCart()
  const { user, needsProfile, openLogin } = useAuth()
  const menu = useMenu()
  const nav = useNavigate()

  const [deliveryFee, setDeliveryFee] = useState(60)
  const [egglessSurcharge, setEgglessSurcharge] = useState(0)
  const [settingsLoaded, setSettingsLoaded] = useState(!supabase)
  const [priceNotices, setPriceNotices] = useState<string[]>([])
  const [lastRemoved, setLastRemoved] = useState<{ item: CartItem; photo?: File } | null>(null)
  const checkedRef = useRef(false)

  // Fetch live delivery_fee and eggless_surcharge when opening /cart
  useEffect(() => {
    if (!supabase) return
    let alive = true
    void supabase
      .from('settings')
      .select('delivery_fee,eggless_surcharge')
      .eq('id', 1)
      .maybeSingle()
      .then(({ data }) => {
        if (!alive) return
        if (data) {
          setDeliveryFee(Number(data.delivery_fee ?? 60))
          setEgglessSurcharge(Number(data.eggless_surcharge ?? 0))
        }
        setSettingsLoaded(true)
      })
    return () => {
      alive = false
    }
  }, [])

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

  const hasUnavailable = availability.unavailableIds.size > 0
  const effectiveDiscount = coupon ? Math.min(subtotal, discount) : 0
  const total = Math.max(0, subtotal - effectiveDiscount) + (items.length > 0 ? deliveryFee : 0)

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

        {items.length === 0 ? (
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

            <div className="border-t border-ink/10 pt-4">
              <CouponBox subtotal={subtotal} />
            </div>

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
              <div className="flex justify-between">
                <dt className="text-ink/75">Delivery fee</dt>
                <dd className="font-bold">{inr(deliveryFee)}</dd>
              </div>
              <div className="flex justify-between border-t border-ink/10 pt-2.5 text-base font-black text-berry">
                <dt>Total (Cash on Delivery)</dt>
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
