import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import LoyaltyStampCard from '../components/LoyaltyStampCard'
import { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import ScallopEdge from '../components/ui/ScallopEdge'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import Wordmark from '../components/ui/Wordmark'
import { useAuth } from '../features/auth/AuthContext'
import { useCart } from '../features/cart/CartContext'
import { inr, weightLabel } from '../features/menu/pricing'
import { useMenu } from '../features/menu/useMenu'
import { deliveryFeeBounds, useDeliveryZones } from '../features/checkout/useDeliveryZones'
import { useBusinessDetails } from '../lib/siteConfig'

const MOST_ORDERED_SLUGS = [
  'choco-truffle',
  'nutella-choco-cake',
  'triple-chocolate-cake',
  'red-velvet',
  'nutella-brownie',
  'classic-brownie',
]

export default function Home() {
  const { isAdmin } = useAuth()
  const { categories, products, settings } = useMenu()
  const { zones } = useDeliveryZones()
  const feeRange = deliveryFeeBounds(zones, settings.deliveryFee)
  const business = useBusinessDetails()
  const { add } = useCart()
  const [addedMsg, setAddedMsg] = useState('')

  const mostOrdered = useMemo(() => {
    const picked = MOST_ORDERED_SLUGS.map((slug) => products.find((p) => p.slug === slug)).filter(
      (p): p is NonNullable<typeof p> => Boolean(p),
    )
    if (picked.length >= 6) return picked.slice(0, 6)
    const pickedIds = new Set(picked.map((p) => p.id))
    return [...picked, ...products.filter((p) => !pickedIds.has(p.id))].slice(0, 6)
  }, [products])

  const categoryName = (slug: string) => categories.find((c) => c.slug === slug)?.name ?? ''
  const hasContactDetails = Boolean(
    business.address || business.phone || business.whatsapp || business.email || business.fssai,
  )

  return (
    <>
      {/* 1. HERO */}
      <StripedSection className="px-4 py-12 sm:py-16">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mx-auto inline-flex items-center justify-center rounded-full bg-cream p-3 shadow-soft sm:p-4">
            <img src="/logo.png" alt="Happy Times Bakes logo" className="h-20 w-20 object-contain sm:h-24 sm:w-24" />
          </div>
          <h1 className="mt-5">
            <Wordmark size="lg" />
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed sm:text-lg">
            Made-to-order home-baked cakes, brownies, and cupcakes delivered across Coimbatore on your chosen date.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs font-extrabold text-berry">
            <span className="rounded-pill bg-cream/90 px-3.5 py-1.5 shadow-soft">5 years of baking</span>
            <span className="rounded-pill bg-cream/90 px-3.5 py-1.5 shadow-soft">2,000+ happy customers</span>
          </div>
          <p className="mt-3 text-xs font-bold uppercase tracking-wider text-berry">
            {settings.standardLeadHours}h standard orders · {settings.customLeadHours}h custom &amp; tiered · Cash on Delivery (Coimbatore delivery from {inr(feeRange.min)})
          </p>

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            {isAdmin && <ButtonLink to="/admin">Open Admin Dashboard</ButtonLink>}
            <ButtonLink to="/menu" variant={isAdmin ? 'ghost' : 'primary'}>
              See the menu
            </ButtonLink>
            <ButtonLink to="/builder" variant="ghost">
              Build your cake
            </ButtonLink>
          </div>
          <div className="mt-8">
            <LoyaltyStampCard />
          </div>
        </div>
      </StripedSection>

      {/* 2. ABOUT */}
      <div className="stripes">
        <ScallopEdge className="text-cream" flip />
      </div>
      <section aria-labelledby="home-about-heading" className="bg-cream">
        <div className="mx-auto max-w-3xl px-4 py-10 sm:py-12">
          <SectionTitle as="h2">
            <span id="home-about-heading">About Happy Times</span>
          </SectionTitle>
          <div className="mt-6 space-y-3 text-center text-sm leading-relaxed sm:text-base">
            <p>
              <strong>{business.name}</strong> is a home bakery celebrating <strong>5 years</strong> of preparing cakes,
              brownies, and cupcakes to order from scratch for more than <strong>2,000+ happy customers</strong>.
            </p>
            <p>
              Standard cakes and cupcakes require at least {settings.standardLeadHours} hours&apos; notice, while
              custom-shaped, multi-tier, and reference-photo designs require {settings.customLeadHours} hours&apos; notice
              so every bake arrives fresh for your celebration date.
            </p>
          </div>

          <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-card bg-pink/60 p-4 text-center">
              <dt className="text-xs font-bold uppercase tracking-wider text-berry">Experience</dt>
              <dd className="mt-1 text-base font-black text-ink">5 years</dd>
            </div>
            <div className="rounded-card bg-pink/60 p-4 text-center">
              <dt className="text-xs font-bold uppercase tracking-wider text-berry">Customers</dt>
              <dd className="mt-1 text-base font-black text-ink">2,000+ happy</dd>
            </div>
            <div className="rounded-card bg-pink/60 p-4 text-center">
              <dt className="text-xs font-bold uppercase tracking-wider text-berry">Fresh Bake</dt>
              <dd className="mt-1 text-sm font-black text-ink">48h &amp; 72h Notice</dd>
            </div>
            <div className="rounded-card bg-pink/60 p-4 text-center">
              <dt className="text-xs font-bold uppercase tracking-wider text-berry">Customisation</dt>
              <dd className="mt-1 text-sm font-black text-ink">Egg, Eggless &amp; COD</dd>
            </div>
          </dl>
        </div>
      </section>
      <div className="stripes">
        <ScallopEdge />
      </div>

      {/* 3. MOST ORDERED */}
      <StripedSection aria-labelledby="home-most-ordered-heading" className="px-4 py-12">
        <div className="mx-auto max-w-3xl">
          <SectionTitle as="h2">
            <span id="home-most-ordered-heading">Most ordered</span>
          </SectionTitle>
          <p className="mt-3 text-center text-sm text-ink/80">
            Popular menu items — tap 1 kg or ½ kg to add straight to your cart.
          </p>

          <p role="status" className="mt-2 min-h-6 text-center text-sm font-bold text-berry">
            {addedMsg}
          </p>

          <Card className="mt-3">
            <div className="flex items-center gap-1.5 border-b border-ink/70 pb-1.5 text-xs font-bold uppercase tracking-wider">
              <span className="flex-1">Flavour</span>
              <span className="w-20 text-right">Per KG</span>
              <span className="w-20 text-right">Half KG</span>
            </div>
            <ul>
              {mostOrdered.map((p) => (
                <li key={p.id} className="flex items-center gap-1.5 border-b border-ink/15 py-2 last:border-b-0">
                  <div className="min-w-0 flex-1 pr-1">
                    <Link
                      to={`/product/${p.slug}`}
                      className="inline-flex items-baseline gap-1.5 font-bold text-ink hover:text-berry hover:underline"
                    >
                      <span aria-hidden="true" className="text-berry">•</span>
                      <span>{p.name}</span>
                    </Link>
                    <p className="pl-3.5 text-xs text-ink/75">{categoryName(p.category)}</p>
                  </div>
                  {([1, 0.5] as const).map((w) => (
                    <button
                      key={w}
                      type="button"
                      className="min-h-[44px] w-20 shrink-0 rounded-xl border border-berry/25 bg-pink/35 px-2 text-right font-bold text-berry transition-[transform,background-color,border-color] duration-150 ease-out hover:border-berry hover:bg-pink active:scale-95"
                      aria-label={`Add ${p.name} ${weightLabel(w, p.kind)} for ${inr(w === 1 ? p.p1 : p.p05)}`}
                      onClick={() => {
                        add({
                          cakeId: p.id,
                          name: p.name,
                          kind: p.kind,
                          weightKg: w,
                          unitPrice: w === 1 ? p.p1 : p.p05,
                          quantity: 1,
                        })
                        setAddedMsg(`Added ${p.name} (${weightLabel(w, p.kind)}) to your cart`)
                      }}
                    >
                      {inr(w === 1 ? p.p1 : p.p05)}
                    </button>
                  ))}
                </li>
              ))}
            </ul>
          </Card>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <ButtonLink to="/menu">View full menu</ButtonLink>
            <ButtonLink to="/builder" variant="ghost">
              Customise your cake
            </ButtonLink>
          </div>
        </div>
      </StripedSection>

      {/* 4. CONTACT */}
      <StripedSection aria-labelledby="home-contact-heading" className="px-4 pb-12 pt-4">
        <div className="mx-auto max-w-3xl">
          <SectionTitle as="h2">
            <span id="home-contact-heading">Contact us</span>
          </SectionTitle>
          <Card className="mt-6 text-sm">
            {hasContactDetails ? (
              <dl className="grid gap-4 sm:grid-cols-2">
                {business.address && (
                  <div>
                    <dt className="font-bold text-berry">Kitchen / Service area</dt>
                    <dd className="mt-0.5 text-ink/85">{business.address}</dd>
                  </div>
                )}
                {business.phone && (
                  <div>
                    <dt className="font-bold text-berry">Phone</dt>
                    <dd className="mt-0.5">
                      <a href={`tel:${business.phone.replace(/\s+/g, '')}`} className="font-bold underline hover:text-berry">
                        {business.phone}
                      </a>
                    </dd>
                  </div>
                )}
                {business.whatsapp && (
                  <div>
                    <dt className="font-bold text-berry">WhatsApp</dt>
                    <dd className="mt-0.5">
                      <a
                        href={`https://wa.me/${business.whatsapp.replace(/\D/g, '')}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-bold underline hover:text-berry"
                      >
                        {business.whatsapp}
                      </a>
                    </dd>
                  </div>
                )}
                {business.email && (
                  <div>
                    <dt className="font-bold text-berry">Email</dt>
                    <dd className="mt-0.5">
                      <a href={`mailto:${business.email}`} className="font-bold underline hover:text-berry">
                        {business.email}
                      </a>
                    </dd>
                  </div>
                )}
                {business.fssai && (
                  <div>
                    <dt className="font-bold text-berry">FSSAI License</dt>
                    <dd className="mt-0.5">{business.fssai}</dd>
                  </div>
                )}
              </dl>
            ) : (
              <p className="text-center text-ink/80">
                Owner contact details (address, phone, WhatsApp, email, and FSSAI number) can be published in Admin
                Settings and will appear here once configured.
              </p>
            )}

            <div className="mt-5 flex flex-wrap justify-center gap-3 border-t border-ink/15 pt-4">
              <ButtonLink to="/builder">Ask with custom cake order</ButtonLink>
              <ButtonLink to="/account/orders" variant="ghost">
                Track an order
              </ButtonLink>
            </div>
          </Card>
        </div>
      </StripedSection>
    </>
  )
}
