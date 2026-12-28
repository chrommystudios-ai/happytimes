interface Env {
  supabaseUrl: string
  supabaseAnonKey: string
}

function read(
  name:
    | 'VITE_SUPABASE_URL'
    | 'VITE_SUPABASE_ANON_KEY',
): string {
  const v = import.meta.env[name] as string | undefined
  return (v ?? '').trim()
}

export const env: Env = {
  supabaseUrl: read('VITE_SUPABASE_URL'),
  supabaseAnonKey: read('VITE_SUPABASE_ANON_KEY'),
}

export const isSupabaseConfigured = Boolean(env.supabaseUrl && env.supabaseAnonKey)
