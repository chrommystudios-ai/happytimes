import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import { PageSkeleton } from './components/ui/Skeleton'
import RequireAuth from './features/auth/RequireAuth'
import {
  loadAccount,
  loadAdmin,
  loadBuilder,
  loadCart,
  loadHome,
  loadMenu,
  loadOrders,
  prefetchCoreRoutes,
} from './lib/prefetch'

const Home = lazy(loadHome)
const Menu = lazy(loadMenu)
const Product = lazy(() => import('./pages/Product'))
const Builder = lazy(loadBuilder)
const Cart = lazy(loadCart)
const Login = lazy(() => import('./pages/Login'))
const SignUpPage = lazy(() => import('./pages/SignUp'))
const AuthCallback = lazy(() => import('./pages/AuthCallback'))
const About = lazy(() => import('./pages/About'))
const Contact = lazy(() => import('./pages/Contact'))
const CookiePolicy = lazy(() => import('./pages/CookiePolicy'))
const Privacy = lazy(() => import('./pages/Privacy'))
const Terms = lazy(() => import('./pages/Terms'))
const RefundPolicy = lazy(() => import('./pages/RefundPolicy'))
const Unsubscribe = lazy(() => import('./pages/Unsubscribe'))
const Checkout = lazy(() => import('./pages/Checkout'))
const Confirmed = lazy(() => import('./pages/Confirmed'))
const Track = lazy(() => import('./pages/Track'))
const Account = lazy(loadAccount)
const AccountProfile = lazy(() => import('./pages/AccountProfile'))
const AccountAddresses = lazy(() => import('./pages/AccountAddresses'))
const Orders = lazy(loadOrders)
const Admin = lazy(loadAdmin)
const NotFound = lazy(() => import('./pages/NotFound'))

export default function App() {
  useEffect(() => {
    const t = window.setTimeout(prefetchCoreRoutes, 250)
    return () => window.clearTimeout(t)
  }, [])

  return (
    <Suspense fallback={<PageSkeleton />}>
      <Routes>
        <Route element={<Layout />}>
          {/* Public */}
          <Route index element={<Home />} />
          <Route path="menu" element={<Menu />} />
          <Route path="product/:slug" element={<Product />} />
          <Route path="builder" element={<Builder />} />
          <Route path="cart" element={<Cart />} />
          <Route path="login/*" element={<Login />} />
          <Route path="sign-up/*" element={<SignUpPage />} />
          <Route path="auth/callback" element={<AuthCallback />} />
          <Route path="reset-password" element={<Navigate to="/login" replace />} />
          <Route path="about" element={<About />} />
          <Route path="contact" element={<Contact />} />
          <Route path="privacy" element={<Privacy />} />
          <Route path="terms" element={<Terms />} />
          <Route path="refund-policy" element={<RefundPolicy />} />
          <Route path="cookies" element={<CookiePolicy />} />
          <Route path="cookie-policy" element={<Navigate to="/cookies" replace />} />
          <Route path="unsubscribe" element={<Unsubscribe />} />

          {/* Signed in */}
          <Route path="checkout" element={<RequireAuth><Checkout /></RequireAuth>} />
          <Route path="order/:id/confirmed" element={<RequireAuth><Confirmed /></RequireAuth>} />
          <Route path="track/:id" element={<RequireAuth><Track /></RequireAuth>} />
          <Route path="account" element={<RequireAuth><Account /></RequireAuth>} />
          <Route path="account/profile" element={<RequireAuth><AccountProfile /></RequireAuth>} />
          <Route path="account/addresses" element={<RequireAuth><AccountAddresses /></RequireAuth>} />
          <Route path="account/orders" element={<RequireAuth><Orders /></RequireAuth>} />
          <Route path="account/orders/:id" element={<RequireAuth><Track /></RequireAuth>} />
          <Route path="orders" element={<Navigate to="/account/orders" replace />} />

          {/* Admin */}
          <Route path="admin/*" element={<Admin />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  )
}
