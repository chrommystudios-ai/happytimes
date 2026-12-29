/** Happy Times Bakes emblem mark. */
export function LogoIcon({ className = 'h-9 w-9' }: { className?: string }) {
  return <img src="/logo.png" alt="" aria-hidden="true" className={`object-contain ${className}`} />
}

export default function Wordmark({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const big = size === 'lg'
  return (
    <span className="inline-flex flex-col items-center leading-none">
      <span
        className={`font-brand font-black text-coral ${big ? 'text-4xl sm:text-6xl' : 'text-xl sm:text-2xl'}`}
        style={{ fontVariationSettings: '"SOFT" 100' }}
      >
        Happy Times
      </span>
      <span
        className={`mt-1 font-sans font-medium uppercase text-ink ${
          big ? 'text-[11px] tracking-[0.18em] sm:text-sm sm:tracking-[0.28em]' : 'text-[8px] tracking-[0.14em] sm:text-[9px] sm:tracking-[0.22em]'
        }`}
      >
        Cakes, Brownies &amp; Cupcakes
      </span>
    </span>
  )
}
