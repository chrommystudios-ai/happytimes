// Lightweight in-memory stale-while-revalidate cache so switching tabs renders instantly
const store = new Map<string, unknown>()

export function readCache<T>(key: string): T | undefined {
  return store.get(key) as T | undefined
}

export function writeCache<T>(key: string, value: T): void {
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
}
