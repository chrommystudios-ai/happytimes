import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { Check, Download } from 'lucide-react'
import {
  AnimatePresence,
  animate,
  motion,
  useInView,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
} from 'framer-motion'

export interface ReceiptItem {
  name: string
  quantity?: number
  /** Unit price */
  price: number
  detail?: string
}

export interface ReceiptPrinterProps {
  store?: string
  address?: string
  date?: string
  orderNumber?: string
  /** Right of the order number (e.g. time slot) */
  slotLabel?: string
  customerName?: string
  fulfillmentType?: 'delivery' | 'pickup'
  message?: string
  items?: ReceiptItem[]
  subtotal?: number
  discountAmount?: number
  couponCode?: string | null
  deliveryFee?: number
  total?: number
  autoPrint?: boolean
  onPrint?: (total: number) => void
  onTear?: () => void
  className?: string
}

type Phase = 'idle' | 'printing' | 'printed' | 'torn' | 'leaving'

const TEAR = 74
const HOLD = 0.24
const REST = { y: 30, r: -2.2 }
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const cn = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(' ')

const TEETH_DOWN = 'conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg)'
const TEETH_UP = 'conic-gradient(from 135deg at top,#0000,#000 1deg 89deg,#0000 90deg)'

const LINES = 21
const feed = (() => {
  const at = [0]
  const times = [0]
  const weight = Array.from(
    { length: LINES },
    (_, i) => 1 + ((i * 7) % 5) * 0.13 + (i === 4 || i === 11 || i === 16 ? 0.9 : 0),
  )
  const sum = weight.reduce((a, b) => a + b, 0)
  let t = 0
  weight.forEach((w, i) => {
    at.push((i + 1) / LINES, (i + 1) / LINES)
    times.push((t + Math.min(0.62, w * 0.6)) / sum, i === LINES - 1 ? 1 : (t + w) / sum)
    t += w
  })
  return { at, times }
})()

const formatINR = (v: number) =>
  `₹${Math.round(v).toLocaleString('en-IN')}`

export function ReceiptPrinter({
  store = 'Happy Times',
  address = 'Cakes & Brownies',
  date = '',
  orderNumber = 'HT-000000',
  slotLabel = 'COD',
  customerName,
  fulfillmentType = 'delivery',
  message = 'Freshly baked for your celebration!',
  items = [],
  subtotal: subtotalProp,
  discountAmount = 0,
  couponCode,
  deliveryFee = 0,
  total: totalProp,
  autoPrint = true,
  onPrint,
  onTear,
  className,
}: ReceiptPrinterProps) {
  const reduce = useReducedMotion()
  const root = useRef<HTMLDivElement>(null)
  const seen = useInView(root, { once: true, amount: 0.25 })
  const [phase, setPhase] = useState<Phase>('idle')
  const [exported, setExported] = useState(false)
  const now = useRef<Phase>('idle')
  const go = (p: Phase) => {
    now.current = p
    setPhase(p)
  }

  const seed = [...orderNumber].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7)
  const computedSub = items.reduce((s, i) => s + i.price * (i.quantity ?? 1), 0)
  const subtotal = subtotalProp ?? computedSub
  const total = totalProp ?? Math.max(0, subtotal - discountAmount) + deliveryFee

  const amount = useMotionValue(total)
  const amountText = useTransform(amount, (v) => formatINR(v))
  useEffect(() => {
    if (reduce) {
      amount.set(total)
      return
    }
    const a = animate(amount, total, { duration: 0.35, ease: [0.23, 1, 0.32, 1] })
    return () => a.stop()
  }, [total, amount, reduce])

  const fed = useMotionValue(0)
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const r = useMotionValue(0)
  const fade = useMotionValue(1)
  const grip = useMotionValue(0)
  const paper = useTransform(
    [fed, x, y, r],
    ([f, dx, dy, deg]: number[]) =>
      `translate(${dx.toFixed(2)}px, calc(${((f - 1) * 100).toFixed(2)}% + ${dy.toFixed(2)}px)) rotate(${deg.toFixed(2)}deg)`,
  )

  const print = useCallback(() => {
    if (now.current !== 'idle') return
    onPrint?.(total)
    if (reduce) {
      fed.set(1)
      go('printed')
      return
    }
    go('printing')
    animate(fed, feed.at, {
      duration: 2.1,
      times: feed.times,
      ease: 'linear',
      onComplete: () => go('printed'),
    })
  }, [fed, onPrint, reduce, total])

  const started = useRef(false)
  useEffect(() => {
    if (!autoPrint || !seen || started.current) return
    const id = window.setTimeout(() => {
      started.current = true
      print()
    }, 300)
    return () => window.clearTimeout(id)
  }, [autoPrint, seen, print])

  const settle = (vx = 0, vy = 0) => {
    const s = reduce ? { duration: 0 } : { type: 'spring' as const, duration: 0.55, bounce: 0.24 }
    animate(y, REST.y, { ...s, velocity: vy })
    animate(x, 0, { ...s, velocity: vx })
    animate(r, REST.r, s)
  }

  const tear = () => {
    go('torn')
    if ('vibrate' in navigator) navigator.vibrate?.([8, 14, 12])
    onTear?.()
  }

  const next = () => {
    go('leaving')
    const out = {
      duration: reduce ? 0.12 : 0.24,
      ease: [0.4, 0, 0.8, 0.6] as [number, number, number, number],
    }
    if (!reduce) animate(y, REST.y + 90, out)
    animate(fade, 0, {
      ...out,
      onComplete: () => {
        fed.set(0)
        x.set(0)
        y.set(0)
        r.set(0)
        fade.set(1)
        go('idle')
        window.setTimeout(() => print(), 120)
      },
    })
  }

  const drag = useRef<{
    id: number
    sx: number
    sy: number
    bx: number
    by: number
    dx: number
    dy: number
    free: boolean
    held: number
  } | null>(null)

  const follow = () => {
    const d = drag.current
    if (!d) return
    if (!d.free) {
      const pull = d.dy < 0 ? d.dy * 0.06 : d.dy * HOLD
      y.set(pull)
      x.set(d.dx * 0.03)
      r.set(clamp(-d.dx * 0.014 * clamp(d.dy / TEAR, 0, 1), -2.4, 2.4))
    } else {
      const g = grip.get()
      y.set(d.by + d.dy - g * d.held)
      x.set(d.bx + d.dx * (1 - g * 0.97))
      r.set(clamp(d.dx * 0.035, -9, 9) * (1 - g) + r.get() * g)
    }
  }
  useMotionValueEvent(grip, 'change', follow)

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if ((phase !== 'printed' && phase !== 'torn') || drag.current || (e.pointerType === 'mouse' && e.button !== 0)) return
    e.currentTarget.setPointerCapture(e.pointerId)
    ;[x, y, r].forEach((m) => m.stop())
    grip.stop()
    grip.set(0)
    drag.current = {
      id: e.pointerId,
      sx: e.clientX,
      sy: e.clientY,
      bx: x.get(),
      by: phase === 'torn' ? y.get() : 0,
      dx: 0,
      dy: 0,
      free: phase === 'torn',
      held: 0,
    }
  }

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    d.dx = e.clientX - d.sx
    d.dy = e.clientY - d.sy
    if (!d.free && d.dy > TEAR) {
      d.held = d.dy * (1 - HOLD)
      d.free = true
      grip.set(1)
      if (reduce) grip.set(0)
      else animate(grip, 0, { type: 'spring', duration: 0.32, bounce: 0.2 })
      tear()
    }
    follow()
  }

  const up = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    grip.stop()
    if (d.free) return settle(x.getVelocity(), y.getVelocity())
    const s = { type: 'spring' as const, duration: 0.4, bounce: 0.3 }
    animate(y, 0, s)
    animate(x, 0, s)
    animate(r, 0, s)
  }

  const action = {
    idle: 'Print receipt',
    printing: 'Printing…',
    printed: 'Tear off receipt',
    torn: 'Reprint receipt',
    leaving: 'Reprint receipt',
  }[phase]

  const press = () => {
    if (phase === 'idle') print()
    else if (phase === 'printed') {
      tear()
      settle(0, 260)
    } else if (phase === 'torn') next()
  }

  const status = {
    idle: 'Ready',
    printing: 'Printing',
    printed: 'Pull to tear',
    torn: 'Thank you',
    leaving: 'Ready',
  }[phase]

  const isPickup = fulfillmentType === 'pickup'
  const out = phase === 'printed' || phase === 'torn'
  const cut = phase === 'torn' || phase === 'leaving'
  const rule = 'my-3 border-t border-dashed border-[#333]/30'
  const line = 'flex justify-between gap-4'

  function handleExportReceipt() {
    const scale = 2
    const w = 360
    const linesCount = Math.max(1, items.length) * 2
    const h = 360 + linesCount * 20
    const canvas = document.createElement('canvas')
    canvas.width = w * scale
    canvas.height = h * scale
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.scale(scale, scale)
    ctx.fillStyle = '#F6F3EE'
    ctx.fillRect(0, 0, w, h)

    ctx.fillStyle = '#B83249'
    ctx.font = 'bold 22px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.fillText(store, w / 2, 42)

    ctx.fillStyle = '#555555'
    ctx.font = '11px sans-serif'
    ctx.fillText(address.slice(0, 56), w / 2, 62)

    let py = 86
    const drawRule = () => {
      ctx.strokeStyle = 'rgba(51,51,51,0.28)'
      ctx.setLineDash([4, 4])
      ctx.beginPath()
      ctx.moveTo(24, py)
      ctx.lineTo(w - 24, py)
      ctx.stroke()
      ctx.setLineDash([])
      py += 20
    }
    const drawRow = (left: string, right: string, bold = false, color = '#333333') => {
      ctx.fillStyle = color
      ctx.font = `${bold ? 'bold ' : ''}12px monospace`
      ctx.textAlign = 'left'
      ctx.fillText(left.slice(0, 28), 24, py)
      ctx.textAlign = 'right'
      ctx.fillText(right, w - 24, py)
      py += 20
    }

    drawRule()
    drawRow(orderNumber, slotLabel, true)
    if (date) drawRow(date, '')
    if (customerName) drawRow(`For: ${customerName}`, '')
    drawRule()

    if (items.length > 0) {
      for (const i of items) {
        drawRow(`${i.quantity ?? 1}x ${i.name}`, formatINR(i.price * (i.quantity ?? 1)), true)
        if (i.detail) {
          ctx.fillStyle = '#666666'
          ctx.font = '11px monospace'
          ctx.textAlign = 'left'
          ctx.fillText(i.detail, 24, py - 4)
          py += 16
        }
      }
    } else {
      drawRow('Bakery order', formatINR(subtotal), true)
    }

    drawRule()
    drawRow('Subtotal', formatINR(subtotal))
    if (discountAmount > 0) {
      drawRow(`Discount${couponCode ? ` (${couponCode})` : ''}`, `-${formatINR(discountAmount)}`, true, '#B83249')
    }
    drawRow(
      isPickup ? 'Self-Pickup' : 'Delivery fee',
      isPickup ? 'Free (₹0)' : deliveryFee > 0 ? formatINR(deliveryFee) : 'Free',
    )
    py += 4
    drawRow(isPickup ? 'Total (Pay at Pickup)' : 'Total (COD)', formatINR(total), true, '#B83249')

    // Barcode
    py += 8
    const startX = 24
    const barUnit = (w - 48) / 55
    ctx.fillStyle = '#333333'
    for (let i = 0; i < 55; i++) {
      const bw = [1.3, 2.6, 1.3, 3.2, 0, 2][(i * 13 + seed + ((i * i) % 7)) % 6] ?? 1.3
      if (bw > 0) ctx.fillRect(startX + i * barUnit, py, bw, 32)
    }
    py += 50
    ctx.fillStyle = '#555555'
    ctx.font = '11px monospace'
    ctx.textAlign = 'center'
    ctx.fillText(message, w / 2, py)

    const link = document.createElement('a')
    link.download = `HappyTimes-Receipt-${orderNumber}.png`
    link.href = canvas.toDataURL('image/png')
    link.click()

    setExported(true)
    window.setTimeout(() => setExported(false), 1600)
  }

  return (
    <div ref={root} className={cn('relative mx-auto w-full max-w-[340px] select-none pb-10', className)}>
      {/* Berry-themed Bakery Receipt Printer Body */}
      <motion.div
        className="relative rounded-[28px] bg-[linear-gradient(180deg,#C93C55,#B83249_46%,#7E1D2F)] p-4 pb-9 text-[#FFF5F3] shadow-[inset_0_1.5px_0_rgba(255,255,255,0.38),inset_0_-3px_6px_rgba(0,0,0,0.35),0_26px_42px_-22px_rgba(126,29,47,0.75)]"
        animate={{ y: phase === 'printing' && !reduce ? [0, 0.7, 0, 0.5, 0] : 0 }}
        transition={phase === 'printing' ? { duration: 0.22, repeat: Infinity, ease: 'linear' } : { duration: 0.1 }}
      >
        {/* LED Display */}
        <div className="flex h-[74px] items-center justify-between rounded-[18px] bg-[#360912] px-4 shadow-[inset_0_2px_7px_rgba(0,0,0,0.85),0_1px_0_rgba(255,255,255,0.18)]">
          <div>
            <p className="text-[12px] font-bold text-[#F8B6B0]">{isPickup ? 'Total (Pickup)' : 'Total (COD)'}</p>
            <motion.p className="text-[26px] font-black leading-8 tracking-[-0.03em] tabular-nums text-[#FFF5F3]">
              {amountText}
            </motion.p>
          </div>
          <p role="status" className="flex items-center gap-2 text-[12.5px] font-bold text-[#F8B6B0]">
            {status}
            <span
              aria-hidden
              className={cn(
                'h-2 w-2 rounded-full transition-[background-color,box-shadow] duration-200',
                phase === 'printing'
                  ? 'animate-pulse bg-[#ffc14d] shadow-[0_0_8px_#ffc14d]'
                  : 'bg-[#6fd3b0] shadow-[0_0_8px_#6fd3b0]',
              )}
            />
          </p>
        </div>

        {/* Tactile Actions: Print/Tear + Export */}
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={press}
            aria-disabled={phase === 'printing' || phase === 'leaving'}
            className={cn(
              'relative h-[48px] flex-1 overflow-hidden rounded-[15px] bg-[linear-gradient(180deg,#FFFDF9,#F6F3EE)] text-[14px] font-black tracking-[-0.01em] text-berry shadow-[inset_0_1px_0_#fff,0_3px_0_#59101E,0_10px_16px_-6px_rgba(0,0,0,0.45)] outline-none transition-[transform,box-shadow] duration-100 active:translate-y-[2px] active:shadow-[inset_0_1px_0_#fff,0_1px_0_#59101E,0_4px_8px_-4px_rgba(0,0,0,0.45)] focus-visible:ring-2 focus-visible:ring-white',
              phase === 'printing' && 'cursor-default',
            )}
          >
            <AnimatePresence initial={false}>
              <motion.span
                key={action}
                className={cn('absolute inset-0 grid place-items-center', phase === 'printing' && 'text-berry/65')}
                initial={{ opacity: 0, y: reduce ? 0 : 10, filter: 'blur(3px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: reduce ? 0 : -10, filter: 'blur(3px)' }}
                transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
              >
                {action}
              </motion.span>
            </AnimatePresence>
          </button>

          <button
            type="button"
            onClick={handleExportReceipt}
            aria-label="Export receipt as PNG"
            className="inline-flex h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-[15px] bg-[#360912] px-3.5 text-xs font-black text-[#FFF5F3] shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_3px_0_#1D0308] transition active:translate-y-[2px] active:shadow-[0_1px_0_#1D0308] hover:bg-[#4B0E1A]"
          >
            {exported ? <Check size={15} className="text-[#6fd3b0]" aria-hidden="true" /> : <Download size={15} aria-hidden="true" />}
            <span>{exported ? 'Saved' : 'Export'}</span>
          </button>
        </div>

        {/* Paper Slot */}
        <div
          aria-hidden
          className="absolute inset-x-6 bottom-[13px] h-[11px] rounded-full bg-[#24040A] shadow-[inset_0_2px_4px_#000,0_1px_0_rgba(255,255,255,0.22)]"
        >
          {cut && (
            <span
              className="absolute inset-x-[15px] top-[5px] h-[8px] bg-[#F6F3EE]"
              style={{
                mask: `${TEETH_DOWN} 50%/9px 100%`,
                WebkitMask: `${TEETH_DOWN} 50%/9px 100%`,
              }}
            />
          )}
        </div>
      </motion.div>

      {/* Receipt Paper */}
      <div className="relative -mt-[19px] px-[34px]" style={{ clipPath: 'inset(0 -80px -280px -80px)' }}>
        <motion.div
          role="group"
          aria-label={`Receipt from ${store}`}
          aria-hidden={!out}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          style={{ transform: paper, opacity: fade, transformOrigin: '50% 0%' }}
          className={cn(
            'will-change-transform',
            out && 'cursor-grab active:cursor-grabbing',
            phase === 'printed' ? 'touch-none' : 'touch-pan-y',
          )}
        >
          <div className="[filter:drop-shadow(0_1px_1px_rgba(40,15,20,0.2))_drop-shadow(0_16px_16px_rgba(40,15,20,0.2))]">
            {!cut && <span aria-hidden className="absolute inset-x-0 -top-12 h-[49px] bg-[#F6F3EE]" />}
            <div
              className="relative bg-[linear-gradient(180deg,#F6F3EE,#FFFDF9_40%,#F6F3EE)] px-5 pb-8 pt-7 font-mono text-[12px] leading-[19px] text-[#333333]"
              style={
                cut
                  ? {
                      mask: `${TEETH_UP} top/9px 51% repeat-x,${TEETH_DOWN} bottom/9px 51% repeat-x`,
                      WebkitMask: `${TEETH_UP} top/9px 51% repeat-x,${TEETH_DOWN} bottom/9px 51% repeat-x`,
                    }
                  : {
                      mask: `${TEETH_DOWN} 50%/9px 100%`,
                      WebkitMask: `${TEETH_DOWN} 50%/9px 100%`,
                    }
              }
            >
              <p className="text-center font-brand text-[20px] font-black leading-6 tracking-[-0.02em] text-berry">
                {store}
              </p>
              <p className="mt-0.5 text-center text-[11px] text-[#333]/75">{address}</p>
              <div className={rule} />
              <p className={line}>
                <span className="font-bold">{orderNumber}</span>
                <span>{slotLabel}</span>
              </p>
              {date && <p className="text-[11px]">{date}</p>}
              {customerName && <p className="truncate text-[11px]">For: {customerName}</p>}
              <div className={rule} />
              {items.length > 0 ? (
                items.map((i, idx) => (
                  <div key={`${i.name}-${idx}`} className="mb-1">
                    <p className={line}>
                      <span className="truncate font-semibold">
                        {i.quantity ?? 1}× {i.name}
                      </span>
                      <span className="shrink-0 tabular-nums">{formatINR(i.price * (i.quantity ?? 1))}</span>
                    </p>
                    {i.detail && <p className="truncate text-[10px] text-[#333]/65">{i.detail}</p>}
                  </div>
                ))
              ) : (
                <p className={line}>
                  <span>Bakery order</span>
                  <span className="tabular-nums">{formatINR(subtotal)}</span>
                </p>
              )}
              <div className={rule} />
              <p className={line}>
                <span>Subtotal</span>
                <span className="tabular-nums">{formatINR(subtotal)}</span>
              </p>
              {discountAmount > 0 && (
                <p className={cn(line, 'font-bold text-berry')}>
                  <span>Discount{couponCode ? ` (${couponCode})` : ''}</span>
                  <span className="tabular-nums">-{formatINR(discountAmount)}</span>
                </p>
              )}
              <p className={line}>
                <span>{isPickup ? 'Self-Pickup' : 'Delivery fee'}</span>
                <span className="tabular-nums">
                  {isPickup ? 'Free (₹0)' : deliveryFee > 0 ? formatINR(deliveryFee) : 'Free'}
                </span>
              </p>
              <p className={cn(line, 'mt-1.5 text-[16px] font-bold leading-6 text-berry')}>
                <span>{isPickup ? 'Total (Pay at Pickup)' : 'Total (COD)'}</span>
                <span className="tabular-nums tracking-[-0.02em]">{formatINR(total)}</span>
              </p>
              <svg viewBox="0 0 220 34" preserveAspectRatio="none" className="mt-4 h-[32px] w-full" aria-hidden>
                {Array.from({ length: 55 }, (_, i) => (
                  <rect
                    key={i}
                    x={i * 4}
                    width={[1.3, 2.6, 1.3, 3.2, 0, 2][(i * 13 + seed + ((i * i) % 7)) % 6]}
                    height={32}
                    fill="#333333"
                  />
                ))}
              </svg>
              <p className="mt-2 text-center text-[11px]">{message}</p>
            </div>
          </div>
        </motion.div>
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute inset-x-[34px] top-0 h-[18px] bg-[linear-gradient(180deg,rgba(40,12,18,0.42),rgba(40,12,18,0))] transition-opacity duration-150',
            (phase === 'idle' || cut) && 'opacity-0',
          )}
        />
      </div>
    </div>
  )
}

export default ReceiptPrinter
