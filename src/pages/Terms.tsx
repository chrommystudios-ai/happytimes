import { Link } from 'react-router-dom'
import { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import { useBusinessDetails } from '../lib/siteConfig'

export default function Terms() {
  const business = useBusinessDetails()

  return (
    <StripedSection className="min-h-[65vh] px-4 py-8">
      <div className="mx-auto w-full min-w-0 max-w-3xl">
        <SectionTitle as="h1">Terms &amp; conditions</SectionTitle>

        <Card className="mt-6 space-y-5 text-sm leading-relaxed text-ink">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 pb-3 text-xs text-ink/75">
            <span>Last updated: 29 December 2026</span>
            <span>Business: {business.name}</span>
          </div>

          <section className="space-y-2">
            <h2 className="text-lg font-black text-coral">1. Eligibility &amp; age requirement</h2>
            <p>
              By signing in or placing an order with {business.name}, you confirm that you are at least{' '}
              <strong>18 years old</strong> or have the explicit consent and supervision of a parent or legal guardian.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-black text-coral">2. Made-to-order notice &amp; slots</h2>
            <ul className="list-disc space-y-1 pl-5 text-ink/85">
              <li>
                All cakes and brownies are baked fresh strictly to order. Standard orders require at least{' '}
                <strong>48 hours&apos; notice</strong>; multi-tier, custom-shaped, or reference-photo orders require at
                least <strong>72 hours&apos; notice</strong>.
              </li>
              <li>
                Delivery dates and slots are subject to daily kitchen capacity, blocked holiday dates, and serviceable
                pincodes shown transparently in the checkout calendar.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-black text-coral">3. Transparent pricing &amp; no hidden fees</h2>
            <ul className="list-disc space-y-1 pl-5 text-ink/85">
              <li>
                All prices are listed in Indian Rupees (INR). Any optional eggless surcharge, custom-option add-on,
                coupon discount, and flat delivery fee are displayed upfront in the cake builder, product page, cart, and
                checkout summary before you confirm your order.
              </li>
              <li>
                We never add hidden handling fees, surge charges, or pre-selected paid add-ons. Server-side validation
                verifies every price before confirming your Cash on Delivery total.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-black text-coral">4. Food allergens &amp; reference photos</h2>
            <p>
              Our home kitchen regularly handles dairy, wheat/gluten, chocolate, nuts, soy, and eggs. Eggless items are
              prepared using eggless recipes in the same kitchen environment; please include serious allergy notes in
              your order before confirming. When uploading a reference photo, you confirm you have permission to share
              the image purely as a visual baking reference.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-black text-coral">5. Cancellations, privacy &amp; cookies</h2>
            <p>
              Orders are settled by Cash on Delivery. Cancellations and delivery-day issue resolution are governed by our{' '}
              <Link to="/refund-policy" className="font-bold text-berry underline">
                Cancellation &amp; Refund Policy
              </Link>
              . Data collection and cookies are described in our{' '}
              <Link to="/privacy" className="font-bold text-berry underline">
                Privacy Policy
              </Link>{' '}
              and{' '}
              <Link to="/cookies" className="font-bold text-berry underline">
                Cookie Policy
              </Link>
              .
            </p>
          </section>

          <div className="flex flex-wrap gap-3 border-t border-ink/10 pt-4">
            <ButtonLink to="/refund-policy">Refund policy</ButtonLink>
            <ButtonLink to="/privacy" variant="ghost">
              Privacy policy
            </ButtonLink>
            <ButtonLink to="/contact" variant="ghost">
              Contact us
            </ButtonLink>
          </div>
        </Card>
      </div>
    </StripedSection>
  )
}
