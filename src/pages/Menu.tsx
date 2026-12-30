import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { LayoutGroup, motion } from 'framer-motion'
import { Check, Plus, Search, ShoppingBag, Sparkles } from 'lucide-react'
import { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import { useCart } from '../features/cart/CartContext'
import { deliveryFeeBounds, useDeliveryZones } from '../features/checkout/useDeliveryZones'
import { inr, weightLabel } from '../features/menu/pricing'
import { useMenu } from '../features/menu/useMenu'

const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1]

export default function Menu() {
  const { categories, products, settings } = useMenu()
  const { zones } = useDeliveryZones()
  const feeRange = deliveryFeeBounds(zones, settings.deliveryFee)
  const { add, count } = useCart()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('all')
  const [justAddedKey, setJustAddedKey] = useState('')
  const timerRef = useRef<number | null>(null)

  const shown = useMemo(
    () =>
      categories
        .filter((c) => cat === 'all' || c.slug === cat)
        .map((c) => ({
          c,
          items: products.filter(
            (p) => p.category === c.slug && p.name.toLowerCase().includes(q.trim().toLowerCase()),
          ),
        }))
        .filter((g) => g.items.length),
    [categories, products, q, cat],
  )

  function handleQuickAdd(p: (typeof products)[number], w: 1 | 0.5) {
    const price = w === 1 ? p.p1 : p.p05
    add({ cakeId: p.id, name: p.name, kind: p.kind, weightKg: w, unitPrice: price, quantity: 1 })
    const key = `${p.id}:${w}`
    setJustAddedKey(key)
    if (timerRef.current) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => setJustAddedKey(''), 950)
  }

  return (
    <StripedSection className="flex-1 px-4 py-8">
      <div className="mx-auto w-full min-w-0 max-w-3xl">
        <SectionTitle as="h1">Our menu</SectionTitle>

        {/* Search & Category Filter */}
        <div className="mt-6 grid gap-3">
          <label className="relative block">
            <span className="sr-only">Search the menu</span>
            <Search
              size={16}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-berry/60"
              aria-hidden="true"
            />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search cakes, brownies, and cupcakes…"
              className="min-h-[46px] w-full rounded-full border border-berry/15 bg-cream pl-11 pr-5 text-sm shadow-soft focus:border-berry focus:outline-none"
            />
          </label>

          <LayoutGroup id="menu-cats">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by category">
              {[{ slug: 'all', name: 'All' }, ...categories].map((c) => {
                const active = cat === c.slug
                return (
                  <button
                    type="button"
                    key={c.slug}
                    aria-pressed={active}
                    onClick={() => setCat(c.slug)}
                    className={`relative min-h-[40px] rounded-full px-4 text-xs font-bold transition-colors sm:text-sm ${
                      active ? 'text-white' : 'bg-cream text-berry shadow-soft hover:bg-pink'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="menu-cat-pill"
                        transition={{ duration: 0.35, ease: EXPO }}
                        className="absolute inset-0 rounded-full bg-berry shadow-soft"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{c.name}</span>
                  </button>
                )
              })}
            </div>
          </LayoutGroup>
        </div>

        {shown.length === 0 ? (
          <Card className="mt-6 text-center">
            <p className="text-sm font-bold text-ink/70">Nothing matches your search.</p>
          </Card>
        ) : (
          <div className="mt-6 grid gap-6">
            {shown.map(({ c, items }) => (
              <section
                key={c.slug}
                className="w-full min-w-0 overflow-hidden rounded-[24px] border border-berry/10 bg-cream p-3.5 shadow-soft sm:p-5"
                aria-labelledby={`h-${c.slug}`}
              >
                <div className="flex items-center justify-between gap-2 border-b border-ink/10 pb-3 pt-0.5">
                  <h2
                    id={`h-${c.slug}`}
                    className="min-w-0 pt-1.5 font-script text-2xl leading-[1.45] text-coral sm:text-3xl sm:leading-[1.45]"
                  >
                    {c.name}
                  </h2>
                  <span className="shrink-0 rounded-full bg-pink/70 px-3 py-0.5 text-xs font-bold text-berry">
                    {items.length} item{items.length === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="mt-3 flex items-center gap-1.5 px-1 pb-1.5 text-[11px] font-black uppercase tracking-wider text-ink/75 sm:gap-2 sm:px-2">
                  <span className="min-w-0 flex-1">Flavour</span>
                  <span className="w-[74px] shrink-0 text-center sm:w-[88px]">{weightLabel(1, c.kind)}</span>
                  <span className="w-[74px] shrink-0 text-center sm:w-[88px]">{weightLabel(0.5, c.kind)}</span>
                </div>

                <ul className="divide-y divide-ink/10">
                  {items.map((p) => (
                    <li
                      key={p.id}
                      className="flex items-center gap-1.5 rounded-2xl px-1 py-2 transition hover:bg-pink/25 sm:gap-2 sm:px-2"
                    >
                      <Link
                        to={`/product/${p.slug}`}
                        className="min-w-0 flex-1 pr-1 hover:text-berry"
                      >
                        <span className="block truncate text-sm font-bold text-ink hover:text-berry hover:underline sm:text-base">
                          {p.name}
                        </span>
                        {p.description && (
                          <span className="mt-0.5 block truncate text-[11px] text-ink/75 sm:text-xs">{p.description}</span>
                        )}
                      </Link>

                      {([1, 0.5] as const).map((w) => {
                        const price = w === 1 ? p.p1 : p.p05
                        const btnKey = `${p.id}:${w}`
                        const isAdded = justAddedKey === btnKey
                        return (
                          <button
                            type="button"
                            key={w}
                            className={`flex min-h-[40px] w-[74px] shrink-0 items-center justify-center gap-1 rounded-xl border px-1 text-xs font-black transition-[transform,background-color,border-color,color] duration-150 ease-out active:scale-95 sm:min-h-[42px] sm:w-[88px] sm:text-sm ${
                              isAdded
                                ? 'border-berry bg-berry text-white shadow-soft'
                                : 'border-berry/25 bg-pink/35 text-berry hover:border-berry hover:bg-pink'
                            }`}
                            aria-label={`Add ${p.name} ${weightLabel(w, c.kind)} for ${inr(price)}`}
                            onClick={() => handleQuickAdd(p, w)}
                          >
                            {isAdded ? (
                              <span className="cb-cart-pop inline-flex items-center gap-1 text-white">
                                <Check size={13} strokeWidth={3} aria-hidden="true" /> Added
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5">
                                <Plus size={11} className="opacity-70" aria-hidden="true" />
                                {inr(price)}
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <ButtonLink to="/builder">
            <Sparkles size={15} className="mr-1.5" aria-hidden="true" />
            Build a custom cake
          </ButtonLink>
          <ButtonLink to="/cart" variant="ghost">
            <ShoppingBag size={15} className="mr-1.5" aria-hidden="true" />
            View cart{count > 0 ? ` (${count})` : ''}
          </ButtonLink>
        </div>
        <p className="mt-4 text-center text-xs font-medium text-ink/75">
          Tap any price pill to add directly to your cart · Cash on Delivery · Coimbatore delivery from {inr(feeRange.min)} by distance
        </p>
      </div>
    </StripedSection>
  )
}
