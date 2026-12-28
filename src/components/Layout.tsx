import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../features/auth/AuthContext'
import LoginModal from '../features/auth/LoginModal'
import MiniCartDrawer from '../features/cart/MiniCartDrawer'
import { useCart } from '../features/cart/CartContext'
import { siteConfig } from '../lib/siteConfig'
import OfflineBanner from './OfflineBanner'
import ScallopEdge from './ui/ScallopEdge'
import Wordmark, { LogoIcon } from './ui/Wordmark'

const desktopLinks = [
  { to: '/', label: 'Home', end: true },
  { to: '/menu', label: 'Menu' },
  { to: '/builder', label: 'Build' },
  { to: '/cart', label: 'Cart' },
]

const mobileLinks = [
  { to: '/', label: 'Home', end: true },
  { to: '/menu', label: 'Menu' },
  { to: '/builder', label: 'Build' },
  { to: '/cart', label: 'Cart' },
  { to: '/account/orders', label: 'Orders' },
]

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-full px-3 py-2 text-sm font-bold ${isActive ? 'bg-berry text-white' : 'text-berry hover:bg-pink'}`

export default function Layout() {
  const { count } = useCart()
  const { user, profile, isAdmin, openLogin, signOut } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const nav = useNavigate()
  const loc = useLocation()

  const displayName = profile?.full_name || user?.fullName || user?.email || 'Account'
  const initial = displayName.trim().charAt(0).toUpperCase() || 'H'

  const label = (to: string, text: string) => (to === '/cart' && count > 0 ? `${text} (${count})` : text)

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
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
    <div className="flex min-h-screen flex-col overflow-x-hidden">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-full focus:bg-berry focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>

      <OfflineBanner />

      <header className="sticky top-0 z-40">
        <div className="bg-cream">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-2">
            <Link to="/" className="flex shrink-0 items-center gap-2" aria-label="Happy Times home">
              <LogoIcon />
              <Wordmark />
            </Link>

            <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
              {desktopLinks.map((l) => (
                <NavLink key={l.to} to={l.to} end={l.end} className={linkClass}>
                  {label(l.to, l.label)}
                </NavLink>
              ))}
            </nav>

            <div className="flex items-center gap-2">
              {!user ? (
                <button
                  type="button"
                  onClick={() => openLogin(loc.pathname === '/' || loc.pathname === '/login' ? undefined : loc.pathname)}
                  className="inline-flex min-h-[40px] items-center rounded-full bg-berry px-4 text-sm font-bold text-white shadow-soft hover:opacity-95"
                >
                  Login
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  {isAdmin && (
                    <NavLink
                      to="/admin"
                      className={({ isActive }) =>
                        `inline-flex min-h-[38px] items-center rounded-full px-3 text-xs font-bold sm:px-4 sm:text-sm ${
                          isActive
                            ? 'bg-coral text-white shadow-soft'
                            : 'bg-berry text-white shadow-soft hover:opacity-95'
                        }`
                      }
                    >
                      <span className="sm:hidden">Dashboard</span>
                      <span className="hidden sm:inline">Open Dashboard</span>
                    </NavLink>
                  )}
                  <div ref={menuRef} className="relative">
                    <button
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
                      <span aria-hidden="true">▾</span>
                    </button>

                    {menuOpen && (
                      <div
                        role="menu"
                        className="absolute right-0 mt-2 w-56 rounded-card border border-ink/15 bg-cream p-2 shadow-soft"
                      >
                        <div className="border-b border-ink/15 px-3 py-2">
                          <p className="truncate text-sm font-black text-ink">{displayName}</p>
                          {user.email && (
                            <p className="truncate text-xs text-ink/70">{user.email}</p>
                          )}
                        </div>
                        <Link
                          role="menuitem"
                          to="/account"
                          onClick={() => setMenuOpen(false)}
                          className="mt-1 block rounded-xl px-3 py-2 text-sm font-bold text-ink hover:bg-pink"
                        >
                          Account
                        </Link>
                        <Link
                          role="menuitem"
                          to="/account/profile"
                          onClick={() => setMenuOpen(false)}
                          className="block rounded-xl px-3 py-2 text-sm font-bold text-ink hover:bg-pink"
                        >
                          Manage account
                        </Link>
                        <Link
                          role="menuitem"
                          to="/account/orders"
                          onClick={() => setMenuOpen(false)}
                          className="block rounded-xl px-3 py-2 text-sm font-bold text-ink hover:bg-pink"
                        >
                          Orders
                        </Link>
                        {isAdmin && (
                          <Link
                            role="menuitem"
                            to="/admin"
                            onClick={() => setMenuOpen(false)}
                            className="block rounded-xl px-3 py-2 text-sm font-bold text-berry hover:bg-pink"
                          >
                            Admin dashboard
                          </Link>
                        )}
                        <button
                          role="menuitem"
                          type="button"
                          onClick={() => void handleLogout()}
                          className="mt-1 block w-full rounded-xl border-t border-ink/15 px-3 py-2 text-left text-sm font-bold text-berry hover:bg-pink"
                        >
                          Sign out
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
        <ScallopEdge />
      </header>

      <main id="main" className="stripes flex flex-1 flex-col">
        <Outlet />
      </main>

      <div className="stripes">
        <ScallopEdge className="text-cream" flip />
      </div>
      <footer className="bg-cream">
        <div className="mx-auto max-w-6xl px-4 pb-24 pt-4 text-center text-sm md:pb-8">
          <Wordmark />
          <nav aria-label="Footer" className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs font-bold text-berry">
            <Link to="/about" className="hover:underline">About</Link>
            <Link to="/contact" className="hover:underline">Contact</Link>
            <Link to="/privacy" className="hover:underline">Privacy</Link>
            <Link to="/terms" className="hover:underline">Terms</Link>
            <Link to="/refund-policy" className="hover:underline">Refund Policy</Link>
          </nav>

          {(siteConfig.phone || siteConfig.email || siteConfig.address) && (
            <p className="mt-3 text-xs text-ink/80">
              {[siteConfig.address, siteConfig.phone, siteConfig.email].filter(Boolean).join(' · ')}
            </p>
          )}
          {siteConfig.fssai && (
            <p className="mt-1 text-xs text-ink/80">FSSAI No: {siteConfig.fssai}</p>
          )}
          <p className="mt-2 text-xs text-ink/70">Cash on Delivery · Prices in ₹ (INR)</p>
        </div>
      </footer>

      <nav
        aria-label="Mobile"
        className="fixed inset-x-0 bottom-0 z-40 flex justify-around bg-cream px-1 py-2 shadow-[0_-4px_16px_-6px_rgba(184,50,73,0.3)] md:hidden"
      >
        {mobileLinks.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.end} className={linkClass}>
            {label(l.to, l.label)}
          </NavLink>
        ))}
      </nav>

      <LoginModal />
      <MiniCartDrawer />
    </div>
  )
}
