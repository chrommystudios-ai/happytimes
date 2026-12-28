import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { ClerkFailed, ClerkLoaded, useAuth as useClerkAuth, useClerk, useSession, useUser } from '@clerk/react'
import { isClerkConfigured } from '../../lib/env'
import { setSupabaseTokenGetter, supabase } from '../../lib/supabase'
import { clearPendingPhotos } from '../cart/photoStore'
import { safeReturnPath } from './authHelpers'

export interface AppUser {
  id: string
  email: string
  fullName: string
}

export interface UserProfile {
  full_name: string | null
  phone: string | null
  role: 'customer' | 'admin'
}

interface AuthValue {
  user: AppUser | null
  loading: boolean
  clerkReady: boolean
  clerkError: boolean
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
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

function SignalEffect({ onFire }: { onFire: () => void }) {
  useEffect(() => {
    onFire()
  }, [onFire])
  return null
}

function ClerkAuthBridge({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, userId, getToken } = useClerkAuth()
  const { user: clerkUser } = useUser()
  const { session } = useSession()
  const clerk = useClerk()

  const [clerkReady, setClerkReady] = useState(false)
  const [clerkError, setClerkError] = useState(false)
  const [profileState, setProfileState] = useState<{ uid: string; profile: UserProfile | null }>({
    uid: '',
    profile: null,
  })
  const [loginOpen, setLoginOpen] = useState(false)
  const [loginReturnTo, setLoginReturnTo] = useState('')

  const handleReady = useCallback(() => setClerkReady(true), [])
  const handleFailed = useCallback(() => setClerkError(true), [])

  // Wire Clerk session JWT into both REST and Realtime clients, and re-sync when tab returns from idle
  useEffect(() => {
    setSupabaseTokenGetter(async () => {
      try {
        if (session) return await session.getToken()
        return await getToken()
      } catch {
        return null
      }
    })

    if (!supabase) return
    const client = supabase
    let alive = true

    const syncRealtimeToken = async (fresh = false) => {
      if (!isLoaded || !isSignedIn) {
        client.realtime.setAuth()
        return
      }
      try {
        const token = session
          ? await session.getToken(fresh ? { skipCache: true } : undefined)
          : await getToken()
        if (alive && token) client.realtime.setAuth(token)
      } catch {
        /* ignore transient token errors */
      }
    }

    void syncRealtimeToken(false)

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncRealtimeToken(true)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [session, getToken, isLoaded, isSignedIn])

  const uid = isLoaded && isSignedIn && userId ? userId : ''
  const email = clerkUser?.primaryEmailAddress?.emailAddress ?? ''
  const fullName = clerkUser?.fullName ?? clerkUser?.firstName ?? ''

  const user: AppUser | null = uid ? { id: uid, email, fullName } : null
  const profileLoading = Boolean(supabase && uid && profileState.uid !== uid)
  const profile = uid && profileState.uid === uid ? profileState.profile : null
  const isAdmin = profile?.role === 'admin'

  // Sync Clerk user to public.profiles on login
  useEffect(() => {
    if (!supabase || !uid || !session) return
    const client = supabase
    let alive = true

    void (async () => {
      const { data, error } = await client.rpc('sync_clerk_profile', {
        p_email: email || null,
        p_full_name: fullName || null,
      })
      if (!alive) return
      if (!error && data) {
        setProfileState({ uid, profile: data as UserProfile })
        return
      }
      // Fallback read if sync failed (e.g. Clerk Third-Party Auth not enabled yet in Supabase)
      const { data: fallback } = await client
        .from('profiles')
        .select('full_name,phone,role')
        .eq('id', uid)
        .maybeSingle()
      if (!alive) return
      setProfileState({
        uid,
        profile: (fallback as UserProfile | null) ?? {
          full_name: fullName || null,
          phone: null,
          role: 'customer',
        },
      })
    })()

    return () => {
      alive = false
    }
  }, [uid, session, email, fullName])

  const openLogin = useCallback((returnTo?: string) => {
    setLoginReturnTo(returnTo ? safeReturnPath(returnTo, '') : '')
    setLoginOpen(true)
  }, [])

  const closeLogin = useCallback(() => {
    setLoginOpen(false)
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
        full_name: trimmedName,
        phone: phone !== undefined ? phone.trim() : (prev.profile?.phone ?? null),
        role: prev.profile?.role ?? 'customer',
      },
    }))
    return null
  }

  const signOut = async () => {
    setProfileState({ uid: '', profile: null })
    supabase?.realtime.setAuth()
    await clearPendingPhotos()
    try {
      localStorage.removeItem('happytimes.cart.v1')
      localStorage.removeItem('happytimes.checkout.v1')
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new Event('happytimes:logout'))
    await clerk.signOut({ redirectUrl: '/' })
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading: !isLoaded && !clerkError,
        clerkReady,
        clerkError,
        profile,
        profileLoading,
        isAdmin,
        adminLoading: profileLoading,
        needsProfile: false,
        configured: isClerkConfigured,
        loginOpen,
        loginReturnTo,
        openLogin,
        closeLogin,
        updateProfile,
        signOut,
      }}
    >
      <ClerkLoaded>
        <SignalEffect onFire={handleReady} />
      </ClerkLoaded>
      <ClerkFailed>
        <SignalEffect onFire={handleFailed} />
      </ClerkFailed>
      {children}
    </AuthContext.Provider>
  )
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loginOpen, setLoginOpen] = useState(false)
  const [loginReturnTo, setLoginReturnTo] = useState('')

  if (!isClerkConfigured) {
    return (
      <AuthContext.Provider
        value={{
          user: null,
          loading: false,
          clerkReady: false,
          clerkError: false,
          profile: null,
          profileLoading: false,
          isAdmin: false,
          adminLoading: false,
          needsProfile: false,
          configured: false,
          loginOpen,
          loginReturnTo,
          openLogin: (r) => {
            setLoginReturnTo(safeReturnPath(r, '/account'))
            setLoginOpen(true)
          },
          closeLogin: () => setLoginOpen(false),
          updateProfile: async () => 'Clerk is not configured.',
          signOut: async () => {},
        }}
      >
        {children}
      </AuthContext.Provider>
    )
  }

  return <ClerkAuthBridge>{children}</ClerkAuthBridge>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
