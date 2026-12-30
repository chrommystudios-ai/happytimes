import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Check, Gift, ShoppingBag, Sparkles, Store, Truck, X } from 'lucide-react'
import Button from './ui/Button'
import Card from './ui/Card'
import { useAuth } from '../features/auth/AuthContext'
import { useCart } from '../features/cart/CartContext'
import { useLoyalty } from '../features/loyalty/useLoyalty'
import { inr } from '../features/menu/pricing'
import { useMenu } from '../features/menu/useMenu'

function CupcakeIcon({ filled, size = 24 }: { filled: boolean; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="4.2" r="1.4" fill={filled ? '#FFD4CE' : 'currentColor'} opacity={filled ? 1 : 0.7} />
      <path
        d="M5.5 12.2C4.7 12.2 4 11.5 4 10.6c0-1.1.8-2 1.9-2.2.5-1.9 2.2-3.2 4.3-3.2.7 0 1.3.1 1.8.4.5-.3 1.1-.4 1.8-.4 2.1 0 3.8 1.3 4.3 3.2 1.1.2 1.9 1.1 1.9 2.2 0 .9-.7 1.6-1.5 1.6H5.5Z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M6.4 12.4h11.2l-1.3 6.9a1.4 1.4 0 0 1-1.4 1.2H9.1a1.4 1.4 0 0 1-1.4-1.2l-1.3-6.9Z"
        fill={filled ? '#FFD4CE' : 'none'}
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M9.6 13.5l.6 5.6M14.4 13.5l-.6 5.6"
        stroke={filled ? '#AD2A41' : 'currentColor'}
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </svg>
  )
}

interface LoyaltyStampCardProps {
  /** 'cart' keeps user on the Cart page when attaching the reward to the current order. */
  variant?: 'default' | 'cart'
  className?: string
}

export default function LoyaltyStampCard({ variant = 'default', className = '' }: LoyaltyStampCardProps) {
  const nav = useNavigate()
  const { user, profile, needsProfile, openLogin } = useAuth()
  const { items, loyaltyReward, setLoyaltyReward } = useCart()
  const { products } = useMenu()
  const loyalty = useLoyalty()

  const cupcakes = useMemo(
    () => products.filter((p) => p.kind === 'cupcake'),
    [products],
  )

  const [pickedProductId, setPickedProductId] = useState('')
  const [pickedEgg, setPickedEgg] = useState<'egg' | 'eggless' | null>(null)

  const selectedProductId = useMemo(() => {
    if (pickedProductId && cupcakes.some((c) => c.id === pickedProductId)) return pickedProductId
    if (loyaltyReward?.productId && cupcakes.some((c) => c.id === loyaltyReward.productId)) {
      return loyaltyReward.productId
    }
    return cupcakes[0]?.id ?? ''
  }, [pickedProductId, loyaltyReward, cupcakes])

  const selectedEgg = pickedEgg ?? loyaltyReward?.egg ?? 'egg'

  if (!user || !loyalty.loyaltyEnabled) return null

  const customerName = profile?.full_name?.trim() || user.fullName?.trim() || 'Happy Customer'
  const selectedCupcake = cupcakes.find((c) => c.id === selectedProductId) ?? cupcakes[0]
  const target = loyalty.target
  const filled = loyalty.currentCycleStamps
  const bonusCarryover = loyalty.canClaim
    ? Math.max(0, loyalty.availableStamps - target)
    : 0

  function handleAttachToOrder() {
    if (!selectedCupcake) return
    setLoyaltyReward({
      productId: selectedCupcake.id,
      productName: selectedCupcake.name,
      egg: selectedEgg,
    })
    if (variant !== 'cart') {
      nav(items.length > 0 ? '/cart' : '/menu')
    }
  }

  function handleOrderSeparately() {
    if (!selectedCupcake) return
    const nextUrl = `/checkout?reward=only&product=${encodeURIComponent(selectedCupcake.id)}&egg=${selectedEgg}`
    if (needsProfile) {
      openLogin(nextUrl)
      return
    }
    nav(nextUrl)
  }

  return (
    <Card
      className={`relative overflow-hidden border-2 border-berry/25 bg-cream text-left ${className}`}
      aria-label="Cupcake Loyalty Reward Box"
    >
      {/* Header: Customer Name + Order Progress Box */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-berry">
            <CupcakeIcon filled size={14} />
            Cupcake Reward Box
          </p>
          <h2 className="mt-0.5 truncate font-brand text-xl font-black tracking-tight text-coral sm:text-2xl">
            {customerName}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`rounded-xl border border-berry/20 bg-berry px-3 py-1.5 text-xs font-extrabold text-cream shadow-soft ${
              loyalty.loading ? 'animate-pulse' : ''
            }`}
          >
            {loyalty.loading ? `… / ${target} orders` : `${filled} / ${target} orders`}
          </span>
          {bonusCarryover > 0 && (
            <span className="rounded-xl border border-berry/20 bg-pink/75 px-2.5 py-1.5 text-[11px] font-extrabold text-berry">
              +{bonusCarryover} bonus
            </span>
          )}
        </div>
      </div>

      {/* Six Cupcake Boxes (all box-shaped) */}
      <div
        className="mt-4 grid grid-cols-6 gap-1.5 sm:gap-2.5"
        role="img"
        aria-label={`${filled} of ${target} cupcake reward boxes filled`}
      >
        {Array.from({ length: target }).map((_, idx) => {
          const isFilled = idx < filled
          const isRewardBox = idx === target - 1
          return (
            <div key={idx} className="flex flex-col items-center gap-1">
              <motion.div
                initial={false}
                animate={isFilled ? { scale: [0.94, 1.04, 1] } : { scale: 1 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className={`relative grid aspect-square w-full max-w-[60px] place-items-center rounded-2xl border-2 transition-colors ${
                  isFilled
                    ? 'border-berry bg-berry text-cream shadow-soft'
                    : isRewardBox
                      ? 'border-dashed border-berry/55 bg-pink/55 text-berry'
                      : 'border-dashed border-berry/30 bg-white text-berry/45'
                }`}
              >
                <CupcakeIcon filled={isFilled} size={24} />
                {isFilled && (
                  <span
                    aria-hidden="true"
                    className="absolute right-1 top-1 grid h-3.5 w-3.5 place-items-center rounded bg-cream text-berry"
                  >
                    <Check size={9} strokeWidth={3.5} />
                  </span>
                )}
              </motion.div>
              <span className="text-[10px] font-bold text-ink/70">
                {isRewardBox ? 'Free Box' : `#${idx + 1}`}
              </span>
            </div>
          )
        })}
      </div>

      {/* Progress Text OR Unlocked Cupcake Box Picker */}
      {loyalty.loading ? (
        <div className="mt-4 rounded-2xl border border-berry/15 bg-white px-3.5 py-2.5 text-xs sm:text-sm">
          <p className="font-extrabold text-berry/80">Checking your reward progress…</p>
        </div>
      ) : !loyalty.canClaim ? (
        <div className="mt-4 rounded-2xl border border-berry/15 bg-white px-3.5 py-2.5 text-xs sm:text-sm">
          <p className="font-extrabold text-berry">
            Get a free Box of 6 Cupcakes in {loyalty.ordersRemaining} more confirmed{' '}
            {loyalty.ordersRemaining === 1 ? 'order' : 'orders'}
          </p>
          {loyalty.pendingOrders > 0 && (
            <p className="mt-0.5 text-xs text-ink/75">
              You have {loyalty.pendingOrders} placed {loyalty.pendingOrders === 1 ? 'order' : 'orders'} awaiting confirmation.
            </p>
          )}
        </div>
      ) : (
        <div className="mt-4 space-y-3 rounded-2xl border-2 border-berry/25 bg-white p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="inline-flex items-center gap-1.5 font-brand text-sm font-black text-coral sm:text-base">
              <Sparkles size={15} className="text-berry" aria-hidden="true" />
              Free Box of 6 Cupcakes Unlocked!
              {loyalty.unlockedBoxes > 1 ? ` (${loyalty.unlockedBoxes} boxes)` : ''}
            </p>
            {loyaltyReward && (
              <span className="inline-flex items-center gap-1 rounded-xl border border-berry/20 bg-pink/70 px-2.5 py-1 text-[11px] font-extrabold text-berry">
                <Check size={12} aria-hidden="true" />
                In Cart: {loyaltyReward.productName}
              </span>
            )}
          </div>

          {cupcakes.length > 0 ? (
            <>
              <div className="space-y-2.5">
                <div>
                  <p className="mb-1.5 text-[11px] font-black uppercase tracking-wider text-berry">
                    1. Pick your cupcake flavour
                  </p>
                  <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Reward cupcake flavour">
                    {cupcakes.map((cake) => {
                      const active = cake.id === selectedCupcake?.id
                      return (
                        <button
                          key={cake.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setPickedProductId(cake.id)}
                          className={`rounded-xl border-2 px-3 py-1.5 text-xs font-extrabold transition ${
                            active
                              ? 'border-berry bg-berry text-cream shadow-soft'
                              : 'border-berry/15 bg-cream text-ink hover:border-berry/40 hover:bg-pink/35'
                          }`}
                        >
                          {cake.name}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-[11px] font-black uppercase tracking-wider text-berry">
                    2. Egg preference
                  </p>
                  <div
                    className="inline-flex gap-1 rounded-xl border border-berry/20 bg-cream p-1"
                    role="radiogroup"
                    aria-label="Reward egg preference"
                  >
                    {(['egg', 'eggless'] as const).map((choice) => {
                      const active = selectedEgg === choice
                      return (
                        <button
                          key={choice}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setPickedEgg(choice)}
                          className={`rounded-lg px-3 py-1 text-xs font-extrabold transition ${
                            active ? 'bg-berry text-cream shadow-soft' : 'text-ink/80 hover:bg-pink/40 hover:text-berry'
                          }`}
                        >
                          {choice === 'egg' ? 'With egg' : 'Eggless'}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {items.length > 0 ? (
                  <>
                    <Button type="button" onClick={handleAttachToOrder} className="!rounded-xl text-xs sm:text-sm">
                      <ShoppingBag size={14} className="mr-1.5" aria-hidden="true" />
                      {loyaltyReward ? 'Update Free Box in Cart (₹0)' : 'Add Free Box with Order (₹0)'}
                    </Button>
                    <Button type="button" variant="ghost" onClick={handleOrderSeparately} className="!rounded-xl text-xs sm:text-sm">
                      <Gift size={14} className="mr-1.5" aria-hidden="true" />
                      Order Separately
                    </Button>
                  </>
                ) : (
                  <>
                    <Button type="button" onClick={handleOrderSeparately} className="!rounded-xl text-xs sm:text-sm">
                      <Gift size={14} className="mr-1.5" aria-hidden="true" />
                      Order Separately Now
                    </Button>
                    <Button type="button" variant="ghost" onClick={handleAttachToOrder} className="!rounded-xl text-xs sm:text-sm">
                      <ShoppingBag size={14} className="mr-1.5" aria-hidden="true" />
                      {variant === 'cart' ? 'Attach to Cart (₹0)' : 'Save & Shop Cakes (₹0)'}
                    </Button>
                  </>
                )}

                {loyaltyReward && (
                  <button
                    type="button"
                    onClick={() => setLoyaltyReward(null)}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-berry/20 bg-cream px-3 text-xs font-bold text-berry transition hover:bg-pink/40"
                  >
                    <X size={13} aria-hidden="true" />
                    Remove from cart
                  </button>
                )}
              </div>

              <p className="flex items-start gap-2 rounded-xl border border-berry/15 bg-pink/35 px-3 py-2 text-[11px] font-semibold text-ink/85">
                <span className="mt-0.5 inline-flex shrink-0 items-center text-berry">
                  {loyalty.pickupEnabled ? <Store size={13} aria-hidden="true" /> : <Truck size={13} aria-hidden="true" />}
                </span>
                <span>
                  Order alongside another cake for <strong>no extra delivery fee</strong>, or order separately:{' '}
                  {loyalty.pickupEnabled ? (
                    <>
                      <strong>₹0 with Self-Pickup</strong> at Podanur, or{' '}
                      <strong>{inr(loyalty.deliveryFee)} Coimbatore delivery charge</strong>.
                    </>
                  ) : (
                    <>
                      <strong>{inr(loyalty.deliveryFee)} Coimbatore delivery charge</strong> applies for standalone Home Delivery.
                    </>
                  )}
                </span>
              </p>
            </>
          ) : (
            <p className="text-xs font-semibold text-ink/75">
              No active cupcake flavours are available right now — please check back soon.
            </p>
          )}
        </div>
      )}
    </Card>
  )
}
