import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Cookie, SlidersHorizontal, X } from 'lucide-react'
import {
  getCookieConsent,
  hasDecidedCookies,
  OPEN_COOKIE_BANNER_EVENT,
  setCookieConsent,
} from '../lib/consent'

export default function CookieConsent() {
  const [visible, setVisible] = useState(() => !hasDecidedCookies())
  const [customize, setCustomize] = useState(false)
  const [functional, setFunctional] = useState(() => getCookieConsent()?.functional ?? false)
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onOpen = () => {
      setFunctional(getCookieConsent()?.functional ?? false)
      setCustomize(true)
      setVisible(true)
    }
    window.addEventListener(OPEN_COOKIE_BANNER_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_COOKIE_BANNER_EVENT, onOpen)
  }, [])

  useEffect(() => {
    if (!visible || !customize) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && hasDecidedCookies()) {
        setVisible(false)
        setCustomize(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [visible, customize])

  function handleDecision(allowFunctional: boolean) {
    setCookieConsent(allowFunctional)
    setFunctional(allowFunctional)
    setCustomize(false)
    setVisible(false)
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          ref={dialogRef}
          role="region"
          aria-label="Cookie and browser storage preferences"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="fixed bottom-24 left-3 right-3 z-50 mx-auto max-w-xl rounded-[22px] border border-berry/20 bg-cream p-4 text-ink shadow-[0_14px_36px_-10px_rgba(51,51,51,0.32)] md:bottom-5 md:left-5 md:right-auto md:p-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-pink text-berry">
                <Cookie size={16} aria-hidden="true" />
              </span>
              <h2 className="font-sans text-sm font-black text-berry">Your cookie &amp; storage choices</h2>
            </div>

            {hasDecidedCookies() && (
              <button
                type="button"
                aria-label="Close cookie preferences"
                onClick={() => {
                  setVisible(false)
                  setCustomize(false)
                }}
                className="grid h-8 w-8 place-items-center rounded-full text-ink/75 hover:bg-pink hover:text-berry"
              >
                <X size={15} aria-hidden="true" />
              </button>
            )}
          </div>

          <p className="mt-2 text-xs leading-relaxed text-ink/85">
            We use strictly necessary browser storage for sign-in, your cart, and checkout drafts — with{' '}
            <strong>zero advertising or analytics trackers</strong>. Optional functional caching keeps recent views fast
            between tabs. Read our{' '}
            <Link to="/cookies" className="font-bold text-berry underline">
              Cookie Policy
            </Link>{' '}
            and{' '}
            <Link to="/privacy" className="font-bold text-berry underline">
              Privacy Policy
            </Link>
            .
          </p>

          {customize && (
            <div className="mt-3 grid gap-2 rounded-2xl border border-ink/15 bg-white p-3 text-xs">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-black text-ink">Strictly necessary storage</p>
                  <p className="text-ink/75">
                    Sign-in session, cart items, checkout step, and consent state. Always active.
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-pink px-2.5 py-0.5 text-[11px] font-bold text-berry">
                  Always on
                </span>
              </div>

              <label className="flex cursor-pointer items-start justify-between gap-3 border-t border-ink/10 pt-2">
                <div>
                  <span className="block font-black text-ink">Functional tab cache (optional)</span>
                  <span className="block text-ink/75">
                    Temporarily caches menu/order/dashboard state in memory for faster tab switches.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={functional}
                  onChange={(e) => setFunctional(e.target.checked)}
                  className="mt-1 h-4 w-4 shrink-0 accent-berry"
                />
              </label>
            </div>
          )}

          {/* Equal-prominence controls: zero dark patterns */}
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleDecision(false)}
              className="min-h-[40px] flex-1 rounded-full border-2 border-berry bg-white px-4 text-xs font-bold text-berry transition hover:bg-pink sm:text-sm"
            >
              Essential only
            </button>
            <button
              type="button"
              onClick={() => handleDecision(true)}
              className="min-h-[40px] flex-1 rounded-full border-2 border-berry bg-berry px-4 text-xs font-bold text-white transition hover:opacity-95 sm:text-sm"
            >
              Accept all
            </button>
            {customize ? (
              <button
                type="button"
                onClick={() => handleDecision(functional)}
                className="min-h-[40px] rounded-full border border-ink/25 bg-white px-3.5 text-xs font-bold text-ink transition hover:border-berry hover:text-berry"
              >
                Save choices
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setCustomize(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-ink/25 bg-white px-3.5 text-xs font-bold text-ink transition hover:border-berry hover:text-berry"
              >
                <SlidersHorizontal size={13} aria-hidden="true" />
                Customize
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
