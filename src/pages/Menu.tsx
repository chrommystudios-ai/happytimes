import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import { ButtonLink } from '../components/ui/Button'
import { useCart } from '../features/cart/CartContext'
import { useMenu } from '../features/menu/useMenu'
import { inr } from '../features/menu/pricing'

export default function Menu() {
  const { categories, products } = useMenu()
  const { add } = useCart()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('all')
  const [added, setAdded] = useState('')

  const shown = useMemo(
    () =>
      categories
        .filter((c) => cat === 'all' || c.slug === cat)
        .map((c) => ({
          c,
          items: products.filter((p) => p.category === c.slug && p.name.toLowerCase().includes(q.trim().toLowerCase())),
        }))
        .filter((g) => g.items.length),
    [categories, products, q, cat],
  )

  const chip = (active: boolean) =>
    `min-h-[44px] rounded-full px-4 text-sm font-bold ${active ? 'bg-berry text-white' : 'bg-cream text-berry'}`

  return (
    <StripedSection className="flex-1 px-4 py-8">
      <div className="mx-auto max-w-3xl">
        <SectionTitle as="h1">Our menu</SectionTitle>

        <label className="mt-6 block">
          <span className="sr-only">Search the menu</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search cakes and brownies"
            className="min-h-[44px] w-full rounded-full border border-ink/30 bg-cream px-5"
          />
        </label>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filter by category">
          <button type="button" className={chip(cat === 'all')} aria-pressed={cat === 'all'} onClick={() => setCat('all')}>
            All
          </button>
          {categories.map((c) => (
            <button
              type="button"
              key={c.slug}
              className={chip(cat === c.slug)}
              aria-pressed={cat === c.slug}
              onClick={() => setCat(c.slug)}
            >
              {c.name}
            </button>
          ))}
        </div>
        <p role="status" className="mt-3 min-h-6 text-sm font-bold text-berry">{added}</p>

        {shown.length === 0 && <p className="mt-6 text-center">Nothing matches your search.</p>}

        {shown.map(({ c, items }) => (
          <section key={c.slug} className="mt-8 rounded-card bg-cream p-5 shadow-soft" aria-labelledby={`h-${c.slug}`}>
            <h2 id={`h-${c.slug}`} className="text-center font-script text-3xl text-coral">{c.name}</h2>
            <div className="mt-3 flex items-center gap-1.5 border-b border-ink/70 pb-1.5 text-xs font-bold uppercase tracking-wider">
              <span className="flex-1">Flavour</span>
              <span className="w-20 text-right">Per KG</span>
              <span className="w-20 text-right">Half KG</span>
            </div>
            <ul>
              {items.map((p) => (
                <li key={p.id} className="flex items-center gap-1.5 border-b border-ink/15 py-1.5 last:border-b-0">
                  <Link
                    to={`/product/${p.slug}`}
                    className="flex min-w-0 flex-1 items-baseline gap-1.5 pr-1 hover:text-berry hover:underline"
                  >
                    <span aria-hidden="true" className="text-berry">•</span>
                    <span>{p.name}</span>
                  </Link>
                  {([1, 0.5] as const).map((w) => (
                    <button
                      type="button"
                      key={w}
                      className="min-h-[44px] w-20 shrink-0 rounded-xl border border-berry/25 bg-pink/35 px-2 text-right font-bold text-berry transition hover:border-berry hover:bg-pink"
                      aria-label={`Add ${p.name} ${w === 1 ? '1 kg' : 'half kg'} for ${inr(w === 1 ? p.p1 : p.p05)}`}
                      onClick={() => {
                        add({ cakeId: p.id, name: p.name, weightKg: w, unitPrice: w === 1 ? p.p1 : p.p05, quantity: 1 })
                        setAdded(`Added ${p.name} (${w === 1 ? '1 kg' : '½ kg'}) to your cart`)
                      }}
                    >
                      {inr(w === 1 ? p.p1 : p.p05)}
                    </button>
                  ))}
                </li>
              ))}
            </ul>
          </section>
        ))}

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <ButtonLink to="/builder">Build a custom cake</ButtonLink>
          <ButtonLink to="/cart" variant="ghost">View cart</ButtonLink>
        </div>
        <p className="mt-4 text-center text-xs">Tap a price pill to add that size. Cash on Delivery.</p>
      </div>
    </StripedSection>
  )
}
