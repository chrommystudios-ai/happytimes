import { useId } from 'react'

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

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="100%"
      height="20"
      className={`block w-full ${flip ? 'rotate-180' : ''} ${className}`}
    >
      <defs>
        <pattern id={patternId} width="40" height="20" patternUnits="userSpaceOnUse">
          <path d="M0 0h40a20 20 0 0 1-40 0z" fill="currentColor" />
        </pattern>
      </defs>
      <rect width="100%" height="20" fill={`url(#${patternId})`} />
    </svg>
  )
}
