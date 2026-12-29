/** Only allow internal relative paths starting with a single '/' and same origin. */
export function safeReturnPath(raw?: string | null, fallback = '/account'): string {
  if (!raw || typeof raw !== 'string') return fallback
  const trimmed = raw.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) return fallback
  if (/[\r\n\t\0\\]/.test(trimmed)) return fallback
  try {
    const parsed = new URL(trimmed, 'http://localhost')
    if (parsed.origin !== 'http://localhost') return fallback
    return parsed.pathname + parsed.search + parsed.hash
  } catch {
    return fallback
  }
}
