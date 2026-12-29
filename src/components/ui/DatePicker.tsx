import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { formatDisplayDate, istDate } from '../../features/checkout/dates'

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

function parseYm(iso: string, fallbackIso: string): [number, number] {
  const src = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : fallbackIso
  const [y, m] = src.split('-').map(Number)
  return [y || 2026, Math.max(0, Math.min(11, (m || 1) - 1))]
}

export default function DatePicker({
  value,
  onChange,
  minDate,
  maxDate,
  placeholder = 'Select date…',
  clearable = true,
  ariaLabel,
  disabled = false,
  className = '',
}: {
  value: string
  onChange: (isoDate: string) => void
  minDate?: string
  maxDate?: string
  placeholder?: string
  clearable?: boolean
  ariaLabel?: string
  disabled?: boolean
  className?: string
}) {
  const [today] = useState(() => istDate())
  const [open, setOpen] = useState(false)
  const [cursor, setCursor] = useState<[number, number]>(() => parseYm(value, minDate || today))
  const wrapRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popId = useId()

  const [year, month] = cursor

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [open])

  const cells = useMemo(() => {
    const firstDow = new Date(Date.UTC(year, month, 1)).getUTCDay()
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
    const list: (null | { iso: string; day: number; disabled: boolean })[] = []
    for (let i = 0; i < firstDow; i++) list.push(null)
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      const isDisabled = Boolean((minDate && iso < minDate) || (maxDate && iso > maxDate))
      list.push({ iso, day: d, disabled: isDisabled })
    }
    return list
  }, [year, month, minDate, maxDate])

  function stepMonth(delta: number) {
    const dt = new Date(Date.UTC(year, month + delta, 1))
    setCursor([dt.getUTCFullYear(), dt.getUTCMonth()])
  }

  function handleOpenToggle() {
    if (disabled) return
    if (!open) setCursor(parseYm(value, minDate || today))
    setOpen((o) => !o)
  }

  return (
    <div ref={wrapRef} className={`relative w-full ${className}`}>
      <div className="relative flex items-center">
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? popId : undefined}
          aria-label={ariaLabel}
          onClick={handleOpenToggle}
          className="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl border border-ink/20 bg-white px-3 text-left text-sm font-medium text-ink transition hover:border-berry/40 focus:border-berry focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className={`truncate ${!value ? 'text-ink/70' : ''}`}>
            {value ? formatDisplayDate(value) : placeholder}
          </span>
          <span className={`flex shrink-0 items-center gap-1 ${clearable && value ? 'mr-6' : ''}`}>
            <Calendar size={15} className="text-berry" aria-hidden="true" />
          </span>
        </button>

        {clearable && value && !disabled && (
          <button
            type="button"
            aria-label="Clear date"
            onClick={() => onChange('')}
            className="absolute right-2 grid h-6 w-6 place-items-center rounded-full text-ink/45 transition hover:bg-pink hover:text-berry"
          >
            <X size={13} aria-hidden="true" />
          </button>
        )}
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            id={popId}
            role="dialog"
            aria-label={ariaLabel || 'Choose date'}
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="absolute left-0 z-50 mt-1.5 w-[290px] max-w-[calc(100vw-2rem)] rounded-2xl border border-berry/15 bg-cream p-3 shadow-soft"
          >
            <div className="mb-2 flex items-center justify-between">
              <button
                type="button"
                onClick={() => stepMonth(-1)}
                aria-label="Previous month"
                className="grid h-8 w-8 place-items-center rounded-full text-berry transition hover:bg-pink"
              >
                <ChevronLeft size={16} aria-hidden="true" />
              </button>
              <span className="text-sm font-black text-berry">
                {MONTHS[month]} {year}
              </span>
              <button
                type="button"
                onClick={() => stepMonth(1)}
                aria-label="Next month"
                className="grid h-8 w-8 place-items-center rounded-full text-berry transition hover:bg-pink"
              >
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-ink/55">
              {WEEKDAYS.map((w) => (
                <div key={w} className="py-1">
                  {w}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {cells.map((c, idx) =>
                c ? (
                  <button
                    key={c.iso}
                    type="button"
                    disabled={c.disabled}
                    aria-pressed={value === c.iso}
                    aria-label={c.iso}
                    onClick={() => {
                      onChange(c.iso)
                      setOpen(false)
                    }}
                    className={`h-9 rounded-xl text-xs font-bold transition ${
                      value === c.iso
                        ? 'bg-berry text-white shadow-soft'
                        : c.disabled
                          ? 'cursor-not-allowed text-ink/25 line-through'
                          : c.iso === today
                            ? 'bg-pink/50 text-berry ring-1 ring-berry/35 hover:bg-pink'
                            : 'text-ink hover:bg-pink/70 hover:text-berry'
                    }`}
                  >
                    {c.day}
                  </button>
                ) : (
                  <span key={`empty-${idx}`} />
                ),
              )}
            </div>

            <div className="mt-2.5 flex items-center justify-between border-t border-ink/10 pt-2">
              <button
                type="button"
                disabled={Boolean((minDate && today < minDate) || (maxDate && today > maxDate))}
                onClick={() => {
                  onChange(today)
                  setOpen(false)
                }}
                className="text-xs font-bold text-berry underline disabled:opacity-35"
              >
                Today
              </button>
              {clearable && value && (
                <button
                  type="button"
                  onClick={() => {
                    onChange('')
                    setOpen(false)
                  }}
                  className="text-xs font-bold text-ink/60 hover:text-berry"
                >
                  Clear
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
