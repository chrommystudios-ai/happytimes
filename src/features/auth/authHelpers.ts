/** Only allow internal relative paths starting with a single '/'. */
export function safeReturnPath(raw?: string | null, fallback = '/account'): string {
  if (!raw || typeof raw !== 'string') return fallback
  const trimmed = raw.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return fallback
  return trimmed
}
