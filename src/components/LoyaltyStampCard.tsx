import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Award, Check, Gift, ShoppingBag, Sparkles, Store, Truck, X } from 'lucide-react'
import Button from './ui/Button'
import Card from './ui/Card'
import { useAuth } from '../features/auth/AuthContext'
import { useCart } from '../features/cart/CartContext'
import { useLoyalty } from '../features/loyalty/useLoyalty'
import { inr } from '../features/menu/pricing'
import { useMenu } from '../features/menu/useMenu'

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

  if (loyalty.loading && loyalty.stampsEarned === 0) {
    return (
      <Card className={`animate-pulse border border-berry/15 bg-cream/95 ${className}`} aria-busy="true">
        <div className="flex items-center justify-between gap-3">
          <div className="h-5 w-44 rounded-full bg-pink/60" />
          <div className="h-6 w-24 rounded-full bg-pink/60" />
        </div>
        <div className="mt-4 grid grid-cols-6 gap-2 sm:gap-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="mx-auto aspect-square w-full max-w-[48px] rounded-full bg-pink/55" />
          ))}
        </div>
        <div className="mt-4 h-4 w-64 rounded-full bg-pink/50" />
      </Card>
    )
  }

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
      className={`relative overflow-hidden border-2 border-berry/20 bg-gradient-to-br from-cream via-cream to-pink/35 text-left ${className}`}
      aria-label="Customer Loyalty Stamp Card"
    >
      {/* Card header: Customer Name + Live Stamp Counter */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-berry">
            <Award size={13} aria-hidden="true" />
            Happy Times Stamp Card
          </p>
          <h2 className="mt-0.5 text-lg font-black tracking-tight text-ink sm:text-xl">
            {customerName}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-pill bg-berry px-3 py-1 text-xs font-extrabold text-cream shadow-soft">
            {filled} / {target} stamped
          </span>
          {bonusCarryover > 0 && (
            <span className="rounded-pill bg-[#E6F4ED] px-2.5 py-1 text-[11px] font-extrabold text-[#1D6B4A]">
              +{bonusCarryover} toward next box
            </span>
          )}
        </div>
      </div>

      {/* Six Stamp Circles */}
      <div
        className="mt-4 grid grid-cols-6 gap-2 sm:gap-3"
        role="img"
        aria-label={`${filled} of ${target} order stamps collected`}
      >
        {Array.from({ length: target }).map((_, idx) => {
          const isStamped = idx < filled
          const isRewardSlot = idx === target - 1
          return (
            <div key={idx} className="flex flex-col items-center gap-1">
              <motion.div
                initial={false}
                animate={isStamped ? { scale: [0.92, 1.06, 1] } : { scale: 1 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className={`relative grid aspect-square w-full max-w-[52px] place-items-center rounded-full border-2 transition-colors ${
                  isStamped
                    ? 'border-berry bg-berry text-cream shadow-soft'
                    : isRewardSlot
                      ? 'border-dashed border-berry/50 bg-pink/45 text-berry'
                      : 'border-dashed border-berry/30 bg-white/80 text-berry/65'
                }`}
              >
                {isStamped ? (
                  <Check size={20} strokeWidth={3} aria-hidden="true" />
                ) : isRewardSlot ? (
                  <Gift size={18} aria-hidden="true" />
                ) : (
                  <span className="text-xs font-black sm:text-sm">{idx + 1}</span>
                )}
              </motion.div>
              <span className="text-[10px] font-bold text-ink/65">
                {isRewardSlot ? 'Free 6' : `#${idx + 1}`}
              </span>
            </div>
          )
        })}
      </div>

      {/* Progress Text OR Unlocked Reward Picker */}
      {!loyalty.canClaim ? (
        <div className="mt-4 rounded-2xl border border-ink/10 bg-white/85 px-3.5 py-2.5 text-xs sm:text-sm">
          <p className="font-black text-berry">
            Get a free Box of 6 Cupcakes in {loyalty.ordersRemaining} more confirmed{' '}
            {loyalty.ordersRemaining === 1 ? 'order' : 'orders'}
          </p>
          <p className="mt-0.5 text-xs text-ink/75">
            {loyalty.pendingOrders > 0
              ? `You have ${loyalty.pendingOrders} placed ${loyalty.pendingOrders === 1 ? 'order' : 'orders'} awaiting confirmation — a circle fills as soon as your order is confirmed.`
              : 'Every confirmed order marks 1 circle automatically. Once all 6 circles fill, choose your free cupcake box!'}
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-3 rounded-2xl border-2 border-berry/30 bg-white p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="inline-flex items-center gap-1.5 text-sm font-black text-[#1D6B4A]">
              <Sparkles size={15} aria-hidden="true" />
              Reward unlocked: Free Box of 6 Cupcakes!
              {loyalty.unlockedBoxes > 1 ? ` (${loyalty.unlockedBoxes} boxes ready)` : ''}
            </p>
            {loyaltyReward && (
              <span className="inline-flex items-center gap-1 rounded-pill bg-[#E6F4ED] px-2.5 py-1 text-[11px] font-black text-[#1D6B4A]">
                <Check size={12} aria-hidden="true" />
                In Cart: {loyaltyReward.productName}
              </span>
            )}
          </div>

          {cupcakes.length > 0 ? (
            <>
              <div className="space-y-2">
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
                          className={`rounded-pill border px-3 py-1.5 text-xs font-extrabold transition ${
                            active
                              ? 'border-berry bg-berry text-cream shadow-soft'
                              : 'border-ink/15 bg-pink/25 text-ink hover:bg-pink/55'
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
                  <div className="inline-flex rounded-pill border border-ink/15 bg-pink/25 p-0.5" role="radiogroup" aria-label="Reward egg preference">
                    {(['egg', 'eggless'] as const).map((choice) => {
                      const active = selectedEgg === choice
                      return (
                        <button
                          key={choice}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setPickedEgg(choice)}
                          className={`rounded-pill px-3 py-1 text-xs font-extrabold transition ${
                            active ? 'bg-berry text-cream shadow-soft' : 'text-ink/80 hover:text-ink'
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
                    <Button type="button" onClick={handleAttachToOrder} className="text-xs sm:text-sm">
                      <ShoppingBag size={14} className="mr-1.5" aria-hidden="true" />
                      {loyaltyReward ? 'Update Free Box in Cart (₹0)' : 'Add Free Box with Order (₹0)'}
                    </Button>
                    <Button type="button" variant="ghost" onClick={handleOrderSeparately} className="text-xs sm:text-sm">
                      <Gift size={14} className="mr-1.5" aria-hidden="true" />
                      Order Separately
                    </Button>
                  </>
                ) : (
                  <>
                    <Button type="button" onClick={handleOrderSeparately} className="text-xs sm:text-sm">
                      <Gift size={14} className="mr-1.5" aria-hidden="true" />
                      Order Separately Now
                    </Button>
                    <Button type="button" variant="ghost" onClick={handleAttachToOrder} className="text-xs sm:text-sm">
                      <ShoppingBag size={14} className="mr-1.5" aria-hidden="true" />
                      {variant === 'cart' ? 'Attach to Cart (₹0)' : 'Save & Shop Cakes (₹0)'}
                    </Button>
                  </>
                )}

                {loyaltyReward && (
                  <button
                    type="button"
                    onClick={() => setLoyaltyReward(null)}
                    className="inline-flex h-8 items-center gap-1 rounded-pill border border-ink/15 px-3 text-xs font-bold text-ink/75 transition hover:bg-pink/35 hover:text-berry"
                  >
                    <X size={13} aria-hidden="true" />
                    Remove from cart
                  </button>
                )}
              </div>

              <p className="flex items-start gap-1.5 rounded-xl bg-pink/30 px-3 py-2 text-[11px] font-semibold text-ink/80">
                <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 text-berry">
                  {loyalty.pickupEnabled ? <Store size={12} aria-hidden="true" /> : <Truck size={12} aria-hidden="true" />}
                </span>
                <span>
                  Order alongside another cake for <strong>no extra delivery fee</strong>, or order separately:{' '}
                  {loyalty.pickupEnabled ? (
                    <>
                      <strong>₹0 total with Self-Pickup</strong> at Podanur, or{' '}
                      <strong>{inr(loyalty.deliveryFee)} delivery charge</strong> for Home Delivery.
                    </>
                  ) : (
                    <>
                      <strong>{inr(loyalty.deliveryFee)} delivery charge</strong> applies for standalone Home Delivery.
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
