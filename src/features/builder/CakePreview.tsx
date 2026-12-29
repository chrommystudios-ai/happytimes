import { CAKE_COLOURS } from './colours'

interface Props {
  shape: string
  tiers: number
  colour: string
  chocolate: boolean
  toppings: string[]
  message: string
  candles: boolean
}

/** Simple live SVG preview that reflects the builder choices. */
export default function CakePreview({ shape, tiers, colour, chocolate, toppings, message, candles }: Props) {
  const frost = CAKE_COLOURS[colour] ?? '#FFFDF8'
  const sponge = chocolate ? '#5A3322' : '#E9C58F'
  const heart = shape === 'Heart'
  const square = shape === 'Square'
  const layers = Array.from({ length: tiers })
  const minY = heart ? 18 : Math.max(0, 175 - (tiers - 1) * 55 - (candles ? 56 : 20))
  return (
    <svg viewBox={`0 ${minY} 240 ${220 - minY}`} role="img" aria-label={`${tiers} tier ${shape} cake preview`} className="mx-auto w-full max-w-[260px]">
      <ellipse cx="120" cy="205" rx="105" ry="10" fill="#F6F3EE" />
      {layers.map((_, i) => {
        const w = 150 - i * 36
        const y = 175 - i * 55
        return (
          <g key={i} stroke="#333" strokeWidth="2" strokeLinejoin="round">
            <rect x={120 - w / 2} y={y} width={w} height="45" rx={square ? 4 : 14} fill={sponge} />
            <rect x={120 - w / 2 - 3} y={y - 4} width={w + 6} height="20" rx={square ? 4 : 10} fill={frost} />
            {heart && i === tiers - 1 && <path d="M120 38c-8-14-26-6-20 8 4 8 20 16 20 16s16-8 20-16c6-14-12-22-20-8z" fill={frost} />}
          </g>
        )
      })}
      {toppings.includes('Sprinkles') && [0, 1, 2, 3, 4, 5].map((n) => (
        <rect key={n} x={80 + n * 14} y={175 - (tiers - 1) * 55 - 14} width="8" height="3" rx="1.5" fill={['#F26673', '#FBE38E', '#9CC8F0'][n % 3]} />
      ))}
      {toppings.includes('Fresh Berries') && [0, 1, 2].map((n) => (
        <circle key={n} cx={100 + n * 20} cy={175 - (tiers - 1) * 55 - 14} r="7" fill="#B83249" stroke="#333" strokeWidth="2" />
      ))}
      {candles && [0, 1].map((n) => (
        <g key={n}><rect x={108 + n * 24} y={175 - (tiers - 1) * 55 - 40} width="5" height="24" fill="#F26673" stroke="#333" /><ellipse cx={110.5 + n * 24} cy={175 - (tiers - 1) * 55 - 46} rx="3" ry="5" fill="#FBBF24" /></g>
      ))}
      {message && (
        <text x="120" y="193" textAnchor="middle" fontSize="11" fill="#fff" stroke="#333" strokeWidth="0.4">{message.slice(0, 30)}</text>
      )}
    </svg>
  )
}
