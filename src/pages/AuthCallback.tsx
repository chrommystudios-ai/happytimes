import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Card from '../components/ui/Card'
import StripedSection from '../components/ui/StripedSection'
import { AUTH_NEXT_KEY, useAuth } from '../features/auth/AuthContext'
import { safeReturnPath } from '../features/auth/authHelpers'

export default function AuthCallback() {
  const [params] = useSearchParams()
  const nav = useNavigate()
  const { user, isLoading } = useAuth()

  const oauthError = params.get('error_description') || params.get('error')

  useEffect(() => {
    if (oauthError) {
      nav(`/login?auth_error=${encodeURIComponent(oauthError)}`, { replace: true })
      return
    }
    if (isLoading) return
    if (user) {
      let next: string | null = null
      try {
        next = sessionStorage.getItem(AUTH_NEXT_KEY)
        sessionStorage.removeItem(AUTH_NEXT_KEY)
      } catch {
        /* ignore */
      }
      nav(safeReturnPath(next, '/login?welcome=1'), { replace: true })
      return
    }
    // Session not established yet (code exchange in flight); give it a moment, then fail cleanly.
    const t = window.setTimeout(() => {
      nav('/login?auth_error=' + encodeURIComponent('Google sign-in could not be completed. Please try again.'), {
        replace: true,
      })
    }, 8000)
    return () => window.clearTimeout(t)
  }, [user, isLoading, oauthError, nav])

  return (
    <StripedSection className="flex-1 px-4 py-10">
      <div className="mx-auto max-w-md">
        <Card className="text-center">
          <p role="status" className="text-sm font-bold text-berry">
            Completing Google sign-in…
          </p>
        </Card>
      </div>
    </StripedSection>
  )
}
