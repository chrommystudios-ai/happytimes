import { useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'

interface Props {
  value: string
  onChange: (isoDate: string) => void
  minDate: string
  maxDate: string
  unavailable: Set<string>
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function ymOf(iso: string): [number, number] {
  const [y, m] = iso.split('-').map(Number)
  return [y, m - 1]
}

export default function DeliveryCalendar({ value, onChange, minDate, maxDate, unavailable }: Props) {
  const [minY, minM] = ymOf(minDate)
  const [maxY, maxM] = ymOf(maxDate)
  const [cursor, setCursor] = useState<[number, number]>(() => (value ? ymOf(value) : [minY, minM]))
  const dayRefs = useRef<(HTMLButtonElement | null)[]>([])

  const [year, month] = cursor
  const canPrev = year > minY || (year === minY && month > minM)
  const canNext = year < maxY || (year === maxY && month < maxM)

  const cells = useMemo(() => {
    const firstDow = new Date(Date.UTC(year, month, 1)).getUTCDay()
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
    const list: (null | { iso: string; day: number; disabled: boolean; reason: string })[] = []
    for (let i = 0; i < firstDow; i++) list.push(null)
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      const tooSoon = iso < minDate
      const tooFar = iso > maxDate
      const blocked = unavailable.has(iso)
      const disabled = tooSoon || tooFar || blocked
      const reason = blocked ? 'Unavailable' : tooSoon ? 'Too soon' : tooFar ? 'Too far ahead' : 'Available'
      list.push({ iso, day: d, disabled, reason })
    }
    return list
  }, [year, month, minDate, maxDate, unavailable])

  const stepMonth = (delta: number) => {
    const dt = new Date(Date.UTC(year, month + delta, 1))
    setCursor([dt.getUTCFullYear(), dt.getUTCMonth()])
  }

  function handleDayKey(idx: number) {
    return (e: ReactKeyboardEvent<HTMLButtonElement>) => {
      const delta =
        e.key === 'ArrowRight'
          ? 1
          : e.key === 'ArrowLeft'
            ? -1
            : e.key === 'ArrowDown'
              ? 7
              : e.key === 'ArrowUp'
                ? -7
                : 0
      if (!delta) return
      e.preventDefault()
      let ptr = idx + delta
      while (ptr >= 0 && ptr < cells.length) {
        const c = cells[ptr]
        if (c && !c.disabled) {
          dayRefs.current[ptr]?.focus()
          return
        }
        ptr += delta > 0 ? 1 : -1
      }
    }
  }

  return (
    <div className="rounded-xl border border-ink/25 bg-white p-3">
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          onClick={() => stepMonth(-1)}
          disabled={!canPrev}
          aria-label="Previous month"
          className="min-h-[36px] min-w-[36px] rounded-full px-2 font-bold text-berry hover:bg-pink disabled:opacity-35"
        >
          ‹
        </button>
        <span className="font-bold">
          {MONTHS[month]} {year}
        </span>
        <button
          type="button"
          onClick={() => stepMonth(1)}
          disabled={!canNext}
          aria-label="Next month"
          className="min-h-[36px] min-w-[36px] rounded-full px-2 font-bold text-berry hover:bg-pink disabled:opacity-35"
        >
          ›
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-ink/75">
        {WEEKDAYS.map((w) => (
          <div key={w} className="py-1">{w}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1" role="grid" aria-label={`${MONTHS[month]} ${year}`}>
        {cells.map((c, idx) =>
          c ? (
            <button
              key={c.iso}
              ref={(el) => {
                dayRefs.current[idx] = el
              }}
              type="button"
              disabled={c.disabled}
              aria-pressed={value === c.iso}
              aria-label={`${c.iso}, ${c.reason}`}
              onClick={() => onChange(c.iso)}
              onKeyDown={handleDayKey(idx)}
              className={`min-h-[38px] rounded-lg text-sm font-bold transition ${
                value === c.iso
                  ? 'bg-berry text-white'
                  : c.disabled
                    ? 'cursor-not-allowed text-ink/35 line-through'
                    : 'hover:bg-pink text-ink'
              }`}
            >
              {c.day}
            </button>
          ) : (
            <span key={`empty-${idx}`} />
          ),
        )}
      </div>
    </div>
  )
}
