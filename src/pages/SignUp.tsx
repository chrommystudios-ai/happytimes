import { useSearchParams } from 'react-router-dom'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import LoginPanel from '../features/auth/LoginPanel'

export default function SignUpPage() {
  const [params] = useSearchParams()
  const rawNext = params.get('next') ?? undefined

  return (
    <StripedSection className="min-h-[65vh] px-4 py-8">
      <div className="mx-auto max-w-md">
        <SectionTitle as="h1">Sign in</SectionTitle>
        <Card className="mt-6">
          <LoginPanel
            title="Join Happy Times"
            note="Continue with Google to track your orders and save delivery addresses."
            returnTo={rawNext}
          />
        </Card>
      </div>
    </StripedSection>
  )
}
