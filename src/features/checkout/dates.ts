const IST_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** YYYY-MM-DD in Asia/Kolkata for a timestamp in ms. */
export function istDate(ms = Date.now()): string {
  return IST_FMT.format(new Date(ms))
}

/** Add calendar days to a YYYY-MM-DD string. */
export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  return dt.toISOString().slice(0, 10)
}

/** Earliest delivery date matching place_order(): ((now() at time zone 'Asia/Kolkata') + lead hours)::date */
export function minDeliveryDate(leadHours: number): string {
  return istDate(Date.now() + leadHours * 3600_000)
}

export function maxDeliveryDate(): string {
  return addDays(istDate(), 120)
}

export function formatSlot(slot: string): string {
  return slot.replace('-', '–')
}

export function formatDisplayDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return iso
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)))
}
