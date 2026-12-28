interface Env {
  clerkPublishableKey: string
  clerkProxyUrl: string | undefined
  supabaseUrl: string
  supabaseAnonKey: string
}

function read(
  name:
    | 'VITE_CLERK_PUBLISHABLE_KEY'
    | 'VITE_CLERK_PROXY_URL'
    | 'VITE_SUPABASE_URL'
    | 'VITE_SUPABASE_ANON_KEY',
): string {
  const v = import.meta.env[name] as string | undefined
  return (v ?? '').trim()
}

const clerkKey = read('VITE_CLERK_PUBLISHABLE_KEY')
const explicitProxy = read('VITE_CLERK_PROXY_URL')

export const isProductionClerkKey = clerkKey.startsWith('pk_live_')

export const isLocalhost =
  typeof window !== 'undefined' &&
  ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)

const resolvedProxyUrl =
  explicitProxy ||
  (isProductionClerkKey && typeof window !== 'undefined' && !isLocalhost
    ? `${window.location.origin}/__clerk`
    : undefined)

export const env: Env = {
  clerkPublishableKey: clerkKey,
  clerkProxyUrl: resolvedProxyUrl,
  supabaseUrl: read('VITE_SUPABASE_URL'),
  supabaseAnonKey: read('VITE_SUPABASE_ANON_KEY'),
}

export const isClerkConfigured = Boolean(env.clerkPublishableKey)
export const isSupabaseConfigured = Boolean(env.supabaseUrl && env.supabaseAnonKey)
