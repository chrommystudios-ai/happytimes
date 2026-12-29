import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from 'framer-motion'
import { Check, ChevronDown, LayoutDashboard, LogOut, Package, Settings, User } from 'lucide-react'
import { useAuth } from '../features/auth/AuthContext'
import LoginModal from '../features/auth/LoginModal'
import { useCart } from '../features/cart/CartContext'
import { weightLabel } from '../features/menu/pricing'
import { openCookiePreferences } from '../lib/consent'
import { prefetchRoute } from '../lib/prefetch'
import { useBusinessDetails } from '../lib/siteConfig'
import CookieConsent from './CookieConsent'
import OfflineBanner from './OfflineBanner'
import ScallopEdge from './ui/ScallopEdge'
import { PageSkeleton } from './ui/Skeleton'
import Wordmark, { LogoIcon } from './ui/Wordmark'

const navLinks = [
  { to: '/', label: 'Home', end: true },
  { to: '/menu', label: 'Menu' },
  { to: '/builder', label: 'Build' },
  { to: '/cart', label: 'Cart' },
]

const navPillTransition = { type: 'spring' as const, stiffness: 450, damping: 35 }

export default function Layout() {
  const { count, lastAdded, dismissAdded } = useCart()
  const { user, profile, isAdmin, openLogin, signOut } = useAuth()
  const business = useBusinessDetails()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const nav = useNavigate()
  const loc = useLocation()
  const [navHiddenState, setNavHiddenState] = useState({ hidden: false, path: loc.pathname })
  const navHidden = navHiddenState.hidden && navHiddenState.path === loc.pathname

  useLayoutEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual'
    }
    if (loc.hash) {
      const target = document.getElementById(loc.hash.slice(1))
      if (target) {
        target.scrollIntoView()
        return
      }
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
    document.documentElement.scrollTop = 0
    document.body.scrollTop = 0
  }, [loc.pathname, loc.search, loc.hash])

  useEffect(() => {
    let last = window.scrollY
    const onScroll = () => {
      const y = window.scrollY
      if (Math.abs(y - last) < 8) return
      setNavHiddenState({ hidden: y > last && y > 120, path: loc.pathname })
      last = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [loc.pathname])

  const displayName = profile?.full_name || user?.fullName || user?.email || 'Account'
  const initial = displayName.trim().charAt(0).toUpperCase() || 'H'

  const renderNavLabel = (to: string, text: string, active: boolean) => {
    if (to !== '/cart' || count === 0) return text
    return (
      <span className="inline-flex items-center gap-1.5">
        <span>{text}</span>
        <motion.span
          key={count}
          initial={{ scale: 0.6 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 520, damping: 22 }}
          className={`inline-grid min-w-[20px] place-items-center rounded-full px-1.5 text-[11px] font-black leading-5 ${
            active ? 'bg-white text-berry' : 'bg-berry text-white'
          }`}
        >
          {count}
        </motion.span>
      </span>
    )
  }

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false)
        menuButtonRef.current?.focus()
      }
    }
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onClick)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onClick)
    }
  }, [menuOpen])

  async function handleLogout() {
    setMenuOpen(false)
    await signOut()
    nav('/')
  }

  return (
    <MotionConfig reducedMotion="user">
    <div className="flex min-h-screen flex-col overflow-x-clip">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-full focus:bg-berry focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>

      <OfflineBanner />

      <header className="sticky top-0 z-40">
        <div className="bg-cream">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-2.5">
            <Link to="/" className="flex shrink-0 items-center gap-2" aria-label="Happy Times home">
              <LogoIcon />
              <Wordmark />
            </Link>

            <LayoutGroup id="desktop-nav">
              <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
                {navLinks.map((l) => (
                  <NavLink
                    key={l.to}
                    to={l.to}
                    end={l.end}
                    onMouseEnter={() => prefetchRoute(l.to)}
                    onFocus={() => prefetchRoute(l.to)}
                    onTouchStart={() => prefetchRoute(l.to)}
                    className={({ isActive }) =>
                      `relative rounded-full px-3 py-2 text-sm font-bold transition-colors duration-200 ${
                        isActive ? 'text-white' : 'text-berry hover:bg-pink'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <motion.span
                            layoutId="desktop-nav-pill"
                            transition={navPillTransition}
                            className="absolute inset-0 rounded-full bg-berry shadow-soft"
                            aria-hidden="true"
                          />
                        )}
                        <span className="relative z-10">{renderNavLabel(l.to, l.label, isActive)}</span>
                      </>
                    )}
                  </NavLink>
                ))}
              </nav>
            </LayoutGroup>

            <div className="flex items-center gap-2">
              {!user ? (
                <button
                  type="button"
                  onClick={() => openLogin(loc.pathname === '/' || loc.pathname === '/login' ? undefined : loc.pathname)}
                  className="inline-flex min-h-[40px] items-center rounded-full bg-berry px-4 text-sm font-bold text-white shadow-sm hover:opacity-95"
                >
                  Login
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  {isAdmin && (
                    <NavLink
                      to="/admin"
                      className={({ isActive }) =>
                        `inline-flex min-h-[38px] items-center rounded-full px-3 text-xs font-bold shadow-sm sm:px-4 sm:text-sm ${
                          isActive
                            ? 'bg-coral text-white'
                            : 'bg-berry text-white hover:opacity-95'
                        }`
                      }
                    >
                      <span className="sm:hidden">Dashboard</span>
                      <span className="hidden sm:inline">Open Dashboard</span>
                    </NavLink>
                  )}
                  <div ref={menuRef} className="relative">
                    <button
                      ref={menuButtonRef}
                      type="button"
                      aria-expanded={menuOpen}
                      aria-haspopup="menu"
                      aria-label="Account menu"
                      onClick={() => setMenuOpen((o) => !o)}
                      className="flex min-h-[38px] items-center gap-1.5 rounded-full border border-berry bg-white py-1 pl-1 pr-2.5 text-xs font-bold text-berry hover:bg-pink sm:pr-3 sm:text-sm"
                    >
                      <span
                        aria-hidden="true"
                        className="grid h-7 w-7 place-items-center rounded-full bg-berry text-xs font-black text-white"
                      >
                        {initial}
                      </span>
                      <span className="hidden sm:inline">{isAdmin ? 'Admin' : 'Account'}</span>
                      <ChevronDown
                        size={14}
                        aria-hidden="true"
                        className={`transition-transform duration-200 ${menuOpen ? 'rotate-180' : ''}`}
                      />
                    </button>

                    <AnimatePresence>
                      {menuOpen && (
                        <motion.div
                          role="menu"
                          initial={{ opacity: 0, y: -6, scale: 0.97 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -6, scale: 0.97 }}
                          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                          className="absolute right-0 mt-2 w-60 rounded-2xl border border-berry/15 bg-cream p-2 shadow-soft"
                        >
                          <div className="mb-1 flex items-center gap-2.5 border-b border-ink/10 px-2.5 pb-2.5 pt-1">
                            <span
                              aria-hidden="true"
                              className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-berry text-xs font-black text-white"
                            >
                              {initial}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-black text-ink">{displayName}</p>
                              {user.email && (
                                <p className="truncate text-[11px] text-ink/75">{user.email}</p>
                              )}
                            </div>
                          </div>
                          <Link
                            role="menuitem"
                            to="/account"
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-bold text-ink transition hover:bg-pink/70 hover:text-berry"
                          >
                            <User size={15} className="text-berry" aria-hidden="true" />
                            Account
                          </Link>
                          <Link
                            role="menuitem"
                            to="/account/profile"
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-bold text-ink transition hover:bg-pink/70 hover:text-berry"
                          >
                            <Settings size={15} className="text-berry" aria-hidden="true" />
                            Manage account
                          </Link>
                          <Link
                            role="menuitem"
                            to="/account/orders"
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-bold text-ink transition hover:bg-pink/70 hover:text-berry"
                          >
                            <Package size={15} className="text-berry" aria-hidden="true" />
                            Orders
                          </Link>
                          {isAdmin && (
                            <Link
                              role="menuitem"
                              to="/admin"
                              onClick={() => setMenuOpen(false)}
                              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-bold text-berry transition hover:bg-pink/70"
                            >
                              <LayoutDashboard size={15} aria-hidden="true" />
                              Admin dashboard
                            </Link>
                          )}
                          <button
                            role="menuitem"
                            type="button"
                            onClick={() => void handleLogout()}
                            className="mt-1 flex w-full items-center gap-2.5 rounded-xl border-t border-ink/10 px-3 py-2 text-left text-sm font-bold text-berry transition hover:bg-pink/70"
                          >
                            <LogOut size={15} aria-hidden="true" />
                            Sign out
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
        <ScallopEdge />
      </header>

      <main id="main" tabIndex={-1} className="stripes flex w-full min-w-0 flex-1 flex-col focus:outline-none">
        <Suspense fallback={<PageSkeleton />}>
          <motion.div
            key={loc.pathname}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="flex w-full min-w-0 flex-1 flex-col"
          >
            <Outlet />
          </motion.div>
        </Suspense>
      </main>

      <div className="stripes">
        <ScallopEdge className="text-cream" flip />
      </div>
      <footer className="bg-cream">
        <div className="mx-auto max-w-6xl px-4 pb-32 pt-4 text-center text-sm md:pb-8">
          <Wordmark />
          <nav aria-label="Footer" className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs font-bold text-berry">
            <Link to="/about" className="hover:underline">About</Link>
            <Link to="/contact" className="hover:underline">Contact</Link>
            <Link to="/privacy" className="hover:underline">Privacy Policy</Link>
            <Link to="/terms" className="hover:underline">Terms</Link>
            <Link to="/refund-policy" className="hover:underline">Refund Policy</Link>
            <Link to="/cookies" className="hover:underline">Cookie Policy</Link>
            <button type="button" onClick={openCookiePreferences} className="hover:underline">
              Cookie settings
            </button>
          </nav>

          {(business.phone || business.email || business.address) && (
            <p className="mt-3 text-xs text-ink/80">
              {[business.address, business.phone, business.email].filter(Boolean).join(' · ')}
            </p>
          )}
          {business.fssai && (
            <p className="mt-1 text-xs text-ink/80">FSSAI No: {business.fssai}</p>
          )}
          <p className="mt-2 text-xs text-ink/80">
            {business.name} · {business.hours} · Cash on Delivery · Prices in ₹ (INR)
          </p>
        </div>
      </footer>

      <LayoutGroup id="mobile-nav">
        <nav
          aria-label="Mobile"
          className={`fixed inset-x-0 bottom-0 z-40 mx-auto mb-[max(0.75rem,env(safe-area-inset-bottom))] flex w-[calc(100%-1.5rem)] max-w-md items-center justify-between gap-1.5 rounded-full border border-berry/15 bg-cream p-2 shadow-[0_10px_28px_-6px_rgba(184,50,73,0.45)] transition-all duration-300 ease-out motion-reduce:transition-none md:hidden ${
            navHidden ? 'translate-y-[150%] opacity-0' : 'translate-y-0 opacity-100'
          }`}
        >
          {navLinks.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end}
              onMouseEnter={() => prefetchRoute(l.to)}
              onFocus={() => prefetchRoute(l.to)}
              onTouchStart={() => prefetchRoute(l.to)}
              className={({ isActive }) =>
                `relative flex min-h-[44px] flex-1 items-center justify-center rounded-full px-1.5 py-3 text-center text-[13px] font-bold transition-colors duration-200 active:scale-95 ${
                  isActive ? 'text-white' : 'text-berry hover:bg-pink'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="mobile-nav-pill"
                      transition={navPillTransition}
                      className="absolute inset-0 rounded-full bg-berry shadow-soft"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{renderNavLabel(l.to, l.label, isActive)}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </LayoutGroup>

      {/* Floating Add-to-Cart Toast */}
      <div className="pointer-events-none fixed inset-x-3 bottom-24 z-50 flex justify-center md:bottom-6 md:justify-end md:pr-6">
        <AnimatePresence>
          {lastAdded && (
            <motion.div
              key={lastAdded.seq}
              role="status"
              initial={{ opacity: 0, y: 18, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              className="pointer-events-auto flex items-center gap-3 rounded-full border border-berry/15 bg-berry py-2 pl-2.5 pr-4 text-xs font-bold text-white shadow-soft sm:text-sm"
            >
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white text-berry">
                <Check size={15} strokeWidth={2.8} aria-hidden="true" />
              </span>
              <span className="truncate">
                Added {lastAdded.name} · {weightLabel(lastAdded.weightKg)}
              </span>
              <Link
                to="/cart"
                onClick={dismissAdded}
                className="ml-1 shrink-0 rounded-full bg-pink px-3 py-1 text-xs font-black text-berry transition hover:bg-white"
              >
                View cart
              </Link>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <CookieConsent />
      <LoginModal />
    </div>
    </MotionConfig>
  )
}
