import { useEffect, useState } from 'react'
import Button, { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import {
  CONSENT_EVENT,
  getCookieConsent,
  openCookiePreferences,
  type CookieConsentState,
} from '../lib/consent'

export default function CookiePolicy() {
  const [consent, setConsent] = useState<CookieConsentState | null>(() => getCookieConsent())

  useEffect(() => {
    const sync = () => setConsent(getCookieConsent())
    window.addEventListener(CONSENT_EVENT, sync)
    return () => window.removeEventListener(CONSENT_EVENT, sync)
  }, [])

  return (
    <StripedSection className="min-h-[65vh] px-4 py-8">
      <div className="mx-auto w-full min-w-0 max-w-3xl">
        <SectionTitle as="h1">Cookie &amp; storage policy</SectionTitle>

        <Card className="mt-6 space-y-5 text-sm leading-relaxed text-ink">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 pb-3 text-xs text-ink/75">
            <span>Last updated: 29 December 2026</span>
            <span>
              Current preference:{' '}
              <strong className="text-berry">
                {consent === null
                  ? 'Not chosen yet (strictly essential only)'
                  : consent.functional
                    ? 'Essential + Functional cache enabled'
                    : 'Strictly essential only'}
              </strong>
            </span>
          </div>

          <section className="space-y-2">
            <h2 className="text-lg font-black text-coral">1. What browser storage we use</h2>
            <p>
              Happy Times does <strong>not</strong> use third-party advertising cookies, retargeting pixels, or social
              tracking beacons. Browser storage is separated into two clear categories:
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="text-base font-black text-berry">Strictly necessary (always active)</h3>
            <ul className="list-disc space-y-1 pl-5 text-ink/85">
              <li>
                <strong>Authentication session (Supabase Auth):</strong> keeps you signed in safely across page loads
                and Google OAuth redirects.
              </li>
              <li>
                <strong>
                  Shopping cart, fulfillment &amp; rewards state (<code>happytimes.cart.v1</code>,{' '}
                  <code>happytimes.coupon.v1</code>, <code>happytimes.fulfillment.v1</code>,{' '}
                  <code>happytimes.loyalty_reward.v1</code>):
                </strong>{' '}
                preserves your selected cakes, delivery or pickup choice, and stamp reward while browsing; cleared
                automatically on sign-out.
              </li>
              <li>
                <strong>Checkout progress &amp; reference photos (<code>happytimes.checkout.v1</code>, IndexedDB{' '}
                <code>happytimes-photos</code>):</strong> keeps multi-step checkout inputs and image uploads intact across
                redirects.
              </li>
              <li>
                <strong>Consent choice (<code>happytimes.consent.v1</code>):</strong> remembers your cookie banner decision.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h3 className="text-base font-black text-berry">Functional preferences (optional, opt-in)</h3>
            <p className="text-ink/85">
              When enabled, lightweight in-memory tab caching keeps your recent orders, addresses, or admin lists ready
              immediately when switching routes. Turning this off clears all cached view data right away.
            </p>
          </section>

          <div className="flex flex-wrap gap-3 border-t border-ink/10 pt-4">
            <Button type="button" onClick={openCookiePreferences}>
              Manage cookie preferences
            </Button>
            <ButtonLink to="/privacy" variant="ghost">
              Privacy policy
            </ButtonLink>
          </div>
        </Card>
      </div>
    </StripedSection>
  )
}
