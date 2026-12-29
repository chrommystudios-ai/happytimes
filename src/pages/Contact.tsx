import { Link } from 'react-router-dom'
import { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import { useBusinessDetails } from '../lib/siteConfig'

export default function Contact() {
  const business = useBusinessDetails()
  const hasAny = Boolean(business.address || business.phone || business.whatsapp || business.email || business.fssai)

  return (
    <StripedSection className="min-h-[65vh] px-4 py-8">
      <div className="mx-auto w-full min-w-0 max-w-2xl">
        <SectionTitle as="h1">Contact &amp; business details</SectionTitle>
        <Card className="mt-6 space-y-4 text-sm text-ink">
          <div className="border-b border-ink/10 pb-3">
            <p className="text-base font-black text-coral">{business.name} — {business.subtitle}</p>
            <p className="mt-0.5 text-xs text-ink/75">
              Support hours: {business.hours} · Cash on Delivery (INR)
            </p>
          </div>

          {hasAny ? (
            <dl className="grid gap-3 sm:grid-cols-2">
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
            <p className="text-ink/85">
              Owner contact details (address, phone, WhatsApp, email, and FSSAI number) can be configured directly by
              the bakery owner in Admin Settings and will appear here once published.
            </p>
          )}

          <div className="rounded-2xl bg-pink/40 p-3.5 text-xs text-ink/85">
            Need help with an existing order, refund, or data deletion request? Check{' '}
            <Link to="/account/orders" className="font-bold text-berry underline">
              My orders
            </Link>{' '}
            or submit a{' '}
            <Link to="/account/profile#deletion" className="font-bold text-berry underline">
              data deletion request
            </Link>{' '}
            in Manage account.
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <ButtonLink to="/menu">Browse the menu</ButtonLink>
            <ButtonLink to="/privacy" variant="ghost">Privacy policy</ButtonLink>
          </div>
        </Card>
      </div>
    </StripedSection>
  )
}
