import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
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

const tabClass = ({ isActive }: { isActive: boolean }) =>
  `inline-flex min-h-[40px] shrink-0 whitespace-nowrap items-center rounded-full px-4 text-xs font-bold sm:min-h-[44px] sm:px-5 sm:text-sm ${
    isActive ? 'bg-berry text-white shadow-soft' : 'bg-cream text-berry shadow-soft hover:bg-pink'
  }`

export default function Admin() {
  const { user, loading: authLoading, isAdmin, adminLoading, signOut } = useAuth()

  return (
    <StripedSection className="min-h-[70vh] px-4 py-8">
      <div className="mx-auto w-full min-w-0 max-w-5xl">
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
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <nav aria-label="Admin sections" className="no-scrollbar flex w-full min-w-0 flex-nowrap gap-2 overflow-x-auto pb-1 sm:flex-wrap lg:w-auto lg:pb-0">
                <NavLink to="/admin" end className={tabClass}>
                  Dashboard
                </NavLink>
                <NavLink to="/admin/orders" className={tabClass}>
                  Orders
                </NavLink>
                <NavLink to="/admin/users" className={tabClass}>
                  Users
                </NavLink>
                <NavLink to="/admin/menu" className={tabClass}>
                  Menu &amp; options
                </NavLink>
                <NavLink to="/admin/coupons" className={tabClass}>
                  Coupons
                </NavLink>
                <NavLink to="/admin/settings" className={tabClass}>
                  Settings &amp; dates
                </NavLink>
              </nav>

              <div className="flex items-center gap-3 text-xs">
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
