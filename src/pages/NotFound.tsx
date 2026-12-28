import { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'

export default function NotFound() {
  return (
    <StripedSection className="min-h-[60vh] px-4 py-10">
      <div className="mx-auto max-w-xl">
        <SectionTitle as="h1">Page not found</SectionTitle>
        <Card className="mt-6 text-center">
          <p>The page you&apos;re looking for doesn&apos;t exist or has moved.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <ButtonLink to="/">Go home</ButtonLink>
            <ButtonLink to="/menu" variant="ghost">See the menu</ButtonLink>
          </div>
        </Card>
      </div>
    </StripedSection>
  )
}
