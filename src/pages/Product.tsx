import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Button, { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import { useCart } from '../features/cart/CartContext'
import { deliveryFeeBounds, useDeliveryZones } from '../features/checkout/useDeliveryZones'
import { useMenu } from '../features/menu/useMenu'
import { basePrice, inr, weightLabel, weightsFor, type Weight } from '../features/menu/pricing'

export default function Product() {
  const { slug } = useParams<{ slug: string }>()
  const { categories, products, settings } = useMenu()
  const { zones } = useDeliveryZones()
  const feeRange = deliveryFeeBounds(zones, settings.deliveryFee)
  const { add } = useCart()
  const nav = useNavigate()

  const product = products.find((p) => p.slug === slug)
  const [weight, setWeight] = useState<Weight>(1)
  const [egg, setEgg] = useState<'egg' | 'eggless'>('egg')
  const [added, setAdded] = useState('')

  if (!product) {
    return (
      <StripedSection className="min-h-[60vh] px-4 py-10">
        <div className="mx-auto max-w-xl">
          <SectionTitle as="h1">Product not found</SectionTitle>
          <Card className="mt-6 text-center">
            <p>We couldn&apos;t find that item on the current menu.</p>
            <ButtonLink to="/menu" className="mt-4">
              Browse menu
            </ButtonLink>
          </Card>
        </div>
      </StripedSection>
    )
  }

  const category = categories.find((c) => c.slug === product.category)
  const allowedWeights = weightsFor(product)
  const activeWeight: Weight = allowedWeights.includes(weight) ? weight : 1
  const eggExtra = egg === 'eggless' ? settings.egglessSurcharge : 0
  const price = basePrice(product, activeWeight) + eggExtra

  return (
    <StripedSection className="min-h-[65vh] px-4 py-8">
      <div className="mx-auto max-w-2xl">
        <Link to="/menu" className="text-sm font-bold text-berry underline">
          ← Back to menu
        </Link>

        <Card className="mt-4 grid gap-5">
          <div>
            {category && (
              <p className="text-xs font-bold uppercase tracking-wider text-berry">{category.name}</p>
            )}
            <h1 className="mt-1 text-3xl font-black text-coral">{product.name}</h1>
            <p className="mt-2 text-sm text-ink/80">
              {product.description ||
                (product.kind === 'cupcake'
                  ? 'Freshly baked to order in Box of 6 and Box of 12 batches.'
                  : product.kind === 'brownie'
                    ? 'Freshly baked to order in ½ kg and 1 kg batches.'
                    : 'Freshly home-baked to order. Available in ½ kg, 1 kg, 1.5 kg, and 2 kg.')}
            </p>
          </div>

          <div>
            <p className="mb-2 text-sm font-bold">
              {product.kind === 'cupcake' ? 'Choose box size' : 'Choose weight'}
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label={product.kind === 'cupcake' ? 'Box size' : 'Weight'}>
              {allowedWeights.map((w) => (
                <button
                  key={w}
                  type="button"
                  role="radio"
                  aria-checked={w === activeWeight}
                  onClick={() => setWeight(w)}
                  className={`min-h-[44px] rounded-xl border-2 px-3 py-2 text-sm font-bold ${
                    w === activeWeight ? 'border-berry bg-pink text-berry' : 'border-ink/20 bg-white text-ink'
                  }`}
                >
                  {weightLabel(w, product.kind)} · {inr(basePrice(product, w))}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-bold">Dietary preference</p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Egg or eggless">
              {(['egg', 'eggless'] as const).map((choice) => (
                <button
                  key={choice}
                  type="button"
                  role="radio"
                  aria-checked={egg === choice}
                  onClick={() => setEgg(choice)}
                  className={`min-h-[44px] rounded-full border-2 px-4 text-sm font-bold ${
                    egg === choice ? 'border-berry bg-pink text-berry' : 'border-ink/20 bg-white text-ink'
                  }`}
                >
                  {choice === 'egg'
                    ? 'With egg'
                    : settings.egglessSurcharge > 0
                      ? `Eggless (+${inr(settings.egglessSurcharge)})`
                      : 'Eggless (Included)'}
                </button>
              ))}
            </div>
          </div>

          {added && (
            <p role="status" className="rounded-xl bg-pink p-3 text-sm font-bold text-berry">
              {added}
            </p>
          )}

          <div className="flex flex-wrap gap-3 border-t border-ink/15 pt-4">
            <Button
              type="button"
              onClick={() => {
                add({
                  cakeId: product.id,
                  name: product.name,
                  kind: product.kind,
                  weightKg: activeWeight,
                  unitPrice: price,
                  quantity: 1,
                  egg,
                })
                setAdded(`Added ${product.name} (${weightLabel(activeWeight, product.kind)}) to your cart.`)
              }}
            >
              Add to cart · {inr(price)}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => nav('/builder')}
            >
              Customise in builder
            </Button>
            <ButtonLink to="/cart" variant="ghost">
              View cart
            </ButtonLink>
          </div>
          <p className="text-xs text-ink/75">
            Cash on Delivery · Coimbatore delivery from {inr(feeRange.min)} (free Self-Pickup) · Min {settings.standardLeadHours}h
            notice ({settings.customLeadHours}h custom/tiered).
          </p>
        </Card>
      </div>
    </StripedSection>
  )
}
