import { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import { siteConfig } from '../lib/siteConfig'

export default function About() {
  return (
    <StripedSection className="min-h-[60vh] px-4 py-8">
      <div className="mx-auto max-w-2xl">
        <SectionTitle as="h1">About {siteConfig.name}</SectionTitle>
        <Card className="mt-6 space-y-4 text-sm leading-relaxed">
          <p>
            <strong>{siteConfig.name}</strong> is a home bakery crafting fresh cakes and rich brownies made to order.
          </p>
          <p>
            Every standard cake requires at least 48 hours&apos; notice, and tiered or custom-design cakes require 72 hours&apos;
            notice so everything is baked, layered, and decorated fresh for your celebration.
          </p>
          <p>
            All orders are priced in Indian Rupees (INR) and settled via Cash on Delivery.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <ButtonLink to="/menu">Browse the menu</ButtonLink>
            <ButtonLink to="/builder" variant="ghost">Build a custom cake</ButtonLink>
          </div>
        </Card>
      </div>
    </StripedSection>
  )
}
