import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  CakeSlice,
  LayoutDashboard,
  Menu,
  Settings,
  ShoppingBag,
  Tag,
  Users,
  X,
} from 'lucide-react'
import SectionTitle from '../components/ui/SectionTitle'
import { DashboardSkeleton } from '../components/ui/Skeleton'
import StripedSection from '../components/ui/StripedSection'
import { useAuth } from '../features/auth/AuthContext'
import NotFound from './NotFound'

const AdminDashboard = lazy(() => import('./admin/AdminDashboard'))
const AdminOrders = lazy(() => import('./admin/AdminOrders'))
const AdminUsers = lazy(() => import('./admin/AdminUsers'))
const AdminMenu = lazy(() => import('./admin/AdminMenu'))
const AdminCoupons = lazy(() => import('./admin/AdminCoupons'))
const AdminSettings = lazy(() => import('./admin/AdminSettings'))

const ADMIN_TABS = [
  { to: '/admin', label: 'Dashboard', end: true, icon: LayoutDashboard },
  { to: '/admin/orders', label: 'Orders', icon: ShoppingBag },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/menu', label: 'Menu & options', icon: CakeSlice },
  { to: '/admin/coupons', label: 'Coupons', icon: Tag },
  { to: '/admin/settings', label: 'Settings & dates', icon: Settings },
]

const tabClass = ({ isActive }: { isActive: boolean }) =>
  `inline-flex min-h-[44px] items-center rounded-full px-5 text-sm font-bold transition ${
    isActive ? 'bg-berry text-white shadow-soft' : 'bg-cream text-berry shadow-soft hover:bg-pink'
  }`

export default function Admin() {
  const { user, loading: authLoading, isAdmin, adminLoading } = useAuth()
  const [navOpen, setNavOpen] = useState(false)
  const navRef = useRef<HTMLDivElement>(null)
  const navButtonRef = useRef<HTMLButtonElement>(null)
  const loc = useLocation()

  const activeTab =
    ADMIN_TABS.find((t) => (t.end ? loc.pathname === t.to : loc.pathname.startsWith(t.to))) ?? ADMIN_TABS[0]!
  const ActiveIcon = activeTab.icon

  useEffect(() => {
    if (!navOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNavOpen(false)
        navButtonRef.current?.focus()
      }
    }
    const onDown = (e: PointerEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setNavOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [navOpen])

  if (authLoading || adminLoading) {
    return (
      <StripedSection className="min-h-[70vh] px-4 py-8">
        <div className="mx-auto w-full min-w-0 max-w-5xl">
          <DashboardSkeleton />
        </div>
      </StripedSection>
    )
  }

  // Require signed-in admin without exposing dedicated admin routes/chunks to visitors or non-admin users
  if (!user) {
    return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />
  }

  if (!isAdmin) {
    return <NotFound />
  }

  return (
    <StripedSection className="min-h-[70vh] px-4 py-8">
      <div className="mx-auto w-full min-w-0 max-w-5xl">
        <SectionTitle as="h1">Admin dashboard</SectionTitle>

        <div className="mt-6 grid gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Mobile Hamburger Admin Menu */}
            <div ref={navRef} className="relative md:hidden">
              <button
                ref={navButtonRef}
                type="button"
                aria-expanded={navOpen}
                aria-haspopup="menu"
                aria-label="Toggle admin sections menu"
                onClick={() => setNavOpen((o) => !o)}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-berry px-4 text-xs font-bold text-white shadow-soft transition hover:opacity-95"
              >
                {navOpen ? <X size={16} aria-hidden="true" /> : <Menu size={16} aria-hidden="true" />}
                <ActiveIcon size={14} aria-hidden="true" />
                <span>{activeTab.label}</span>
              </button>

              <AnimatePresence>
                {navOpen && (
                  <motion.nav
                    aria-label="Admin sections"
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute left-0 z-30 mt-2 grid w-60 gap-1 rounded-2xl border border-berry/15 bg-cream p-2 shadow-soft"
                  >
                    {ADMIN_TABS.map((t) => {
                      const Icon = t.icon
                      return (
                        <NavLink
                          key={t.to}
                          to={t.to}
                          end={t.end}
                          onClick={() => setNavOpen(false)}
                          className={({ isActive }) =>
                            `flex min-h-[42px] items-center gap-2.5 rounded-xl px-3.5 text-sm font-bold transition ${
                              isActive ? 'bg-berry text-white shadow-soft' : 'text-ink hover:bg-pink/70 hover:text-berry'
                            }`
                          }
                        >
                          <Icon size={16} aria-hidden="true" />
                          <span>{t.label}</span>
                        </NavLink>
                      )
                    })}
                  </motion.nav>
                )}
              </AnimatePresence>
            </div>

            {/* Desktop Horizontal Tabs */}
            <nav aria-label="Admin sections" className="hidden flex-wrap gap-2 md:flex">
              {ADMIN_TABS.map((t) => (
                <NavLink key={t.to} to={t.to} end={t.end} className={tabClass}>
                  {t.label}
                </NavLink>
              ))}
            </nav>

            <div className="hidden items-center gap-3 text-xs md:flex">
              <span className="rounded-full bg-berry px-2.5 py-0.5 font-bold text-white">Admin</span>
              <span className="text-ink/80">{user.email}</span>
            </div>
          </div>

          <Suspense fallback={<DashboardSkeleton />}>
            <Routes>
              <Route index element={<AdminDashboard />} />
              <Route path="orders" element={<AdminOrders />} />
              <Route path="users" element={<AdminUsers />} />
              <Route path="menu" element={<AdminMenu />} />
              <Route path="coupons" element={<AdminCoupons />} />
              <Route path="settings" element={<AdminSettings />} />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Routes>
          </Suspense>
        </div>
      </div>
    </StripedSection>
  )
}
