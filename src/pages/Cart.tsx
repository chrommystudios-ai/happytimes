import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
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
      alt="Saved reference"
      className="h-14 w-14 rounded-lg border border-ink/20 object-cover"
    />
  )
}

export default function Cart() {
  const { items, subtotal, photoVersion, setQuantity, remove, updateItem, restoreItem } = useCart()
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
      if (product.kind === 'brownie' && weight !== 0.5 && weight !== 1) {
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
          label: `${item.name} (${weightLabel(weight)}): ${inr(item.unitPrice)} → ${inr(liveUnit)}`,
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
  const total = subtotal + (items.length > 0 ? deliveryFee : 0)

  return (
    <StripedSection className="min-h-[65vh] px-4 py-8">
      <div className="mx-auto max-w-2xl">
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
          <Card className="mt-6 text-center">
            <p className="text-lg">Your cart is empty.</p>
            <p className="mt-1 text-sm text-ink/75">Pick a cake from our menu or design your own.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <ButtonLink to="/menu">See the menu</ButtonLink>
              <ButtonLink to="/builder" variant="ghost">Build your cake</ButtonLink>
            </div>
          </Card>
        ) : (
          <Card className="mt-6 grid gap-4">
            <ul className="divide-y divide-ink/15">
              {items.map((item) => {
                const isBad = availability.unavailableIds.has(item.id)
                const optSummary = Object.entries(item.options ?? {})
                  .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
                  .join(' · ')
                return (
                  <li key={item.id} className="grid gap-3 py-4 text-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <PhotoThumb itemId={item.id} photoVersion={photoVersion} />
                        <div>
                          <p className="font-black text-coral">
                            {item.name} · {weightLabel(item.weightKg)}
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
                      <div className="inline-flex items-center gap-2 rounded-full border border-ink/20 bg-white px-2 py-0.5">
                        <button
                          type="button"
                          aria-label={`Decrease ${item.name} quantity`}
                          className="min-h-[36px] min-w-[28px] font-bold text-berry"
                          onClick={() =>
                            item.quantity <= 1 ? handleRemove(item) : setQuantity(item.id, item.quantity - 1)
                          }
                        >
                          −
                        </button>
                        <span className="min-w-[1.25rem] text-center font-bold">{item.quantity}</span>
                        <button
                          type="button"
                          aria-label={`Increase ${item.name} quantity`}
                          className="min-h-[36px] min-w-[28px] font-bold text-berry"
                          onClick={() => setQuantity(item.id, item.quantity + 1)}
                        >
                          +
                        </button>
                      </div>

                      <div className="flex items-center gap-4 text-xs font-bold text-berry">
                        <Link to={`/builder?edit=${encodeURIComponent(item.id)}`} className="underline">
                          Edit in builder
                        </Link>
                        <button type="button" className="underline" onClick={() => handleRemove(item)}>
                          Remove
                        </button>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>

            <dl className="space-y-1 border-t border-ink/15 pt-4 text-sm">
              <div className="flex justify-between">
                <dt>Subtotal</dt>
                <dd className="font-bold">{inr(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Delivery fee</dt>
                <dd className="font-bold">{inr(deliveryFee)}</dd>
              </div>
              <div className="flex justify-between border-t border-ink/15 pt-2 text-base font-black text-berry">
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
              </Button>
              <ButtonLink to="/menu" variant="ghost">Add more items</ButtonLink>
            </div>
          </Card>
        )}
      </div>
    </StripedSection>
  )
}
