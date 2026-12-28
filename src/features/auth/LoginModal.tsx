import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { safeReturnPath } from './authHelpers'
import LoginPanel from './LoginPanel'

export default function LoginModal() {
  const { user, profileLoading, needsProfile, isAdmin, loginOpen, loginReturnTo, closeLogin } = useAuth()
  const dialogRef = useRef<HTMLDivElement>(null)
  const nav = useNavigate()

  // Close & redirect once signed in AND profile is complete
  useEffect(() => {
    if (!loginOpen || !user || profileLoading || needsProfile) return
    const dest = safeReturnPath(loginReturnTo, isAdmin ? '/admin' : '/account')
    closeLogin()
    nav(dest)
  }, [loginOpen, user, profileLoading, needsProfile, isAdmin, loginReturnTo, closeLogin, nav])

  // Focus trap & Escape handler
  useEffect(() => {
    if (!loginOpen) return
    const prevFocused = document.activeElement as HTMLElement | null
    const container = dialogRef.current
    const focusFirst = () => {
      const first = container?.querySelector<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      )
      first?.focus()
    }
    const timer = window.setTimeout(focusFirst, 20)

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeLogin()
        return
      }
      if (e.key === 'Tab' && container) {
        const focusables = [...container.querySelectorAll<HTMLElement>(
          'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
        )]
        if (!focusables.length) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('keydown', onKeyDown)
      prevFocused?.focus()
    }
  }, [loginOpen, closeLogin])

  if (!loginOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeLogin()
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Sign in"
        className="relative max-h-[90vh] w-full overflow-y-auto rounded-t-card bg-cream p-6 shadow-soft sm:max-w-md sm:rounded-card"
      >
        <button
          type="button"
          aria-label="Close sign in popup"
          onClick={closeLogin}
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full text-lg font-bold text-berry hover:bg-pink"
        >
          ×
        </button>

        <LoginPanel
          returnTo={loginReturnTo}
          onComplete={closeLogin}
        />
      </div>
    </div>
  )
}
