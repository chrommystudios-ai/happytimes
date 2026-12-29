export interface CookieConsentState {
  version: 1
  necessary: true
  functional: boolean
  decidedAt: string
}

export interface FormConsentRecord {
  ageConfirmedAt: string
  policyAcceptedAt: string
}

const COOKIE_KEY = 'happytimes.consent.v1'
const FORM_CONSENT_KEY = 'happytimes.form_consent.v1'

export const CONSENT_EVENT = 'happytimes:consent-changed'
export const OPEN_COOKIE_BANNER_EVENT = 'happytimes:open-cookie-banner'

export function getCookieConsent(): CookieConsentState | null {
  try {
    const raw = localStorage.getItem(COOKIE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<CookieConsentState>
    if (parsed && parsed.version === 1 && typeof parsed.functional === 'boolean') {
      return {
        version: 1,
        necessary: true,
        functional: parsed.functional,
        decidedAt: typeof parsed.decidedAt === 'string' ? parsed.decidedAt : new Date().toISOString(),
      }
    }
    return null
  } catch {
    return null
  }
}

export function hasDecidedCookies(): boolean {
  return getCookieConsent() !== null
}

export function hasFunctionalConsent(): boolean {
  const c = getCookieConsent()
  return Boolean(c?.functional)
}

export function setCookieConsent(functional: boolean): CookieConsentState {
  const next: CookieConsentState = {
    version: 1,
    necessary: true,
    functional,
    decidedAt: new Date().toISOString(),
  }
  try {
    localStorage.setItem(COOKIE_KEY, JSON.stringify(next))
  } catch {
    /* ignore */
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: next }))
  }
  return next
}

export function openCookiePreferences(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(OPEN_COOKIE_BANNER_EVENT))
  }
}

export function savePendingFormConsent(): FormConsentRecord {
  const now = new Date().toISOString()
  const rec: FormConsentRecord = { ageConfirmedAt: now, policyAcceptedAt: now }
  try {
    sessionStorage.setItem(FORM_CONSENT_KEY, JSON.stringify(rec))
  } catch {
    /* ignore */
  }
  return rec
}

export function readPendingFormConsent(): FormConsentRecord | null {
  try {
    const raw = sessionStorage.getItem(FORM_CONSENT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<FormConsentRecord>
    if (parsed.ageConfirmedAt && parsed.policyAcceptedAt) {
      return { ageConfirmedAt: parsed.ageConfirmedAt, policyAcceptedAt: parsed.policyAcceptedAt }
    }
    return null
  } catch {
    return null
  }
}

export function clearPendingFormConsent(): void {
  try {
    sessionStorage.removeItem(FORM_CONSENT_KEY)
  } catch {
    /* ignore */
  }
}
