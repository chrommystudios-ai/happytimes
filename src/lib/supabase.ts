import { createClient } from '@supabase/supabase-js'
import { env, isSupabaseConfigured } from './env'

type TokenGetter = () => Promise<string | null>
let tokenGetter: TokenGetter = async () => null

export function setSupabaseTokenGetter(fn: TokenGetter) {
  tokenGetter = fn
}

/** Null until VITE_SUPABASE_* are set, so the UI still renders without a backend. */
export const supabase = isSupabaseConfigured
  ? createClient(env.supabaseUrl, env.supabaseAnonKey, {
      accessToken: async () => tokenGetter(),
    })
  : null
