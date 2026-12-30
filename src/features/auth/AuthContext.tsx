import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { clearPendingFormConsent, readPendingFormConsent } from '../../lib/consent'
import { supabase } from '../../lib/supabase'
import { clearPendingPhotos } from '../cart/photoStore'
import { prefetchLoyalty } from '../loyalty/useLoyalty'
import { safeReturnPath } from './authHelpers'

export interface AppUser {
  id: string
  email: string
  fullName: string
  avatarUrl?: string
}

export interface UserProfile {
  full_name: string | null
  phone: string | null
  role: 'customer' | 'admin'
  email_notifications?: boolean
  age_confirmed_at?: string | null
  policy_accepted_at?: string | null
}

interface AuthValue {
  user: AppUser | null
  currentUser: AppUser | null
  isAuthenticated: boolean
  isLoading: boolean
  /** Alias of isLoading kept for existing pages. */
  loading: boolean
  authError: string
  clearAuthError: () => void
  profile: UserProfile | null
  profileLoading: boolean
  isAdmin: boolean
  adminLoading: boolean
  needsProfile: boolean
  configured: boolean
  loginOpen: boolean
  loginReturnTo: string
  openLogin: (returnTo?: string) => void
  closeLogin: () => void
  updateProfile: (fullName: string, phone?: string) => Promise<string | null>
  updateEmailNotifications: (enabled: boolean) => Promise<string | null>
  signInWithGoogle: (returnTo?: string) => Promise<string | null>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

export const AUTH_NEXT_KEY = 'happytimes.auth_next'

function toAppUser(u: User | null | undefined): AppUser | null {
  if (!u) return null
  const m = (u.user_metadata ?? {}) as Record<string, unknown>
  const str = (v: unknown) => (typeof v === 'string' ? v : '')
  return {
    id: u.id,
    email: u.email ?? str(m.email),
    fullName: str(m.full_name) || str(m.name),
    avatarUrl: str(m.avatar_url) || str(m.picture) || undefined,
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [isLoading, setIsLoading] = useState(Boolean(supabase))
  const [authError, setAuthError] = useState('')
  const [profileState, setProfileState] = useState<{ uid: string; profile: UserProfile | null }>({
    uid: '',
    profile: null,
  })
  const [loginOpen, setLoginOpen] = useState(false)
  const [loginReturnTo, setLoginReturnTo] = useState('')

  // Single auth listener for the whole app.
  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let alive = true

    void client.auth.getSession().then(({ data, error }) => {
      if (!alive) return
      if (error) setAuthError(error.message)
      if (data.session?.user?.id) prefetchLoyalty(data.session.user.id)
      setSession(data.session)
      setIsLoading(false)
    })

    const { data: sub } = client.auth.onAuthStateChange((_event, next) => {
      if (!alive) return
      if (next?.user?.id) prefetchLoyalty(next.user.id)
      setSession(next)
      setIsLoading(false)
    })

    return () => {
      alive = false
      sub.subscription.unsubscribe()
    }
  }, [])

  const user = useMemo(() => toAppUser(session?.user), [session])
  const uid = user?.id ?? ''

  // Profile row is created/updated by a database trigger on auth.users; just read it.
  useEffect(() => {
    if (!supabase || !uid) return
    const client = supabase
    let alive = true
    void (async () => {
      let data: UserProfile | null = null
      for (let attempt = 0; attempt < 3 && !data; attempt++) {
        const res = await client.from('profiles').select('*').eq('id', uid).maybeSingle()
        data = (res.data as UserProfile | null) ?? null
        if (!data && attempt < 2) await new Promise((r) => setTimeout(r, 400))
      }
      if (!alive) return

      const pendingConsent = readPendingFormConsent()
      if (data && pendingConsent && (!data.age_confirmed_at || !data.policy_accepted_at)) {
        const patch: Record<string, string> = {}
        if (!data.age_confirmed_at) patch.age_confirmed_at = pendingConsent.ageConfirmedAt
        if (!data.policy_accepted_at) patch.policy_accepted_at = pendingConsent.policyAcceptedAt
        const { error: patchErr } = await client.from('profiles').update(patch).eq('id', uid)
        if (!patchErr) {
          data = { ...data, ...patch }
          clearPendingFormConsent()
        }
      }

      setProfileState({
        uid,
        profile: data ?? { full_name: user?.fullName || null, phone: null, role: 'customer', email_notifications: true },
      })
    })()
    return () => {
      alive = false
    }
  }, [uid, user?.fullName])

  const profileLoading = Boolean(supabase && uid && profileState.uid !== uid)
  const profile = uid && profileState.uid === uid ? profileState.profile : null
  const isAdmin = profile?.role === 'admin'

  const openLogin = useCallback((returnTo?: string) => {
    setLoginReturnTo(returnTo ? safeReturnPath(returnTo, '') : '')
    setLoginOpen(true)
  }, [])

  const closeLogin = useCallback(() => setLoginOpen(false), [])
  const clearAuthError = useCallback(() => setAuthError(''), [])

  const signInWithGoogle = useCallback(async (returnTo?: string): Promise<string | null> => {
    if (!supabase) return 'Sign-in is not configured.'
    setAuthError('')
    try {
      sessionStorage.setItem(AUTH_NEXT_KEY, safeReturnPath(returnTo, '/login?welcome=1'))
    } catch {
      /* ignore */
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + '/auth/callback' },
    })
    if (error) {
      setAuthError(error.message)
      return error.message
    }
    return null
  }, [])

  const updateProfile = async (nextName: string, phone?: string): Promise<string | null> => {
    if (!supabase || !uid) return 'Sign in required.'
    const trimmedName = nextName.trim()
    const payload: { full_name: string; phone?: string } = { full_name: trimmedName }
    if (phone !== undefined) payload.phone = phone.trim()
    const { error } = await supabase.from('profiles').update(payload).eq('id', uid)
    if (error) return error.message
    setProfileState((prev) => ({
      uid,
      profile: {
        ...prev.profile,
        full_name: trimmedName,
        phone: phone !== undefined ? phone.trim() : (prev.profile?.phone ?? null),
        role: prev.profile?.role ?? 'customer',
      },
    }))
    return null
  }

  const updateEmailNotifications = async (enabled: boolean): Promise<string | null> => {
    if (!supabase || !uid) return 'Sign in required.'
    const { error } = await supabase
      .from('profiles')
      .update({ email_notifications: enabled })
      .eq('id', uid)
    if (error) return error.message
    setProfileState((prev) => ({
      uid,
      profile: prev.profile
        ? { ...prev.profile, email_notifications: enabled }
        : { full_name: user?.fullName || null, phone: null, role: 'customer', email_notifications: enabled },
    }))
    return null
  }

  const signOut = async () => {
    setProfileState({ uid: '', profile: null })
    await clearPendingPhotos()
    clearPendingFormConsent()
    try {
      localStorage.removeItem('happytimes.cart.v1')
      localStorage.removeItem('happytimes.coupon.v1')
      localStorage.removeItem('happytimes.checkout.v1')
      sessionStorage.removeItem(AUTH_NEXT_KEY)
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new Event('happytimes:logout'))
    if (supabase) {
      const { error } = await supabase.auth.signOut()
      if (error) setAuthError(error.message)
    }
    setSession(null)
    window.location.assign('/')
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        currentUser: user,
        isAuthenticated: Boolean(user),
        isLoading,
        loading: isLoading,
        authError,
        clearAuthError,
        profile,
        profileLoading,
        isAdmin,
        adminLoading: profileLoading,
        needsProfile: false,
        configured: Boolean(supabase),
        loginOpen,
        loginReturnTo,
        openLogin,
        closeLogin,
        updateProfile,
        updateEmailNotifications,
        signInWithGoogle,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
