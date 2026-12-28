import { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import { siteConfig } from '../lib/siteConfig'

export default function Contact() {
  const hasAny = Boolean(siteConfig.address || siteConfig.phone || siteConfig.email || siteConfig.fssai)

  return (
    <StripedSection className="min-h-[60vh] px-4 py-8">
      <div className="mx-auto max-w-2xl">
        <SectionTitle as="h1">Contact us</SectionTitle>
        <Card className="mt-6 space-y-3 text-sm">
          {hasAny ? (
            <dl className="grid gap-3">
              {siteConfig.address && (
                <div>
                  <dt className="font-bold text-berry">Kitchen / Service area</dt>
                  <dd>{siteConfig.address}</dd>
                </div>
              )}
              {siteConfig.phone && (
                <div>
                  <dt className="font-bold text-berry">Phone</dt>
                  <dd>{siteConfig.phone}</dd>
                </div>
              )}
              {siteConfig.email && (
                <div>
                  <dt className="font-bold text-berry">Email</dt>
                  <dd>{siteConfig.email}</dd>
                </div>
              )}
              {siteConfig.fssai && (
                <div>
                  <dt className="font-bold text-berry">FSSAI License</dt>
                  <dd>{siteConfig.fssai}</dd>
                </div>
              )}
            </dl>
          ) : (
            <p className="text-ink/80">
              Official bakery contact details (address, phone, WhatsApp, email, and FSSAI number) will be published here by the owner soon.
            </p>
          )}
          <div className="pt-2">
            <ButtonLink to="/menu">Browse the menu</ButtonLink>
          </div>
        </Card>
      </div>
    </StripedSection>
  )
}
