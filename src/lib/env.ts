interface Env {
  clerkPublishableKey: string
  supabaseUrl: string
  supabaseAnonKey: string
}

function read(name: 'VITE_CLERK_PUBLISHABLE_KEY' | 'VITE_SUPABASE_URL' | 'VITE_SUPABASE_ANON_KEY'): string {
  const v = import.meta.env[name] as string | undefined
  return v ?? ''
}

export const env: Env = {
  clerkPublishableKey: read('VITE_CLERK_PUBLISHABLE_KEY'),
  supabaseUrl: read('VITE_SUPABASE_URL'),
  supabaseAnonKey: read('VITE_SUPABASE_ANON_KEY'),
}

export const isClerkConfigured = Boolean(env.clerkPublishableKey)
export const isSupabaseConfigured = Boolean(env.supabaseUrl && env.supabaseAnonKey)
