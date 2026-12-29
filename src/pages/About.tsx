import { Link } from 'react-router-dom'
import { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import { useBusinessDetails } from '../lib/siteConfig'

export default function About() {
  const business = useBusinessDetails()

  return (
    <StripedSection className="min-h-[65vh] px-4 py-8">
      <div className="mx-auto w-full min-w-0 max-w-2xl">
        <SectionTitle as="h1">About {business.name}</SectionTitle>
        <Card className="mt-6 space-y-4 text-sm leading-relaxed text-ink">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-pink/45 p-3.5 text-center">
              <p className="text-lg font-black text-berry sm:text-xl">5 years</p>
              <p className="text-xs font-bold text-ink/80">Fresh home baking</p>
            </div>
            <div className="rounded-2xl bg-pink/45 p-3.5 text-center">
              <p className="text-lg font-black text-berry sm:text-xl">2,000+</p>
              <p className="text-xs font-bold text-ink/80">Happy customers</p>
            </div>
          </div>
          <p>
            <strong>{business.name}</strong> is a home bakery celebrating <strong>5 years</strong> of preparing made-to-order
            cakes, brownies, and cupcakes for <strong>2,000+ happy customers</strong> without keeping finished bakes in
            cold display storage.
          </p>
          <p>
            Standard cakes and cupcakes require at least 48 hours&apos; notice, and tiered or custom-design cakes require
            72 hours&apos; notice so each order is baked, layered, and decorated to your schedule.
          </p>
          <p>
            All pricing is displayed in Indian Rupees (INR) upfront before order placement, and orders are settled via
            Cash on Delivery.
          </p>

          <div className="rounded-2xl border border-ink/10 bg-pink/30 p-3.5 text-xs text-ink/85">
            <p className="font-black text-berry">Business &amp; open-source credits</p>
            <p className="mt-1">
              Operating hours: {business.hours}
              {business.address ? ` · ${business.address}` : ''}
              {business.fssai ? ` · FSSAI: ${business.fssai}` : ''}
            </p>
            <p className="mt-1">
              All UI fonts (Fraunces, Borel, DM Sans) are self-hosted open-source SIL OFL fonts via Fontsource, paired with
              our Happy Times Bakes emblem and original vector bakery illustrations.
            </p>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <ButtonLink to="/menu">Browse the menu</ButtonLink>
            <ButtonLink to="/builder" variant="ghost">Build a custom cake</ButtonLink>
            <Link to="/contact" className="self-center text-xs font-bold text-berry underline">
              Contact &amp; business details
            </Link>
          </div>
        </Card>
      </div>
    </StripedSection>
  )
}
