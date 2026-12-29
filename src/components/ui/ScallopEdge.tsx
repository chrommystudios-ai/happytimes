import { useId, useLayoutEffect, useRef, useState } from 'react'

interface Props {
  /** Text colour class whose colour fills the scallops (default cream). */
  className?: string
  /** Flip vertically so semicircles rise from below instead of hanging. */
  flip?: boolean
}

/** Cream semicircles hanging down over the section below. Reusable. */
export default function ScallopEdge({ className = 'text-cream', flip = false }: Props) {
  const uid = useId().replace(/:/g, '')
  const patternId = `scallop-${uid}`
  const svgRef = useRef<SVGSVGElement>(null)
  const [cols, setCols] = useState(0)

  useLayoutEffect(() => {
    const el = svgRef.current
    if (!el) return
    const update = () => {
      const w = el.clientWidth
      if (w > 0) setCols(Math.max(4, Math.round(w / 40)))
    }
    update()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const vbWidth = cols > 0 ? cols * 40 : undefined

  return (
    <svg
      ref={svgRef}
      aria-hidden="true"
      focusable="false"
      width="100%"
      height="20"
      viewBox={vbWidth ? `0 0 ${vbWidth} 20` : undefined}
      preserveAspectRatio="none"
      className={`block w-full ${flip ? 'rotate-180' : ''} ${className}`}
    >
      <defs>
        <pattern id={patternId} width="40" height="20" patternUnits="userSpaceOnUse">
          <path d="M0 0h40a20 20 0 0 1-40 0z" fill="currentColor" />
        </pattern>
      </defs>
      <rect width={vbWidth ?? '100%'} height="20" fill={`url(#${patternId})`} />
    </svg>
  )
}
