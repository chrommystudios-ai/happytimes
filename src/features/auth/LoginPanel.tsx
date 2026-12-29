import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Button from '../../components/ui/Button'
import { savePendingFormConsent } from '../../lib/consent'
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
  const { user, profile, profileLoading, isAdmin, isLoading, authError, signInWithGoogle } = useAuth()
  const nav = useNavigate()

  const [redirecting, setRedirecting] = useState(false)
  const [error, setError] = useState(initialError)
  const [ageOk, setAgeOk] = useState(false)
  const [policyOk, setPolicyOk] = useState(false)
  const ageRef = useRef<HTMLInputElement>(null)
  const policyRef = useRef<HTMLInputElement>(null)

  const loaded = !isLoading
  const busy = redirecting
  const destAfterLogin = returnTo ? safeReturnPath(returnTo, '/account') : '/login?welcome=1'
  const signedInDest = safeReturnPath(returnTo, isAdmin ? '/admin' : '/account')
  const environmentDiagnostic = authError

  async function handleGoogle() {
    if (busy || !loaded) return
    if (!ageOk) {
      setError('Please confirm that you are 18+ or ordering with parent/guardian consent before signing in.')
      ageRef.current?.focus()
      return
    }
    if (!policyOk) {
      setError('Please accept the Privacy Policy, Terms of Service, and Cookie Policy to continue.')
      policyRef.current?.focus()
      return
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setError('You appear to be offline. Connect to the internet and try again.')
      return
    }
    savePendingFormConsent()
    setError('')
    setRedirecting(true)
    const err = await signInWithGoogle(destAfterLogin)
    // On success the browser is redirected to Google, so only reset on failure.
    if (err) {
      setError(err)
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
          {note ?? 'Sign in with your Google account. We only request your name and email address.'}
        </p>
      </div>

      {/* Explicit unchecked consent & 18+ age verification (no pre-ticked boxes) */}
      <div className="grid gap-2.5 rounded-2xl border border-ink/15 bg-white p-3.5 text-xs">
        <label className="flex cursor-pointer items-start gap-2.5 text-ink">
          <input
            ref={ageRef}
            type="checkbox"
            checked={ageOk}
            onChange={(e) => {
              setAgeOk(e.target.checked)
              if (error) setError('')
            }}
            aria-required="true"
            className="mt-0.5 h-4 w-4 shrink-0 accent-berry"
          />
          <span className="leading-relaxed">
            <strong>Age confirmation:</strong> I am 18 years or older, or using this bakery service under parent/guardian supervision.
          </span>
        </label>

        <label className="flex cursor-pointer items-start gap-2.5 text-ink">
          <input
            ref={policyRef}
            type="checkbox"
            checked={policyOk}
            onChange={(e) => {
              setPolicyOk(e.target.checked)
              if (error) setError('')
            }}
            aria-required="true"
            className="mt-0.5 h-4 w-4 shrink-0 accent-berry"
          />
          <span className="leading-relaxed">
            I agree to the{' '}
            <Link to="/privacy" onClick={onComplete} className="font-bold text-berry underline">
              Privacy Policy
            </Link>
            ,{' '}
            <Link to="/terms" onClick={onComplete} className="font-bold text-berry underline">
              Terms of Service
            </Link>
            , and{' '}
            <Link to="/cookies" onClick={onComplete} className="font-bold text-berry underline">
              Cookie Policy
            </Link>
            .
          </span>
        </label>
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

      <p className="text-center text-xs text-ink/75">
        Only essential account details (email and name) are collected for order fulfilment.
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
          Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to <code>.env</code> to enable Google login.
        </p>
      </div>
    )
  }
  return <GoogleLoginForm {...props} />
}
