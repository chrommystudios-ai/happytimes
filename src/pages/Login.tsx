import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Button, { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import { useAuth } from '../features/auth/AuthContext'
import { safeReturnPath } from '../features/auth/authHelpers'
import LoginPanel from '../features/auth/LoginPanel'

export default function Login() {
  const { user, loading, profile, profileLoading, isAdmin, signOut } = useAuth()
  const [params] = useSearchParams()
  const nav = useNavigate()

  const rawNext = params.get('next')
  const welcome = params.get('welcome') === '1'
  const ssoError = params.get('sso_error')
  const shouldRedirect = Boolean(rawNext) || welcome
  const dest = safeReturnPath(rawNext, isAdmin ? '/admin' : '/account')

  useEffect(() => {
    if (!user || loading || profileLoading || !shouldRedirect) return
    nav(dest, { replace: true })
  }, [user, loading, profileLoading, shouldRedirect, dest, nav])

  return (
    <StripedSection className="min-h-[65vh] px-4 py-8">
      <div className="mx-auto max-w-md">
        <SectionTitle as="h1">Sign in</SectionTitle>

        <Card className="mt-6">
          {loading || (user && profileLoading) ? (
            <p role="status" className="py-4 text-center text-sm">
              Checking sign-in status…
            </p>
          ) : !user ? (
            <LoginPanel
              hideTitle
              note="Continue with your Google account. Your cart stays safely saved."
              returnTo={rawNext ?? undefined}
              initialError={
                ssoError
                  ? 'Google sign-in could not be completed. Confirm Google OAuth is enabled with a Client ID & Secret in your Clerk Production Dashboard and try again.'
                  : undefined
              }
            />
          ) : (
            <div className="grid gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/15 pb-3">
                <div>
                  <p className="font-bold">{profile?.full_name || user.fullName || user.email}</p>
                  <p className="text-xs text-ink/70">{user.email}</p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    isAdmin ? 'bg-berry text-white' : 'bg-pink text-berry'
                  }`}
                >
                  {isAdmin ? 'Admin verified' : 'Customer account'}
                </span>
              </div>

              {isAdmin && (
                <div className="rounded-xl bg-pink/60 p-4 text-sm">
                  <p className="font-bold text-berry">Bakery Admin Access Enabled</p>
                  <p className="mt-1 text-ink/80">
                    Manage incoming orders, update baking statuses, edit menu prices, and block dates.
                  </p>
                  <ButtonLink to="/admin" className="mt-3 w-full">
                    Open Admin Dashboard
                  </ButtonLink>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <ButtonLink to="/account" variant={isAdmin ? 'ghost' : 'primary'}>
                  My account
                </ButtonLink>
                <ButtonLink to="/account/orders" variant="ghost">
                  My orders
                </ButtonLink>
                <Button type="button" variant="ghost" onClick={() => void signOut()}>
                  Logout
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </StripedSection>
  )
}
