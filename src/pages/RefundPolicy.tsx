import { Link } from 'react-router-dom'
import { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import { useBusinessDetails } from '../lib/siteConfig'

export default function RefundPolicy() {
  const business = useBusinessDetails()

  return (
    <StripedSection className="min-h-[65vh] px-4 py-8">
      <div className="mx-auto w-full min-w-0 max-w-3xl">
        <SectionTitle as="h1">Cancellation &amp; refund policy</SectionTitle>

        <Card className="mt-6 space-y-5 text-sm leading-relaxed text-ink">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 pb-3 text-xs text-ink/75">
            <span>Last updated: 29 December 2026</span>
            <span>Payment mode: Cash on Delivery (INR)</span>
          </div>

          <section className="space-y-2">
            <h2 className="text-lg font-black text-coral">1. No advance online charge</h2>
            <p>
              All orders on {business.name} are payable strictly by <strong>Cash on Delivery</strong> upon arrival.
              No online prepayment, card charge, or wallet debit is collected at checkout, so valid cancellations do not
              require waiting for bank settlement.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-black text-coral">2. Self-service cancellation</h2>
            <p>
              You may cancel any order at no charge directly inside{' '}
              <Link to="/account/orders" className="font-bold text-berry underline">
                My orders
              </Link>{' '}
              or on the order tracking page while its status is still <strong>Placed</strong>.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-black text-coral">3. Orders already confirmed or baking</h2>
            <p>
              Once our kitchen confirms your order and begins sourcing ingredients or baking (status{' '}
              <strong>Confirmed</strong>, <strong>Baking</strong>, or <strong>Decorating</strong>), self-cancellation
              is locked because each item is freshly bespoke. Contact us directly as early as possible if you need to
              request an urgent schedule change.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-black text-coral">4. Damaged or incorrect items on delivery</h2>
            <p>
              Inspect your order when it arrives. If an item is damaged in transit or does not match your confirmed
              receipt, refuse delivery or contact us immediately with your order number (
              {[business.phone, business.email].filter(Boolean).join(' · ') || 'via the Contact page'}) so we can resolve
              it fairly via fee adjustment or replacement.
            </p>
          </section>

          <div className="flex flex-wrap gap-3 border-t border-ink/10 pt-4">
            <ButtonLink to="/account/orders">My orders</ButtonLink>
            <ButtonLink to="/contact" variant="ghost">
              Contact us
            </ButtonLink>
          </div>
        </Card>
      </div>
    </StripedSection>
  )
}
