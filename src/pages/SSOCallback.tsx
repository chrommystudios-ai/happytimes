import { AuthenticateWithRedirectCallback } from '@clerk/react'
import Card from '../components/ui/Card'
import StripedSection from '../components/ui/StripedSection'

export default function SSOCallback() {
  return (
    <StripedSection className="min-h-[60vh] px-4 py-10">
      <div className="mx-auto max-w-md">
        <Card className="text-center">
          <p role="status" className="text-sm font-bold text-berry">
            Completing sign-in…
          </p>
          <AuthenticateWithRedirectCallback />
          <div id="clerk-captcha" />
        </Card>
      </div>
    </StripedSection>
  )
}
