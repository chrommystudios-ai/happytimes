import { HandleSSOCallback } from '@clerk/react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Card from '../components/ui/Card'
import StripedSection from '../components/ui/StripedSection'
import { safeReturnPath } from '../features/auth/authHelpers'

export default function SSOCallback() {
  const [params] = useSearchParams()
  const nav = useNavigate()

  return (
    <StripedSection className="flex-1 px-4 py-10">
      <div className="mx-auto max-w-md">
        <Card className="text-center">
          <p role="status" className="text-sm font-bold text-berry">
            Completing Google sign-in…
          </p>
          <HandleSSOCallback
            navigateToApp={({ session, decorateUrl }) => {
              let storedNext: string | null = null
              try {
                storedNext = sessionStorage.getItem('happytimes.sso_next')
                sessionStorage.removeItem('happytimes.sso_next')
              } catch {
                /* ignore */
              }

              const rawNext = params.get('next') ?? storedNext
              const target = session?.currentTask
                ? '/login?welcome=1'
                : safeReturnPath(rawNext, '/login?welcome=1')
              const decorated = decorateUrl(target)

              if (decorated.startsWith('http')) {
                window.location.href = decorated
              } else {
                nav(decorated, { replace: true })
              }
            }}
            navigateToSignIn={() => nav('/login?sso_error=signin', { replace: true })}
            navigateToSignUp={() => nav('/login?sso_error=signup', { replace: true })}
          />
        </Card>
      </div>
    </StripedSection>
  )
}
