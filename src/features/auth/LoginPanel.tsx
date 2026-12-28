import { useEffect, useRef, useState } from 'react'
import { useClerk, useSignIn } from '@clerk/react'
import { useNavigate } from 'react-router-dom'
import Button from '../../components/ui/Button'
import { isLocalhost, isProductionClerkKey } from '../../lib/env'
import { useAuth } from './AuthContext'
import { safeReturnPath } from './authHelpers'

interface Props {
  title?: string
  note?: string
  returnTo?: string
  hideTitle?: boolean
  initialError?: string
  onComplete?: () => void
}

function extractClerkError(err: unknown): string {
  if (!err || typeof err !== 'object') return 'Something went wrong. Please try again.'
  const e = err as {
    longMessage?: string
    message?: string
    code?: string
    errors?: Array<{ longMessage?: string; message?: string }>
  }
  return (
    e.errors?.[0]?.longMessage ||
    e.errors?.[0]?.message ||
    e.longMessage ||
    e.message ||
    'Something went wrong. Please try again.'
  )
}

function GoogleMark() {
  return (
    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white shadow-xs">
      <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4">
        <path
          fill="#EA4335"
          d="M12 10.2v3.9h5.4c-.2 1.3-1.6 3.8-5.4 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
        />
        <path
          fill="#4285F4"
          d="M21.2 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.4c-.3 1.4-1.1 2.5-2.3 3.3l3.6 2.8c2.1-1.9 2.5-4.7 2.5-8.4z"
        />
        <path
          fill="#FBBC05"
          d="M6.4 14.3c-.2-.7-.4-1.5-.4-2.3s.2-1.6.4-2.3L2.8 6.9C2.3 8.4 2 10.1 2 12s.3 3.6.8 5.1l3.6-2.8z"
        />
        <path
          fill="#34A853"
          d="M12 21.6c2.6 0 4.8-.9 6.4-2.3l-3.6-2.8c-.9.6-2 1-2.8 1-2.5 0-4.7-1.7-5.5-4L2.8 16.3C4.4 19.5 7.9 21.6 12 21.6z"
        />
      </svg>
    </span>
  )
}

function GoogleLoginForm({ title, note, returnTo, hideTitle, initialError = '', onComplete }: Props) {
  const { user, profile, profileLoading, isAdmin, clerkReady, clerkError } = useAuth()
  const clerk = useClerk()
  const { signIn, fetchStatus } = useSignIn()
  const nav = useNavigate()

  const [redirecting, setRedirecting] = useState(false)
  const [error, setError] = useState(initialError)
  const timeoutRef = useRef<number | null>(null)

  const liveOnLocalhost = isProductionClerkKey && isLocalhost
  const loaded = clerkReady || clerk.loaded
  const busy = redirecting || fetchStatus === 'fetching'
  const destAfterLogin = returnTo ? safeReturnPath(returnTo, '/account') : '/login?welcome=1'
  const signedInDest = safeReturnPath(returnTo, isAdmin ? '/admin' : '/account')

  useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current)
    }
  }, [])

  const environmentDiagnostic = liveOnLocalhost
    ? 'Your local .env is using a Clerk Production key (pk_live_...), which only runs on https://happytimes.vercel.app. Put your Development key (pk_test_...) in local .env for localhost, and set pk_live_... in Vercel.'
    : clerkError
      ? 'Could not reach Clerk authentication. Check that /api/clerk-proxy and CLERK_SECRET_KEY are deployed on Vercel.'
      : ''

  async function handleGoogle() {
    if (busy || liveOnLocalhost || clerkError) return
    if (!loaded) {
      setError('Authentication is still initializing. Please try again in a moment.')
      return
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setError('You appear to be offline. Connect to the internet and try again.')
      return
    }

    setError('')
    setRedirecting(true)

    try {
      sessionStorage.setItem('happytimes.sso_next', destAfterLogin)
    } catch {
      /* ignore */
    }

    timeoutRef.current = window.setTimeout(() => {
      setRedirecting(false)
      setError(
        'Google sign-in did not open. Ensure Google OAuth is enabled with a Client ID & Secret in your Clerk Production Dashboard.',
      )
    }, 9000)

    try {
      const { error: err } = await signIn.sso({
        strategy: 'oauth_google',
        redirectUrl: destAfterLogin,
        redirectCallbackUrl: `/sso-callback?next=${encodeURIComponent(destAfterLogin)}`,
      })
      if (err) {
        if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current)
        setError(extractClerkError(err))
        setRedirecting(false)
      }
    } catch (e) {
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current)
      setError(extractClerkError(e))
      setRedirecting(false)
    }
  }

  if (user) {
    if (profileLoading) {
      return (
        <div className="py-4 text-center text-sm" role="status">
          Verifying your account…
        </div>
      )
    }

    return (
      <div className="grid gap-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-pink/50 p-3">
          <div>
            <p className="font-bold">{profile?.full_name || user.fullName || user.email}</p>
            <p className="text-xs text-ink/75">{user.email}</p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              isAdmin ? 'bg-berry text-white' : 'bg-cream text-berry'
            }`}
          >
            {isAdmin ? 'Admin verified' : 'Customer account'}
          </span>
        </div>
        <Button
          type="button"
          onClick={() => {
            if (onComplete) onComplete()
            nav(signedInDest)
          }}
        >
          {isAdmin && !returnTo ? 'Open Admin Dashboard' : 'Continue'}
        </Button>
      </div>
    )
  }

  const displayError = error || environmentDiagnostic

  return (
    <div className="grid gap-4">
      <div>
        {!hideTitle && <h2 className="text-xl font-black text-coral">{title ?? 'Sign in'}</h2>}
        <p className={`${!hideTitle ? 'mt-1 ' : ''}text-sm text-ink/80`}>
          {note ?? 'Sign in with your Google account. Your cart stays safely saved.'}
        </p>
      </div>

      <Button
        type="button"
        onClick={() => void handleGoogle()}
        disabled={busy || Boolean(environmentDiagnostic) || !loaded}
        className="w-full gap-2.5"
      >
        <GoogleMark />
        <span>
          {busy
            ? 'Connecting to Google…'
            : !loaded && !environmentDiagnostic
              ? 'Loading sign-in…'
              : 'Continue with Google'}
        </span>
      </Button>

      <p className="text-center text-xs text-ink/70">
        New and returning customers can sign in seamlessly with one tap.
      </p>

      {displayError && (
        <p role="alert" className="rounded-xl bg-pink p-3 text-xs font-bold text-berry sm:text-sm">
          {displayError}
        </p>
      )}
    </div>
  )
}

export default function LoginPanel(props: Props) {
  const { configured } = useAuth()
  if (!configured) {
    return (
      <div className="grid gap-3">
        {!props.hideTitle && <h2 className="text-xl font-black text-coral">{props.title ?? 'Sign in'}</h2>}
        <p role="note" className="rounded-xl bg-pink p-3 text-sm">
          Add <code>VITE_CLERK_PUBLISHABLE_KEY</code> to <code>.env</code> to enable Google login.
        </p>
      </div>
    )
  }
  return <GoogleLoginForm {...props} />
}
