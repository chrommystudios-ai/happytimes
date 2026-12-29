import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, ChevronDown } from 'lucide-react'

export interface SelectOption {
  value: string
  label: string
}

export default function Select({
  value,
  onChange,
  options,
  placeholder = 'Select…',
  disabled = false,
  ariaLabel,
  variant = 'default',
  className = '',
}: {
  value: string
  onChange: (value: string) => void
  options: SelectOption[]
  placeholder?: string
  disabled?: boolean
  ariaLabel?: string
  variant?: 'default' | 'pill'
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([])
  const listId = useId()

  const selected = options.find((o) => o.value === value)

  useEffect(() => {
    if (!open) return
    const selectedIdx = Math.max(0, options.findIndex((o) => o.value === value))
    const timer = window.setTimeout(() => optionRefs.current[selectedIdx]?.focus(), 16)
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
      window.clearTimeout(timer)
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [open, options, value])

  function handleTriggerKey(e: ReactKeyboardEvent<HTMLButtonElement>) {
    if (disabled) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      setOpen(true)
    }
  }

  function handleOptionKey(idx: number) {
    return (e: ReactKeyboardEvent<HTMLButtonElement>) => {
      if (!options.length) return
      let nextIdx = -1
      if (e.key === 'ArrowDown') nextIdx = (idx + 1) % options.length
      else if (e.key === 'ArrowUp') nextIdx = (idx - 1 + options.length) % options.length
      else if (e.key === 'Home') nextIdx = 0
      else if (e.key === 'End') nextIdx = options.length - 1
      else if (e.key === 'Tab') {
        setOpen(false)
        return
      }
      if (nextIdx >= 0) {
        e.preventDefault()
        optionRefs.current[nextIdx]?.focus()
      }
    }
  }

  const triggerCls =
    variant === 'pill'
      ? 'min-h-[38px] rounded-full border border-berry/30 bg-white px-3.5 text-xs font-bold text-berry hover:bg-pink/40'
      : 'min-h-[42px] w-full rounded-xl border border-ink/20 bg-white px-3 text-sm font-medium text-ink hover:border-berry/40'

  return (
    <div ref={wrapRef} className={`relative ${variant === 'pill' ? 'inline-block' : 'w-full'} ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={handleTriggerKey}
        className={`flex items-center justify-between gap-2 transition focus:border-berry focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${triggerCls}`}
      >
        <span className={`truncate ${!selected ? 'text-ink/70' : ''}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          size={15}
          aria-hidden="true"
          className={`shrink-0 text-berry transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul
            id={listId}
            role="listbox"
            aria-label={ariaLabel}
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="absolute right-0 z-50 mt-1.5 max-h-60 min-w-full overflow-y-auto rounded-2xl border border-berry/15 bg-cream p-1.5 shadow-soft"
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value
              return (
                <li key={opt.value} role="option" aria-selected={isSelected}>
                  <button
                    ref={(el) => {
                      optionRefs.current[idx] = el
                    }}
                    type="button"
                    onKeyDown={handleOptionKey(idx)}
                    onClick={() => {
                      onChange(opt.value)
                      setOpen(false)
                      triggerRef.current?.focus()
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold transition sm:text-sm ${
                      isSelected ? 'bg-berry text-white' : 'text-ink hover:bg-pink/70 hover:text-berry'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && <Check size={14} className="shrink-0" aria-hidden="true" />}
                  </button>
                </li>
              )
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}
