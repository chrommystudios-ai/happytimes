import { useEffect, useRef, useState } from 'react'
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
import { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import { DashboardSkeleton } from '../components/ui/Skeleton'
import StripedSection from '../components/ui/StripedSection'
import LoginPanel from '../features/auth/LoginPanel'
import { useAuth } from '../features/auth/AuthContext'
import AdminCoupons from './admin/AdminCoupons'
import AdminDashboard from './admin/AdminDashboard'
import AdminMenu from './admin/AdminMenu'
import AdminOrders from './admin/AdminOrders'
import AdminSettings from './admin/AdminSettings'
import AdminUsers from './admin/AdminUsers'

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
  const { user, loading: authLoading, isAdmin, adminLoading, signOut } = useAuth()
  const [navOpen, setNavOpen] = useState(false)
  const navRef = useRef<HTMLDivElement>(null)
  const loc = useLocation()

  const activeTab =
    ADMIN_TABS.find((t) => (t.end ? loc.pathname === t.to : loc.pathname.startsWith(t.to))) ?? ADMIN_TABS[0]!
  const ActiveIcon = activeTab.icon

  useEffect(() => {
    if (!navOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNavOpen(false)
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

  return (
    <StripedSection className="min-h-[70vh] px-4 py-8">
      <div className="mx-auto max-w-5xl">
        <SectionTitle as="h1">Admin dashboard</SectionTitle>

        {authLoading || adminLoading ? (
          <div className="mt-6">
            <DashboardSkeleton />
          </div>
        ) : !user ? (
          <div className="mx-auto mt-6 max-w-lg">
            <Card>
              <LoginPanel
                title="Admin sign in"
                note="Sign in with the bakery owner account to open the dashboard."
                returnTo="/admin"
              />
            </Card>
          </div>
        ) : !isAdmin ? (
          <Card className="mx-auto mt-6 max-w-lg text-center">
            <h2 className="text-xl font-black text-berry">Access refused</h2>
            <p className="mt-2 text-sm">
              Signed in as <strong>{user.email}</strong> (Customer account), which does not have admin access.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <ButtonLink to="/menu">Back to menu</ButtonLink>
              <ButtonLink to="/account/orders" variant="ghost">My orders</ButtonLink>
            </div>
          </Card>
        ) : (
          <div className="mt-6 grid gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Mobile Hamburger Admin Menu */}
              <div ref={navRef} className="relative w-full md:hidden">
                <div className="flex items-center justify-between gap-2 rounded-full bg-cream p-1.5 shadow-soft">
                  <button
                    type="button"
                    aria-expanded={navOpen}
                    aria-haspopup="menu"
                    aria-label="Toggle admin sections menu"
                    onClick={() => setNavOpen((o) => !o)}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-berry px-4 text-xs font-bold text-white shadow-soft transition hover:opacity-95"
                  >
                    {navOpen ? <X size={16} aria-hidden="true" /> : <Menu size={16} aria-hidden="true" />}
                    <ActiveIcon size={14} aria-hidden="true" />
                    <span>{activeTab.label}</span>
                  </button>

                  <div className="flex items-center gap-2 pr-2 text-xs">
                    <span className="hidden rounded-full bg-pink px-2.5 py-0.5 font-bold text-berry sm:inline">
                      Admin
                    </span>
                    <button
                      type="button"
                      onClick={() => void signOut()}
                      className="font-bold text-berry underline"
                    >
                      Sign out
                    </button>
                  </div>
                </div>

                <AnimatePresence>
                  {navOpen && (
                    <motion.nav
                      aria-label="Admin sections"
                      initial={{ opacity: 0, y: -6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.98 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute left-0 right-0 z-30 mt-2 grid gap-1 rounded-2xl border border-berry/15 bg-cream p-2 shadow-soft"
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
                <button type="button" onClick={() => void signOut()} className="font-bold text-berry underline">
                  Sign out
                </button>
              </div>
            </div>

            <Routes>
              <Route index element={<AdminDashboard />} />
              <Route path="orders" element={<AdminOrders />} />
              <Route path="users" element={<AdminUsers />} />
              <Route path="menu" element={<AdminMenu />} />
              <Route path="coupons" element={<AdminCoupons />} />
              <Route path="settings" element={<AdminSettings />} />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Routes>
          </div>
        )}
      </div>
    </StripedSection>
  )
}
