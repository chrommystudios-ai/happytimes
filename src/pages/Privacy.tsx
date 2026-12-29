import { Link } from 'react-router-dom'
import { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import { openCookiePreferences } from '../lib/consent'
import { useBusinessDetails } from '../lib/siteConfig'

export default function Privacy() {
  const business = useBusinessDetails()

  return (
    <StripedSection className="min-h-[65vh] px-4 py-8">
      <div className="mx-auto w-full min-w-0 max-w-3xl">
        <SectionTitle as="h1">Privacy policy</SectionTitle>

        <Card className="mt-6 space-y-5 text-sm leading-relaxed text-ink">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 pb-3 text-xs text-ink/75">
            <span>Last updated: 29 December 2026</span>
            <span>Controller: {business.name}</span>
          </div>

          <section className="space-y-2">
            <h2 className="text-lg font-black text-coral">1. Data minimization — what we collect</h2>
            <p>
              We collect only the personal data strictly necessary to prepare, confirm, and deliver your bakery order:
            </p>
            <ul className="list-disc space-y-1 pl-5 text-ink/85">
              <li>
                <strong>Account details:</strong> your Google account email address and name (we do not collect or display
                your Google profile photo).
              </li>
              <li>
                <strong>Delivery &amp; order details:</strong> recipient name, 10-digit Indian mobile number, delivery
                address, landmark (optional), pincode, chosen delivery date/slot, and cake customisations.
              </li>
              <li>
                <strong>Optional celebration details:</strong> occasion type, occasion date, recipient first name,
                allergy notes, and reference cake images you choose to upload.
              </li>
            </ul>
            <p className="text-xs text-ink/75">
              We do not collect payment card numbers, UPI PINs, Aadhaar/government IDs, birthdates, or advertising IDs.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-black text-coral">2. Age consent &amp; children&apos;s data</h2>
            <p>
              {business.name} is intended for individuals aged <strong>18 years or older</strong> (or minors ordering
              under direct parent/guardian supervision and consent). We require explicit age confirmation before sign-in
              and order placement and do not knowingly collect personal data directly from children under 18. If a minor
              has submitted personal data without guardian permission, please trigger an immediate erasure request via{' '}
              <Link to="/account/profile#privacy" className="font-bold text-berry underline">
                Manage account
              </Link>{' '}
              or contact us.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-black text-coral">3. Third-party services &amp; SDK audit</h2>
            <p>
              We do <strong>not</strong> run advertising pixels, session replay scripts, or third-party behavioral
              analytics SDKs. Our site communicates only with essential infrastructure providers required to run your
              account and orders:
            </p>
            <ul className="list-disc space-y-1 pl-5 text-ink/85">
              <li>
                <strong>Supabase:</strong> authentication, Postgres database protected by Row-Level Security (RLS), and
                private encrypted storage for uploaded reference photos.
              </li>
              <li>
                <strong>Google OAuth:</strong> identity verification when you explicitly choose &ldquo;Continue with Google&rdquo;.
              </li>
              <li>
                <strong>Resend:</strong> delivery of transactional order confirmation and kitchen status emails on our
                server side.
              </li>
              <li>
                <strong>Self-hosted assets:</strong> typography (SIL OFL open-source fonts via Fontsource) and custom
                vector graphics are bundled locally with zero calls to external font or stock CDNs.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-black text-coral">4. Browser storage &amp; cookies</h2>
            <p>
              Essential browser storage keeps your sign-in session, cart, and checkout draft intact while browsing.
              Optional tab-level UI caching only runs if you enable it in cookie preferences. See our{' '}
              <Link to="/cookies" className="font-bold text-berry underline">
                Cookie Policy
              </Link>{' '}
              or{' '}
              <button type="button" onClick={openCookiePreferences} className="font-bold text-berry underline">
                manage cookie settings
              </button>
              .
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-black text-coral">5. Email updates &amp; unsubscribe</h2>
            <p>
              Order confirmation and baking status updates can be managed anytime in{' '}
              <Link to="/account/profile#notifications" className="font-bold text-berry underline">
                Manage account
              </Link>
              , or opted out in one click using the <strong>Unsubscribe</strong> link included in every email footer or
              at <Link to="/unsubscribe" className="font-bold text-berry underline">/unsubscribe</Link>.
            </p>
          </section>

          <section id="deletion" className="space-y-2">
            <h2 className="text-lg font-black text-coral">6. Your rights &amp; data deletion requests</h2>
            <p>
              You can review or edit your profile and saved addresses anytime inside your account. To erase your saved
              addresses, phone number, email preferences, and request full anonymization of finished order contact
              details, submit a{' '}
              <Link to="/account/profile#deletion" className="font-bold text-berry underline">
                data deletion request
              </Link>{' '}
              from your account settings.
            </p>
            {(business.email || business.phone) && (
              <p className="rounded-xl bg-pink/40 p-3 text-xs text-ink/85">
                Privacy / Grievance contact:{' '}
                {[business.email, business.phone, business.address].filter(Boolean).join(' · ')}
              </p>
            )}
          </section>

          <div className="flex flex-wrap gap-3 border-t border-ink/10 pt-4">
            <ButtonLink to="/account/profile">Manage account &amp; data</ButtonLink>
            <ButtonLink to="/cookies" variant="ghost">
              Cookie policy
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
