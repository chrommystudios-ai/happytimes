import type { CheckoutFormValues } from './schema'

export type CheckoutStep = 1 | 2 | 3

interface StoredDraft {
  uid: string
  step: CheckoutStep
  values: Partial<CheckoutFormValues>
}

const DRAFT_KEY = 'happytimes.checkout.v1'

export function loadCheckoutDraft(uid: string): { step: CheckoutStep; values: Partial<CheckoutFormValues> } | null {
  if (!uid) return null
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredDraft
    if (!parsed || parsed.uid !== uid || typeof parsed.values !== 'object') return null
    const step: CheckoutStep = parsed.step === 2 || parsed.step === 3 ? parsed.step : 1
    return { step, values: parsed.values }
  } catch {
    return null
  }
}

export function saveCheckoutDraft(uid: string, step: CheckoutStep, values: Partial<CheckoutFormValues>): void {
  if (!uid) return
  try {
    const payload: StoredDraft = { uid, step, values }
    localStorage.setItem(DRAFT_KEY, JSON.stringify(payload))
  } catch {
    /* ignore storage errors */
  }
}

export function clearCheckoutDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY)
  } catch {
    /* ignore */
  }
}
