import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react'
import {
  AnimatePresence,
  MotionConfig,
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
} from 'framer-motion'
import { ArrowRight, ArrowUp, Check, Download, Info } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { formatSlot, istDate } from '../../features/checkout/dates'
import { inr } from '../../features/menu/pricing'
import type { OrderRecord } from '../../features/order/orderTypes'

export type AnalyticsScope = 'all' | 'standard' | 'custom'

const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1]
const IN_OUT: [number, number, number, number] = [0.65, 0, 0.35, 1]
const BACK: [number, number, number, number] = [0.22, 1, 0.36, 1]

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const SLOT_ORDER = ['10-12', '12-2', '2-4', '4-6', '6-8']

const SCOPES: { id: AnalyticsScope; label: string }[] = [
  { id: 'all', label: 'Overview' },
  { id: 'standard', label: 'Standard' },
  { id: 'custom', label: 'Custom cakes' },
]

const formatNum = (n: number) => Math.round(n).toLocaleString('en-IN')
const inrRound = (n: number) => inr(Math.round(n))
const fillY = (v: number, max: number) => (max <= 0 ? 100 : (1 - Math.min(1, v / max)) * 100)

function Count({
  value,
  format,
  duration = 1.1,
  delay = 0,
  className,
}: {
  value: number
  format: (n: number) => string
  duration?: number
  delay?: number
  className?: string
}) {
  const reduce = useReducedMotion()
  const mv = useMotionValue(0)
  const text = useTransform(mv, (v) => format(v))
  useEffect(() => {
    if (reduce) {
      mv.set(value)
      return
    }
    const c = animate(mv, value, { duration, delay, ease: [0.33, 1, 0.68, 1] })
    return () => c.stop()
  }, [value, duration, delay, reduce, mv])
  return <motion.span className={className}>{text}</motion.span>
}

function Delta({ v, points = false }: { v: number; points?: boolean }) {
  const down = v < 0
  const txt = points ? `${Math.abs(v).toFixed(0)} pt` : `${Math.abs(v * 100).toFixed(1)}%`
  return (
    <span
      className={`inline-flex h-5 items-center gap-0.5 rounded-full px-1.5 text-[11px] font-bold ${
        down ? 'bg-[#FBE0DC] text-[#A2293E]' : 'bg-[#DFF2E6] text-[#1D6B4A]'
      }`}
    >
      <ArrowUp size={11} strokeWidth={2.5} className={down ? 'rotate-180' : ''} aria-hidden="true" />
      <span className="sr-only">{down ? 'down ' : 'up '}</span>
      {txt}
    </span>
  )
}

function InfoDot({ text }: { text: string }) {
  return (
    <span
      className="inline-grid place-items-center rounded-full text-ink/45 transition-colors hover:text-berry"
      tabIndex={0}
      role="note"
      aria-label={text}
      title={text}
    >
      <Info size={13} aria-hidden="true" />
    </span>
  )
}

function Segmented<T extends string>({
  items,
  value,
  onChange,
  label,
  small = false,
}: {
  items: { id: T; label: string }[]
  value: T
  onChange: (v: T) => void
  label: string
  small?: boolean
}) {
  const idx = Math.max(
    0,
    items.findIndex((x) => x.id === value),
  )
  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const nextIdx = (idx + (e.key === 'ArrowRight' ? 1 : items.length - 1)) % items.length
    const next = items[nextIdx]
    if (!next) return
    onChange(next.id)
    e.currentTarget.querySelectorAll('button')[nextIdx]?.focus()
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKey}
      className="relative inline-grid auto-cols-fr grid-flow-col rounded-full bg-berry/10 p-1"
    >
      <span
        className="pointer-events-none absolute inset-y-1 left-1"
        style={{ width: `calc((100% - 8px) / ${items.length})` }}
        aria-hidden="true"
      >
        <motion.span
          className="block h-full rounded-full bg-berry shadow-soft"
          initial={false}
          animate={{ x: `${idx * 100}%` }}
          transition={{ duration: 0.45, ease: EXPO }}
        />
      </span>
      {items.map((it) => {
        const on = it.id === value
        return (
          <button
            key={it.id}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(it.id)}
            className={`relative z-[1] inline-flex items-center justify-center whitespace-nowrap rounded-full font-bold transition-colors ${
              small ? 'h-7 px-3 text-xs' : 'h-8 px-3.5 text-xs sm:text-[13px]'
            } ${on ? 'text-white' : 'text-berry/80 hover:text-berry'}`}
          >
            {it.label}
          </button>
        )
      })}
    </div>
  )
}

function Land({
  i = 0,
  className = '',
  children,
  label,
}: {
  i?: number
  className?: string
  children: ReactNode
  label?: string
}) {
  return (
    <motion.section
      aria-label={label}
      className={className}
      initial={{ opacity: 0, y: 18, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.65, ease: EXPO, delay: 0.04 + i * 0.06 }}
    >
      {children}
    </motion.section>
  )
}

function MiniBars({ values, delay }: { values: number[]; delay: number }) {
  const max = Math.max(1, ...values)
  return (
    <span className="flex h-[42px] items-stretch gap-1.5">
      {values.map((v, i) => (
        <span key={i} className="relative w-3 overflow-hidden rounded-md bg-berry/10">
          <motion.span
            className="absolute inset-0 rounded-md"
            style={{ background: i === values.length - 1 ? '#B83249' : '#F26673' }}
            initial={{ y: '100%' }}
            animate={{ y: `${fillY(v, max)}%` }}
            transition={{ duration: 0.9, ease: EXPO, delay: delay + i * 0.07 }}
          />
        </span>
      ))}
    </span>
  )
}

function Spark({ values, delay }: { values: number[]; delay: number }) {
  const id = useId().replace(/:/g, '')
  const pts = values.length > 1 ? values : [0, ...values]
  const lo = Math.min(...pts) * 0.9
  const hi = Math.max(lo + 1, ...pts)
  const xy = pts.map((v, i) => [4 + i * (76 / Math.max(1, pts.length - 1)), 34 - ((v - lo) / (hi - lo)) * 28] as const)
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const end = xy[xy.length - 1] ?? [80, 20]
  return (
    <svg viewBox="0 0 84 40" className="h-10 w-[84px] overflow-visible">
      <defs>
        <linearGradient id={`${id}g`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#B83249" stopOpacity={0.28} />
          <stop offset="1" stopColor="#B83249" stopOpacity={0} />
        </linearGradient>
      </defs>
      <motion.path
        d={`${line} L80 40 L4 40 Z`}
        fill={`url(#${id}g)`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.7, delay: delay + 0.35 }}
      />
      <motion.path
        d={line}
        fill="none"
        stroke="#B83249"
        strokeWidth={2.3}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.0, ease: IN_OUT, delay }}
      />
      <motion.circle
        cx={end[0]}
        cy={end[1]}
        r={3.2}
        fill="#F6F3EE"
        stroke="#B83249"
        strokeWidth={2.2}
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ duration: 0.45, ease: BACK, delay: delay + 0.85 }}
      />
    </svg>
  )
}

function MiniRing({ share, delay }: { share: number; delay: number }) {
  const clamped = Math.max(0, Math.min(1, share))
  return (
    <span className="relative h-[46px] w-[46px]">
      <svg viewBox="0 0 44 44" className="h-full w-full -rotate-90">
        <circle cx="22" cy="22" r="17" fill="none" strokeWidth={5} stroke="rgba(184,50,73,0.14)" />
        <motion.circle
          cx="22"
          cy="22"
          r="17"
          fill="none"
          strokeWidth={5}
          stroke="#B83249"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: clamped }}
          transition={{ duration: 1.1, ease: IN_OUT, delay }}
        />
      </svg>
      <b className="absolute inset-0 grid place-items-center text-[11px] font-black text-berry">
        <Count value={clamped * 100} format={(n) => `${Math.round(n)}%`} duration={1.1} delay={delay} />
      </b>
    </span>
  )
}

function Equaliser({ values, delay }: { values: number[]; delay: number }) {
  const max = Math.max(1, ...values)
  return (
    <span className="flex h-[42px] items-stretch gap-[3px]">
      {values.map((v, i) => (
        <span key={i} className="relative w-[5px] overflow-hidden rounded-full bg-berry/15">
          <motion.span
            className="absolute inset-0 rounded-full"
            style={{ background: i === values.length - 1 ? '#B83249' : '#F26673' }}
            initial={{ y: '100%' }}
            animate={{ y: `${fillY(v, max)}%` }}
            transition={{ duration: 0.85, ease: EXPO, delay: delay + i * 0.04 }}
          />
        </span>
      ))}
    </span>
  )
}

function KpiTile({
  i,
  bgClass,
  label,
  tip,
  value,
  format,
  delta,
  points,
  more,
  onMore,
  children,
}: {
  i: number
  bgClass: string
  label: string
  tip: string
  value: number
  format: (n: number) => string
  delta?: number
  points?: boolean
  more: string
  onMore: () => void
  children: ReactNode
}) {
  return (
    <motion.article
      className={`${bgClass} grid min-w-0 gap-3 rounded-[22px] border border-berry/10 px-5 pb-4 pt-[18px] shadow-soft max-sm:gap-2 max-sm:p-3.5`}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: BACK, delay: 0.12 + i * 0.06 }}
      whileHover={{ y: -3, transition: { duration: 0.35, ease: BACK } }}
    >
      <h3 className="flex items-center gap-1.5 font-sans text-[12.5px] font-bold text-ink/75">
        {label} <InfoDot text={tip} />
      </h3>
      <div className="flex items-end justify-between gap-3">
        <div className="grid min-w-0 gap-2">
          <p className="whitespace-nowrap text-[20px] font-black leading-[1.1] tracking-[-0.02em] text-berry sm:text-[26px]">
            <Count value={value} format={format} duration={1.1} delay={0.25} />
          </p>
          <p className="flex flex-wrap items-center gap-1.5 text-[12px] text-ink/65">
            {delta !== undefined && <Delta v={delta} points={points} />}
            <span className="max-sm:hidden">live store metric</span>
          </p>
        </div>
        <div className="flex h-11 w-[84px] flex-none items-end justify-end max-sm:hidden" aria-hidden="true">
          {children}
        </div>
      </div>
      <button
        type="button"
        onClick={onMore}
        className="inline-flex w-full items-center gap-1.5 border-t border-dashed border-berry/20 pt-2.5 text-left text-[12.5px] font-bold text-berry underline decoration-berry/30 underline-offset-[3px] hover:decoration-berry max-sm:text-xs"
      >
        {more}
      </button>
    </motion.article>
  )
}

const TICKS = 31
const GAUGE_ARC = 'M30 125 A90 90 0 0 1 210 125'
const TICK_LINES = Array.from({ length: TICKS }, (_, i) => {
  const a = Math.PI - (i / (TICKS - 1)) * Math.PI
  const r1 = 104
  const r2 = i % 5 === 0 ? 113 : 109
  return {
    x1: 120 + r1 * Math.cos(a),
    y1: 125 - r1 * Math.sin(a),
    x2: 120 + r2 * Math.cos(a),
    y2: 125 - r2 * Math.sin(a),
  }
})

function Gauge({ score, delta }: { score: number; delta: number }) {
  const id = useId().replace(/:/g, '')
  const reduce = useReducedMotion()
  const v = useMotionValue(0)
  const first = useRef(true)
  useEffect(() => {
    if (reduce) {
      v.set(score)
      return
    }
    const c = animate(v, score, { duration: 1.5, delay: first.current ? 0.3 : 0, ease: IN_OUT })
    first.current = false
    return () => c.stop()
  }, [score, reduce, v])
  const len = useTransform(v, (x) => x / 100)
  const kx = useTransform(v, (x) => 120 + 90 * Math.cos(Math.PI - (x / 100) * Math.PI))
  const ky = useTransform(v, (x) => 125 - 90 * Math.sin(Math.PI - (x / 100) * Math.PI))
  const txt = useTransform(v, (x) => String(Math.round(x)))
  const [lit, setLit] = useState(-1)
  useMotionValueEvent(v, 'change', (x) => {
    const n = x > 0.5 ? Math.round((x / 100) * (TICKS - 1)) : -1
    setLit((p) => (p === n ? p : n))
  })

  return (
    <div className="relative mx-auto mt-0.5 w-full max-w-[280px]">
      <svg
        viewBox="0 0 240 136"
        className="block h-auto w-full overflow-visible"
        role="img"
        aria-label={`Bakery performance ${score} of 100`}
      >
        <defs>
          <linearGradient id={`${id}g`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#FFD4CE" />
            <stop offset=".55" stopColor="#F26673" />
            <stop offset="1" stopColor="#FFF7F4" />
          </linearGradient>
        </defs>
        <g>
          {TICK_LINES.map((t, i) => (
            <line
              key={i}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke="#FFD4CE"
              strokeWidth={2}
              strokeLinecap="round"
              style={{ opacity: i <= lit ? 0.9 : 0.2, transition: 'opacity .25s' }}
            />
          ))}
        </g>
        <path d={GAUGE_ARC} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth={16} strokeLinecap="round" />
        <motion.path
          d={GAUGE_ARC}
          fill="none"
          stroke={`url(#${id}g)`}
          strokeWidth={16}
          strokeLinecap="round"
          style={{ pathLength: len }}
        />
        <motion.circle r={10} cx={kx} cy={ky} fill="#B83249" stroke="#FFF7F4" strokeWidth={3} />
        <motion.circle r={4} cx={kx} cy={ky} fill="#FFF7F4" />
      </svg>
      <div className="absolute inset-x-0 bottom-0 grid justify-items-center gap-0.5">
        <p className="flex items-center gap-1.5">
          <motion.b className="text-[34px] font-black leading-none tracking-[-0.03em] text-white">{txt}</motion.b>
          <span
            className={`inline-flex h-5 items-center gap-0.5 rounded-full px-1.5 text-[11px] font-bold ${
              delta < 0 ? 'bg-white/20 text-[#FFD4CE]' : 'bg-white/20 text-[#DFF2E6]'
            }`}
          >
            <ArrowUp size={11} strokeWidth={2.5} className={delta < 0 ? 'rotate-180' : ''} aria-hidden="true" />
            {delta >= 0 ? '+' : '−'}
            {Math.abs(delta)}
          </span>
        </p>
        <small className="text-xs text-pink/80">of 100 points</small>
      </div>
    </div>
  )
}

function RevenueChart({
  curYear,
  curRev,
  prevRev,
  curCounts,
  currentMonthIdx,
}: {
  curYear: number
  curRev: number[]
  prevRev: number[]
  curCounts: number[]
  currentMonthIdx: number
}) {
  const [year, setYear] = useState<'cur' | 'prev'>('cur')
  const [pinned, setPinned] = useState(currentMonthIdx)
  const [shown, setShown] = useState(currentMonthIdx)
  const [capKey, setCapKey] = useState(0)
  const [entered, setEntered] = useState(false)
  const plotRef = useRef<HTMLDivElement>(null)
  const colsRef = useRef<HTMLDivElement>(null)
  const btns = useRef<(HTMLButtonElement | null)[]>([])
  const [plotHeight, setPlotHeight] = useState(232)
  const reduce = useReducedMotion()

  useEffect(() => {
    const t = window.setTimeout(() => setEntered(true), reduce ? 0 : 1100)
    return () => window.clearTimeout(t)
  }, [reduce])

  useEffect(() => {
    const el = plotRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => {
      if (e) setPlotHeight(e.contentRect.height || 232)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const data = year === 'cur' ? curRev : prevRev
  const rawMax = Math.max(1000, ...curRev, ...prevRev) * 1.15
  const step = Math.ceil(rawMax / 4 / 500) * 500
  const max = Math.max(2000, step * 4)

  const activeMonths = data.filter((_, i) => (year === 'cur' ? i <= currentMonthIdx : true))
  const avg = activeMonths.reduce((a, b) => a + b, 0) / Math.max(1, activeMonths.length)
  const total = activeMonths.reduce((a, b) => a + b, 0)
  const yr = year === 'cur' ? curYear : curYear - 1
  const v = data[shown] ?? 0
  const prevVal = prevRev[shown] ?? 0
  const yoy = year === 'cur' && prevVal > 0 ? (v - prevVal) / prevVal : null
  const barTop = (plotHeight * fillY(v, max)) / 100
  const tipY = Math.max(-8, barTop - 94)

  const nearest = (x: number) => {
    const box = colsRef.current?.getBoundingClientRect()
    if (!box || !box.width) return shown
    return Math.max(0, Math.min(11, Math.floor(((x - box.left) / box.width) * 12)))
  }

  const onKey = (i: number) => (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    const n =
      e.key === 'ArrowRight'
        ? i + 1
        : e.key === 'ArrowLeft'
          ? i - 1
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? 11
              : -1
    if (n < 0 || n > 11) return
    e.preventDefault()
    setPinned(n)
    setShown(n)
    btns.current[n]?.focus()
  }

  const glide = entered ? { duration: 0.48, ease: EXPO } : { duration: 0.65, ease: EXPO, delay: 0.55 }

  return (
    <>
      <header className="mb-3.5 flex min-h-8 flex-wrap items-center gap-x-2.5 gap-y-1">
        <h2 className="flex items-center gap-1.5 text-[16px] font-black text-coral">
          Monthly revenue <InfoDot text="Monthly non-cancelled COD order revenue." />
        </h2>
        <span className="text-[12.5px] font-bold text-ink/60 max-sm:order-3 max-sm:w-full">
          {inrRound(total)} {year === 'cur' ? 'so far this year' : `in ${curYear - 1}`}
        </span>
        <div className="ml-auto">
          <Segmented
            small
            label="Year"
            items={[
              { id: 'prev', label: String(curYear - 1) },
              { id: 'cur', label: String(curYear) },
            ]}
            value={year}
            onChange={(y) => setYear(y as 'cur' | 'prev')}
          />
        </div>
      </header>

      <div className="relative pb-7">
        <div ref={plotRef} className="relative h-[232px] max-sm:h-[206px]">
          {/* Y axis */}
          <div className="absolute inset-0 flex flex-col justify-between" aria-hidden="true">
            {Array.from({ length: 5 }, (_, i) => {
              const tickVal = max * (1 - i / 4)
              return (
                <div key={i} className="relative h-0 pl-12 max-sm:pl-10">
                  <motion.i
                    className="block origin-left border-t border-dashed border-ink/15"
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: 0.9, ease: EXPO, delay: 0.25 + i * 0.05 }}
                  />
                  <span className="absolute left-0 -top-2 w-10 text-right text-[11px] font-semibold text-ink/50 max-sm:w-9">
                    {tickVal < 1 ? '₹0' : tickVal >= 1000 ? `₹${(tickVal / 1000).toFixed(1)}k` : `₹${Math.round(tickVal)}`}
                  </span>
                </div>
              )
            })}
          </div>

          {/* Dashed average line */}
          <motion.div
            className="pointer-events-none absolute left-12 right-0 top-0 z-[2] h-0 border-t-[1.5px] border-dashed border-coral max-sm:left-10"
            initial={{ opacity: 0, y: plotHeight }}
            animate={{ opacity: 1, y: plotHeight * (1 - avg / max) }}
            transition={{ duration: 0.85, ease: EXPO, delay: entered ? 0.1 : 0.6 }}
            aria-hidden="true"
          >
            <span className="absolute -top-[21px] right-0 rounded-md bg-pink px-2 py-px text-[11px] font-bold text-berry">
              avg {inrRound(avg)}
            </span>
          </motion.div>

          {/* Bars + sliding active lens */}
          <div
            ref={colsRef}
            role="group"
            aria-label={`Monthly revenue, ${yr}. Use arrow keys to inspect each month.`}
            className="absolute inset-y-0 left-12 right-0 grid grid-cols-12 max-sm:left-10"
            onPointerMove={(e) => {
              if (e.pointerType === 'mouse') {
                const i = nearest(e.clientX)
                if (i !== shown) setShown(i)
              }
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse') setShown(pinned)
            }}
            onClick={(e) => {
              const i = nearest(e.clientX)
              setPinned(i)
              setShown(i)
              setCapKey((k) => k + 1)
            }}
          >
            {/* Gliding active bar */}
            <motion.div
              className="pointer-events-none absolute inset-y-0 left-0 z-[1] flex justify-center"
              style={{ width: 'calc(100% / 12)' }}
              initial={{ x: `${currentMonthIdx * 100}%`, opacity: 0 }}
              animate={{ x: `${shown * 100}%`, opacity: 1 }}
              transition={{ x: glide, opacity: { duration: 0.3, delay: entered ? 0 : 0.55 } }}
              aria-hidden="true"
            >
              <span className="relative h-full w-[min(30px,68%)] overflow-hidden rounded-full">
                <motion.span
                  className="absolute inset-0 rounded-full bg-gradient-to-b from-coral via-berry to-[#8D2134] shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]"
                  initial={{ y: '100%' }}
                  animate={{ y: `${fillY(v, max)}%` }}
                  transition={entered ? { duration: 0.55, ease: EXPO } : { duration: 0.75, ease: EXPO, delay: 0.55 }}
                >
                  <motion.span
                    key={capKey}
                    className="absolute left-1/2 top-[6px] -ml-[5px] h-2.5 w-2.5 rounded-full bg-white shadow-[0_0_0_4px_rgba(255,255,255,0.3)]"
                    initial={{ scale: capKey ? 1.7 : 1 }}
                    animate={{ scale: 1 }}
                    transition={{ duration: 0.5, ease: BACK }}
                  />
                </motion.span>
              </span>
            </motion.div>

            {MONTHS.map((m, i) => (
              <button
                key={m}
                ref={(el) => {
                  btns.current[i] = el
                }}
                type="button"
                tabIndex={i === pinned ? 0 : -1}
                aria-label={`${m} ${yr}: ${inrRound(data[i] ?? 0)}`}
                onFocus={() => setShown(i)}
                onBlur={() => setShown(pinned)}
                onKeyDown={onKey(i)}
                className="group relative flex h-full justify-center rounded-[10px]"
              >
                <span className="relative h-full w-[min(30px,68%)] overflow-hidden rounded-full">
                  <motion.span
                    className="absolute inset-0 rounded-full"
                    style={{
                      background:
                        'repeating-linear-gradient(-45deg,rgba(184,50,73,0.22) 0 2px,transparent 2px 7px),rgba(184,50,73,0.06)',
                    }}
                    initial={{ y: '100%' }}
                    animate={{ y: `${fillY(data[i] ?? 0, max)}%` }}
                    transition={{
                      duration: entered ? 0.7 : 0.95,
                      ease: EXPO,
                      delay: (entered ? 0.04 : 0.25) + i * 0.035,
                    }}
                  />
                </span>
                <span
                  className={`absolute -bottom-[24px] text-[11px] transition-colors ${
                    i === shown ? 'font-black text-berry' : 'font-semibold text-ink/55'
                  }`}
                >
                  {m}
                </span>
              </button>
            ))}

            {/* Floating tooltip */}
            <motion.div
              className="pointer-events-none absolute left-0 top-0 z-[3]"
              style={{ width: 'calc(100% / 12)' }}
              initial={{ x: `${currentMonthIdx * 100}%`, y: tipY, opacity: 0, scale: 0.92 }}
              animate={{ x: `${shown * 100}%`, y: tipY, opacity: 1, scale: 1 }}
              transition={{
                x: glide,
                y: glide,
                opacity: { duration: 0.3, delay: entered ? 0 : 0.75 },
                scale: { duration: 0.4, ease: BACK, delay: entered ? 0 : 0.75 },
              }}
              aria-hidden="true"
            >
              <motion.div
                className="absolute left-1/2 top-0 min-w-[162px] rounded-xl bg-berry px-3 py-2.5 text-xs text-white shadow-soft"
                initial={false}
                animate={{ x: `-${10 + (shown / 11) * 80}%` }}
                transition={glide}
              >
                <p className="mb-1.5 flex items-center justify-between gap-2 font-black">
                  <span>
                    {MONTHS[shown]} {yr}
                  </span>
                </p>
                <dl className="m-0 grid gap-1">
                  <div className="flex justify-between gap-4">
                    <dt className="text-pink/80">Revenue</dt>
                    <dd className="m-0 font-bold">{inrRound(v)}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-pink/80">Orders</dt>
                    <dd className="m-0 font-bold">{year === 'cur' ? (curCounts[shown] ?? 0) : '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-pink/80">vs last year</dt>
                    <dd className="m-0 font-bold">
                      {yoy === null ? '—' : `${yoy >= 0 ? '+' : '−'}${Math.abs(yoy * 100).toFixed(1)}%`}
                    </dd>
                  </div>
                </dl>
              </motion.div>
            </motion.div>
          </div>
        </div>
      </div>
    </>
  )
}

function Heatmap({ matrix, scope }: { matrix: number[][]; scope: AnalyticsScope }) {
  const max = Math.max(1, ...matrix.flat())
  const level = (v: number) => (v <= 0 ? 0 : Math.max(1, Math.ceil((v / max) * 4)))
  const [hot, setHot] = useState<{ r: number; c: number; x: number; y: number } | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)

  const colors = ['#EDE7E0', '#FFD4CE', '#F8A6B0', '#F26673', '#B83249']

  const show = (r: number, c: number, el: HTMLElement) => {
    const card = cardRef.current?.getBoundingClientRect()
    const rc = el.getBoundingClientRect()
    if (!card) return
    setHot({ r, c, x: rc.left - card.left + rc.width / 2, y: rc.top - card.top })
  }

  return (
    <div ref={cardRef} className="relative">
      <header className="mb-3.5 flex min-h-8 items-center gap-2.5">
        <h2 className="flex items-center gap-1.5 text-[16px] font-black text-coral">
          Orders by delivery slot <InfoDot text="Orders scheduled across weekday and delivery time window." />
        </h2>
        <div className="ml-auto flex items-center gap-1 text-[11px] font-semibold text-ink/55" aria-hidden="true">
          <span className="mx-1">0</span>
          {colors.map((bg, l) => (
            <i key={l} className="h-3.5 w-3.5 rounded" style={{ background: bg }} />
          ))}
          <span className="mx-1">{max}</span>
        </div>
      </header>

      <div
        className="grid grid-cols-[78px_repeat(7,minmax(0,1fr))] items-center gap-1.5 max-sm:grid-cols-[54px_repeat(7,minmax(0,1fr))]"
        role="img"
        aria-label="Orders heatmap by weekday and time slot"
        onPointerLeave={() => setHot(null)}
      >
        <span />
        {WEEKDAYS.map((d) => (
          <span key={d} className="text-center text-[11px] font-bold text-ink/60">
            {d}
          </span>
        ))}
        {matrix.map((row, r) => (
          <div key={r} className="contents">
            <span className="whitespace-nowrap text-[11px] font-semibold text-ink/65">
              {formatSlot(SLOT_ORDER[r] ?? '')}
            </span>
            {row.map((v, c) => (
              <span key={c} className="h-7 sm:h-8" onPointerEnter={(e) => show(r, c, e.currentTarget)}>
                <motion.i
                  key={`${scope}-${r}-${c}`}
                  className="block h-full rounded-[9px] max-sm:rounded-[7px]"
                  style={{
                    background: colors[level(v)],
                    boxShadow:
                      hot && hot.r === r && hot.c === c
                        ? '0 0 0 2px #F6F3EE, 0 0 0 3.5px #B83249'
                        : undefined,
                    transition: 'background-color .3s, box-shadow .2s',
                  }}
                  initial={{ scale: 0.6, opacity: 0.3 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.45, ease: BACK, delay: 0.1 + (r * 7 + c) * 0.012 }}
                />
              </span>
            ))}
          </div>
        ))}
      </div>

      <AnimatePresence>
        {hot && (
          <motion.div
            className="pointer-events-none absolute left-0 top-0 z-[3] grid gap-px whitespace-nowrap rounded-xl bg-berry px-3 py-1.5 text-xs text-white shadow-soft"
            initial={{ opacity: 0, scale: 0.94, x: hot.x, y: hot.y - 50 }}
            animate={{ opacity: 1, scale: 1, x: hot.x, y: hot.y - 50 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ x: { duration: 0.25, ease: BACK }, y: { duration: 0.25, ease: BACK }, default: { duration: 0.2 } }}
            style={{ translateX: '-50%' }}
            aria-hidden="true"
          >
            <b className="font-black">
              {matrix[hot.r]?.[hot.c] ?? 0} order{matrix[hot.r]?.[hot.c] === 1 ? '' : 's'}
            </b>
            <span className="text-pink/85">
              {WEEKDAYS[hot.c]}, {formatSlot(SLOT_ORDER[hot.r] ?? '')}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function Donut({
  parts,
  total,
}: {
  parts: { label: string; value: number; color: string }[]
  total: number
}) {
  const [focus, setFocus] = useState(-1)
  const safeTotal = Math.max(1, total)
  const segs = parts.reduce<{ start: number; len: number }[]>((acc, p) => {
    const start = acc.length === 0 ? 0 : acc[acc.length - 1]!.start + acc[acc.length - 1]!.len
    acc.push({ start, len: (p.value / safeTotal) * 100 })
    return acc
  }, [])
  const big = parts.reduce((b, p, j) => (p.value > (parts[b]?.value ?? 0) ? j : b), 0)
  const k = focus < 0 ? big : focus
  const activePart = parts[k]
  const GAP = 1.4

  return (
    <>
      <header className="mb-3.5 flex min-h-8 items-center">
        <h2 className="flex items-center gap-1.5 text-[16px] font-black text-coral">
          Order mix <InfoDot text="Share of orders by status group." />
        </h2>
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)_160px] items-center gap-4 max-sm:grid-cols-1">
        <div className="min-w-0">
          <p className="text-[26px] font-black leading-[1.1] tracking-[-0.02em] text-berry">
            <Count value={total} format={formatNum} duration={1.1} />
          </p>
          <p className="mt-1 text-[12px] font-semibold text-ink/60">Total matching orders</p>
          <ul className="m-0 mt-3.5 grid list-none gap-0.5 p-0">
            {parts.map((part, i) => (
              <li key={part.label}>
                <button
                  type="button"
                  aria-pressed={focus === i}
                  onPointerEnter={() => setFocus(i)}
                  onPointerLeave={() => setFocus(-1)}
                  onFocus={() => setFocus(i)}
                  onBlur={() => setFocus(-1)}
                  onClick={() => setFocus((f) => (f === i ? -1 : i))}
                  className={`-ml-2 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-opacity hover:bg-pink/50 ${
                    focus >= 0 && focus !== i ? 'opacity-45' : ''
                  }`}
                >
                  <i className="h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: part.color }} />
                  <span className="flex-1 text-[12.5px] font-semibold text-ink/80">{part.label}</span>
                  <b className="text-[12.5px] font-black text-berry">{part.value}</b>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative aspect-square w-[160px] max-sm:row-start-1 max-sm:justify-self-center">
          <svg viewBox="0 0 160 160" className="block h-full w-full overflow-visible" role="img" aria-label="Order mix">
            <circle cx="80" cy="80" r="62" fill="none" stroke="rgba(184,50,73,0.1)" strokeWidth={20} />
            {segs.map((s, i) => (
              <motion.circle
                key={parts[i]?.label ?? i}
                cx="80"
                cy="80"
                r="62"
                fill="none"
                strokeWidth={20}
                stroke={parts[i]?.color ?? '#B83249'}
                className="cursor-pointer"
                onPointerEnter={() => setFocus(i)}
                onPointerLeave={() => setFocus(-1)}
                initial={{ pathLength: 0, rotate: -90 }}
                animate={{
                  pathLength: total > 0 ? Math.max(0, s.len - GAP) / 100 : 0,
                  rotate: -90 + (s.start + GAP / 2) * 3.6,
                  opacity: focus < 0 || focus === i ? 1 : 0.3,
                  scale: focus === i ? 1.06 : 1,
                }}
                transition={{
                  pathLength: { duration: 0.9, ease: IN_OUT, delay: 0.2 + i * 0.12 },
                  rotate: { duration: 0.9, ease: IN_OUT, delay: 0.2 + i * 0.12 },
                  default: { duration: 0.35, ease: BACK },
                }}
                style={{ originX: '50%', originY: '50%' }}
              />
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
            <b className="text-[24px] font-black leading-[1.1] text-berry">
              {total > 0 && activePart ? `${Math.round((activePart.value / safeTotal) * 100)}%` : '0%'}
            </b>
            <small className="text-[11px] font-bold text-ink/65">{activePart?.label ?? 'Orders'}</small>
          </div>
        </div>
      </div>
    </>
  )
}

export default function SalesAnalytics({
  orders,
  dailyCap,
  onNotice,
}: {
  orders: OrderRecord[]
  dailyCap: number
  onNotice?: (msg: string) => void
}) {
  const nav = useNavigate()
  const [scope, setScope] = useState<AnalyticsScope>('all')
  const [exported, setExported] = useState(false)

  const today = istDate()
  const [curYearStr, curMonthStr] = today.split('-')
  const curYear = Number(curYearStr) || 2026
  const curMonthIdx = Math.max(0, Math.min(11, (Number(curMonthStr) || 1) - 1))

  const scopedOrders = useMemo(() => {
    if (scope === 'all') return orders
    if (scope === 'custom') return orders.filter((o) => o.is_custom)
    return orders.filter((o) => !o.is_custom)
  }, [orders, scope])

  const analytics = useMemo(() => {
    const valid = scopedOrders.filter((o) => o.status !== 'cancelled')
    const openOrders = valid.filter((o) => o.status !== 'delivered')
    const activeValue = openOrders.reduce((s, o) => s + Number(o.total), 0)

    const curRev = Array.from({ length: 12 }, () => 0)
    const prevRev = Array.from({ length: 12 }, () => 0)
    const curCounts = Array.from({ length: 12 }, () => 0)

    for (const o of valid) {
      const [yStr, mStr] = (o.delivery_date || o.created_at.slice(0, 10)).split('-')
      const y = Number(yStr)
      const mIdx = Number(mStr) - 1
      if (mIdx < 0 || mIdx > 11) continue
      if (y === curYear) {
        curRev[mIdx] = (curRev[mIdx] ?? 0) + Number(o.total)
        curCounts[mIdx] = (curCounts[mIdx] ?? 0) + 1
      } else if (y === curYear - 1) {
        prevRev[mIdx] = (prevRev[mIdx] ?? 0) + Number(o.total)
      }
    }

    const thisMonthRev = curRev[curMonthIdx] ?? 0
    const prevMonthRev = curMonthIdx > 0 ? curRev[curMonthIdx - 1] ?? 0 : prevRev[11] ?? 0
    const revDelta = prevMonthRev > 0 ? (thisMonthRev - prevMonthRev) / prevMonthRev : 0

    const itemsSold = valid.reduce(
      (sum, o) => sum + (o.order_items ?? []).reduce((s, i) => s + i.quantity, 0),
      0,
    )
    const aov = valid.length > 0 ? Math.round(valid.reduce((s, o) => s + Number(o.total), 0) / valid.length) : 0
    const todayBooked = valid.filter((o) => o.delivery_date === today).length

    const deliveredCount = scopedOrders.filter((o) => o.status === 'delivered').length
    const cancelledCount = scopedOrders.filter((o) => o.status === 'cancelled').length
    const inProgressCount = openOrders.length

    const completionRate = scopedOrders.length > 0 ? deliveredCount / scopedOrders.length : 1
    const cancelRate = scopedOrders.length > 0 ? cancelledCount / scopedOrders.length : 0
    const capFill = dailyCap > 0 ? Math.min(1, todayBooked / dailyCap) : 0.5
    const score = Math.max(
      40,
      Math.min(100, Math.round(58 + completionRate * 25 + capFill * 17 - cancelRate * 30)),
    )

    // Heatmap: rows = SLOT_ORDER, cols = Mon..Sun
    const matrix = SLOT_ORDER.map(() => Array.from({ length: 7 }, () => 0))
    for (const o of valid) {
      const slotIdx = SLOT_ORDER.indexOf(o.time_slot)
      if (slotIdx < 0) continue
      const dt = new Date(`${o.delivery_date}T12:00:00+05:30`)
      const jsDay = dt.getDay() // 0 Sun..6 Sat
      const col = jsDay === 0 ? 6 : jsDay - 1
      if (matrix[slotIdx]) {
        matrix[slotIdx]![col] = (matrix[slotIdx]![col] ?? 0) + 1
      }
    }

    const recent3 = [
      curRev[Math.max(0, curMonthIdx - 2)] ?? 0,
      curRev[Math.max(0, curMonthIdx - 1)] ?? 0,
      thisMonthRev,
    ]
    const recent6 = Array.from({ length: 6 }, (_, i) => {
      const m = (curMonthIdx - 5 + i + 12) % 12
      return curRev[m] ?? 0
    })
    const recentOrderTotals =
      valid.length > 0
        ? valid
            .slice(0, 8)
            .reverse()
            .map((o) => Math.max(1, Number(o.total)))
        : [0, 0, 0, 0, 0, 0]

    return {
      activeValue,
      thisMonthRev,
      revDelta,
      itemsSold,
      aov,
      todayBooked,
      curRev,
      prevRev,
      curCounts,
      recent3,
      recent6,
      recentOrderTotals,
      score,
      matrix,
      donutParts: [
        { label: 'Delivered', value: deliveredCount, color: '#B83249' },
        { label: 'Active / Baking', value: inProgressCount, color: '#F26673' },
        { label: 'Cancelled', value: cancelledCount, color: '#FFD4CE' },
      ],
      totalCount: scopedOrders.length,
    }
  }, [scopedOrders, curYear, curMonthIdx, today, dailyCap])

  function handleExport() {
    const rows: (string | number)[][] = [
      ['Happy Times Bakery', `Sales analytics (${scope})`],
      [],
      ['Metric', 'Value'],
      ['Active Orders Value (INR)', analytics.activeValue],
      ['This Month Revenue (INR)', analytics.thisMonthRev],
      ['Items Sold', analytics.itemsSold],
      ['Average Order Value (INR)', Math.round(analytics.aov)],
      ['Performance Score', analytics.score],
      [],
      ['Month', `Revenue ${curYear} (INR)`, 'Orders'],
      ...MONTHS.map((m, i) => [m, Math.round(analytics.curRev[i] ?? 0), analytics.curCounts[i] ?? 0]),
    ]
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
    try {
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `happytimes-${scope}-${curYear}.csv`
      a.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      /* ignore */
    }
    setExported(true)
    window.setTimeout(() => setExported(false), 1600)
    onNotice?.(`Exported happytimes-${scope}-${curYear}.csv`)
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="grid gap-4">
        {/* Top Filter & Export Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented label="Cake order type" items={SCOPES} value={scope} onChange={setScope} />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-berry px-4 text-xs font-bold text-white shadow-soft transition hover:opacity-95"
            >
              <motion.span
                key={String(exported)}
                initial={{ scale: 0.72 }}
                animate={{ scale: 1 }}
                transition={{ duration: 0.45, ease: BACK }}
                className="inline-flex"
              >
                {exported ? <Check size={14} aria-hidden="true" /> : <Download size={14} aria-hidden="true" />}
              </motion.span>
              Export CSV
            </button>
          </div>
        </div>

        {/* 4 Pastel Bakery KPI Tiles */}
        <section aria-label="Key figures" className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4 lg:gap-4">
          <KpiTile
            i={0}
            bgClass="bg-[#FFE6E2]"
            label="Active sales"
            tip="Total value of non-cancelled orders currently in kitchen or awaiting delivery."
            value={analytics.activeValue}
            format={inrRound}
            more="See orders"
            onMore={() => nav('/admin/orders')}
          >
            <MiniBars values={analytics.recent3} delay={0.25} />
          </KpiTile>

          <KpiTile
            i={1}
            bgClass="bg-cream"
            label="This month"
            tip="Order revenue recorded for the current month."
            value={analytics.thisMonthRev}
            format={inrRound}
            delta={analytics.revDelta}
            more="See orders"
            onMore={() => nav('/admin/orders')}
          >
            <Spark values={analytics.recent6} delay={0.25} />
          </KpiTile>

          <KpiTile
            i={2}
            bgClass="bg-[#FBEED3]"
            label="Items sold"
            tip="Total cake and brownie units ordered against a 50-unit target."
            value={analytics.itemsSold}
            format={formatNum}
            more="Menu & options"
            onMore={() => nav('/admin/menu')}
          >
            <MiniRing share={analytics.itemsSold / 50} delay={0.25} />
          </KpiTile>

          <KpiTile
            i={3}
            bgClass="bg-[#FAD3D7]"
            label="Avg order value"
            tip="Average order total across non-cancelled orders."
            value={analytics.aov}
            format={inrRound}
            more="Create coupon"
            onMore={() => nav('/admin/coupons')}
          >
            <Equaliser values={analytics.recentOrderTotals} delay={0.25} />
          </KpiTile>
        </section>

        {/* Gauge + Monthly Revenue Chart */}
        <div className="grid grid-cols-12 gap-4">
          <Land
            i={1}
            className="col-span-12 flex flex-col rounded-[22px] bg-gradient-to-br from-berry to-[#7E1D2F] p-5 text-white shadow-soft lg:col-span-4"
            label="Kitchen performance"
          >
            <header className="mb-3 flex min-h-8 items-center">
              <h2 className="flex items-center gap-1.5 font-sans text-[15px] font-black text-white">
                Kitchen score <InfoDot text="Score out of 100 from fulfilment completion, today's capacity, and cancellations." />
              </h2>
            </header>

            <Gauge score={analytics.score} delta={analytics.todayBooked} />

            <div className="mt-4 grid gap-1">
              <h3 className="font-sans text-sm font-black text-white">
                {analytics.score >= 80 ? 'Smooth kitchen flow' : 'Room to boost bookings'}
              </h3>
              <p className="text-[12.5px] text-pink/85">
                {analytics.todayBooked} / {dailyCap} slots booked today. Run a limited coupon code to fill open days.
              </p>
            </div>

            <button
              type="button"
              onClick={() => nav('/admin/coupons')}
              className="mt-auto inline-flex items-center gap-1.5 self-start pt-4 text-[12.5px] font-bold text-pink underline decoration-pink/40 underline-offset-[3px] hover:text-white"
            >
              Manage discount coupons <ArrowRight size={14} aria-hidden="true" />
            </button>
          </Land>

          <Land i={2} className="col-span-12 rounded-[22px] bg-cream p-5 shadow-soft lg:col-span-8" label="Revenue">
            <RevenueChart
              curYear={curYear}
              curRev={analytics.curRev}
              prevRev={analytics.prevRev}
              curCounts={analytics.curCounts}
              currentMonthIdx={curMonthIdx}
            />
          </Land>
        </div>

        {/* Heatmap + Donut */}
        <div className="grid grid-cols-12 gap-4">
          <Land
            i={3}
            className="col-span-12 rounded-[22px] bg-cream p-5 shadow-soft lg:col-span-7"
            label="Orders by delivery slot"
          >
            <Heatmap matrix={analytics.matrix} scope={scope} />
          </Land>

          <Land
            i={4}
            className="col-span-12 rounded-[22px] bg-cream p-5 shadow-soft lg:col-span-5"
            label="Order mix"
          >
            <Donut parts={analytics.donutParts} total={analytics.totalCount} />
          </Land>
        </div>
      </div>
    </MotionConfig>
  )
}
