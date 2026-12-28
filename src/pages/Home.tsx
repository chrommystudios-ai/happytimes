import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import ScallopEdge from '../components/ui/ScallopEdge'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import Wordmark, { LogoIcon } from '../components/ui/Wordmark'
import { useAuth } from '../features/auth/AuthContext'
import { useCart } from '../features/cart/CartContext'
import { inr } from '../features/menu/pricing'
import { useMenu } from '../features/menu/useMenu'
import { siteConfig } from '../lib/siteConfig'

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
  const { categories, products } = useMenu()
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
    siteConfig.address || siteConfig.phone || siteConfig.whatsapp || siteConfig.email || siteConfig.fssai,
  )

  return (
    <>
      {/* 1. HERO */}
      <StripedSection className="px-4 py-12 sm:py-16">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mx-auto inline-flex items-center justify-center rounded-full bg-cream p-4 shadow-soft">
            <LogoIcon className="h-14 w-14" />
          </div>
          <h1 className="mt-5">
            <Wordmark size="lg" />
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed sm:text-lg">
            Fresh, home-baked cakes and rich brownies made to order and delivered to your door across your schedule.
          </p>
          <p className="mt-3 text-xs font-bold uppercase tracking-wider text-berry">
            48h standard orders · 72h custom &amp; tiered · Cash on Delivery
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
              <strong>{siteConfig.name}</strong> is a home bakery crafting fresh cakes and brownies made strictly to
              order — never frozen or kept on shelves.
            </p>
            <p>
              Standard cakes require at least 48 hours&apos; notice, while custom-shaped, multi-tier, and reference-photo
              designs require 72 hours&apos; notice so every detail is baked and frosted fresh for your celebration.
            </p>
          </div>

          <dl className="mt-6 grid gap-3 sm:grid-cols-3">
            <div className="rounded-card bg-pink/60 p-4 text-center">
              <dt className="text-xs font-bold uppercase tracking-wider text-berry">Notice</dt>
              <dd className="mt-1 text-sm font-black text-ink">48h &amp; 72h Fresh Bake</dd>
            </div>
            <div className="rounded-card bg-pink/60 p-4 text-center">
              <dt className="text-xs font-bold uppercase tracking-wider text-berry">Customisation</dt>
              <dd className="mt-1 text-sm font-black text-ink">Egg, Eggless &amp; Tiers</dd>
            </div>
            <div className="rounded-card bg-pink/60 p-4 text-center">
              <dt className="text-xs font-bold uppercase tracking-wider text-berry">Payment</dt>
              <dd className="mt-1 text-sm font-black text-ink">Cash on Delivery (INR)</dd>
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
            Favourites from our kitchen — tap 1 kg or ½ kg to add straight to your cart.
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
                    <p className="pl-3.5 text-xs text-ink/65">{categoryName(p.category)}</p>
                  </div>
                  {([1, 0.5] as const).map((w) => (
                    <button
                      key={w}
                      type="button"
                      className="min-h-[44px] w-20 shrink-0 rounded-xl border border-berry/25 bg-pink/35 px-2 text-right font-bold text-berry transition hover:border-berry hover:bg-pink"
                      aria-label={`Add ${p.name} ${w === 1 ? '1 kg' : 'half kg'} for ${inr(w === 1 ? p.p1 : p.p05)}`}
                      onClick={() => {
                        add({
                          cakeId: p.id,
                          name: p.name,
                          weightKg: w,
                          unitPrice: w === 1 ? p.p1 : p.p05,
                          quantity: 1,
                        })
                        setAddedMsg(`Added ${p.name} (${w === 1 ? '1 kg' : '½ kg'}) to your cart`)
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
                {siteConfig.address && (
                  <div>
                    <dt className="font-bold text-berry">Kitchen / Service area</dt>
                    <dd className="mt-0.5 text-ink/85">{siteConfig.address}</dd>
                  </div>
                )}
                {siteConfig.phone && (
                  <div>
                    <dt className="font-bold text-berry">Phone</dt>
                    <dd className="mt-0.5">
                      <a href={`tel:${siteConfig.phone.replace(/\s+/g, '')}`} className="font-bold underline hover:text-berry">
                        {siteConfig.phone}
                      </a>
                    </dd>
                  </div>
                )}
                {siteConfig.whatsapp && (
                  <div>
                    <dt className="font-bold text-berry">WhatsApp</dt>
                    <dd className="mt-0.5">
                      <a
                        href={`https://wa.me/${siteConfig.whatsapp.replace(/\D/g, '')}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-bold underline hover:text-berry"
                      >
                        {siteConfig.whatsapp}
                      </a>
                    </dd>
                  </div>
                )}
                {siteConfig.email && (
                  <div>
                    <dt className="font-bold text-berry">Email</dt>
                    <dd className="mt-0.5">
                      <a href={`mailto:${siteConfig.email}`} className="font-bold underline hover:text-berry">
                        {siteConfig.email}
                      </a>
                    </dd>
                  </div>
                )}
                {siteConfig.fssai && (
                  <div>
                    <dt className="font-bold text-berry">FSSAI License</dt>
                    <dd className="mt-0.5">{siteConfig.fssai}</dd>
                  </div>
                )}
              </dl>
            ) : (
              <p className="text-center text-ink/80">
                Official bakery contact details (address, phone, WhatsApp, email, and FSSAI number) will be published here
                by the owner soon.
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
