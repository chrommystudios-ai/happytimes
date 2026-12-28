import { motion, useReducedMotion } from 'framer-motion'

const CONFETTI = Array.from({ length: 24 }, (_, i) => ({
  id: i,
  x: ((i * 37) % 90) + 5, // spread across 5%..95%
  delay: (i % 6) * 0.12,
  dur: 2.2 + (i % 4) * 0.35,
  size: 7 + (i % 4) * 3,
  rotate: (i % 2 === 0 ? 1 : -1) * (120 + (i % 5) * 40),
  color: ['#F26673', '#B83249', '#FFD4CE', '#FECCC5', '#F6F3EE'][i % 5],
}))

export default function OrderCelebration({ play = true }: { play?: boolean }) {
  const reduced = useReducedMotion()
  const animate = play && !reduced

  return (
    <div className="relative mx-auto flex h-64 w-full max-w-md items-center justify-center overflow-hidden rounded-card bg-pink/60">
      {/* Pink confetti */}
      {animate &&
        CONFETTI.map((c) => (
          <motion.span
            key={c.id}
            aria-hidden="true"
            initial={{ y: -30, opacity: 0, rotate: 0, scale: 0.6 }}
            animate={{
              y: [0, 270],
              opacity: [0, 1, 1, 0],
              rotate: c.rotate,
              scale: [0.6, 1, 0.9],
            }}
            transition={{
              duration: c.dur,
              delay: 0.35 + c.delay,
              repeat: 1,
              ease: 'easeOut',
            }}
            style={{
              position: 'absolute',
              top: 0,
              left: `${c.x}%`,
              width: c.size,
              height: c.size * 0.65,
              borderRadius: c.id % 3 === 0 ? '9999px' : '2px',
              backgroundColor: c.color,
            }}
          />
        ))}

      {/* Animated cake + candle lighting */}
      <svg
        viewBox="0 0 220 200"
        role="img"
        aria-label="Celebration cake with lit candle"
        className="relative z-10 h-52 w-56"
      >
        {/* Plate */}
        <motion.ellipse
          cx="110"
          cy="176"
          rx="84"
          ry="11"
          fill="#F6F3EE"
          stroke="#333"
          strokeWidth="2"
          initial={!animate ? false : { scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.3 }}
        />

        {/* Bottom sponge tier */}
        <motion.g
          initial={!animate ? false : { y: -30, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.15, type: 'spring', stiffness: 220, damping: 16 }}
        >
          <rect x="46" y="128" width="128" height="44" rx="10" fill="#6B3F2A" stroke="#333" strokeWidth="2" />
          <path
            d="M44 128h132v14c-10 8-16 8-24 0s-14-8-22 0-14 8-20 0-14-8-22 0-14 8-22 0-14-8-22 0z"
            fill="#F6F3EE"
            stroke="#333"
            strokeWidth="2"
          />
        </motion.g>

        {/* Top sponge tier */}
        <motion.g
          initial={!animate ? false : { y: -35, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.32, type: 'spring', stiffness: 220, damping: 16 }}
        >
          <rect x="66" y="88" width="88" height="40" rx="10" fill="#6B3F2A" stroke="#333" strokeWidth="2" />
          <path
            d="M64 88h92v13c-8 7-12 7-18 0s-12-7-18 0-12 7-18 0-12-7-20 0-12 7-18 0z"
            fill="#F26673"
            stroke="#333"
            strokeWidth="2"
          />
        </motion.g>

        {/* Cherries */}
        {[82, 138].map((cx, i) => (
          <motion.circle
            key={cx}
            cx={cx}
            cy="84"
            r="6.5"
            fill="#B83249"
            stroke="#333"
            strokeWidth="2"
            initial={!animate ? false : { scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.48 + i * 0.08, type: 'spring', stiffness: 300 }}
          />
        ))}

        {/* Candle stick */}
        <motion.g
          initial={!animate ? false : { y: -24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.6, duration: 0.3 }}
        >
          <rect x="106" y="54" width="8" height="34" rx="3" fill="#F6F3EE" stroke="#333" strokeWidth="2" />
          <path d="M106 66l8-4M106 76l8-4" stroke="#F26673" strokeWidth="2" />
          <line x1="110" y1="54" x2="110" y2="47" stroke="#333" strokeWidth="2" strokeLinecap="round" />
        </motion.g>

        {/* Glow + Flame lighting up */}
        <motion.circle
          cx="110"
          cy="39"
          r="15"
          fill="#FBBF24"
          initial={!animate ? { opacity: 0.25 } : { opacity: 0, scale: 0 }}
          animate={!animate ? { opacity: 0.25 } : { opacity: [0, 0.45, 0.25], scale: [0, 1.25, 1] }}
          transition={{ delay: 0.85, duration: 0.6 }}
        />
        <motion.path
          d="M110 26c5 7 7 11 7 15a7 7 0 0 1-14 0c0-4 2-8 7-15z"
          fill="#F59E0B"
          stroke="#B83249"
          strokeWidth="1.2"
          style={{ transformOrigin: '110px 46px' }}
          initial={!animate ? false : { scale: 0, opacity: 0 }}
          animate={
            !animate
              ? { scale: 1, opacity: 1 }
              : { scale: [0, 1.25, 1, 1.06, 0.96, 1], opacity: 1, rotate: [0, -3, 3, -2, 0] }
          }
          transition={{
            delay: 0.85,
            duration: 1.6,
            repeat: !animate ? 0 : Infinity,
            repeatDelay: 0.2,
          }}
        />
        <motion.ellipse
          cx="110"
          cy="40"
          rx="2.6"
          ry="4.5"
          fill="#FEF08A"
          initial={!animate ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.9 }}
        />
      </svg>
    </div>
  )
}
