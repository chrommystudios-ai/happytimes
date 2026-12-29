import { CONSENT_EVENT, hasFunctionalConsent } from './consent'

// Lightweight in-memory stale-while-revalidate cache so switching tabs renders instantly.
// Controlled by the user's "Functional preferences" consent toggle.
const store = new Map<string, unknown>()

export function readCache<T>(key: string): T | undefined {
  if (!hasFunctionalConsent()) return undefined
  return store.get(key) as T | undefined
}

export function writeCache<T>(key: string, value: T): void {
  if (!hasFunctionalConsent()) return
  store.set(key, value)
}

export function clearUserCache(): void {
  for (const key of store.keys()) {
    if (key.startsWith('user:') || key.startsWith('admin:')) {
      store.delete(key)
    }
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('happytimes:logout', clearUserCache)
  window.addEventListener(CONSENT_EVENT, () => {
    if (!hasFunctionalConsent()) {
      store.clear()
    }
  })
}
