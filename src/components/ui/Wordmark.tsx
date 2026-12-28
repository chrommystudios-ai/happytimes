/** Cake slice with a cherry, dark outline. */
export function LogoIcon({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className} fill="none" stroke="#333" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
      <path d="M6 28 42 20v14l-36 8z" fill="#F6F3EE" />
      <path d="M6 28 42 20l-4-6L10 22z" fill="#F26673" />
      <path d="M6 28v14M42 20v14" />
      <path d="M6 34l36-8" />
      <path d="M24 17c0-5 2-8 6-10" />
      <circle cx="22" cy="17" r="4.5" fill="#B83249" />
    </svg>
  )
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
          big ? 'text-xs tracking-[0.26em] sm:text-sm sm:tracking-[0.35em]' : 'text-[8px] tracking-[0.25em] sm:text-[9px] sm:tracking-[0.3em]'
        }`}
      >
        Cakes and Brownies
      </span>
    </span>
  )
}
