import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { ClerkProvider } from '@clerk/react'
import '@fontsource/fraunces/900.css'
import '@fontsource/borel/400.css'
import '@fontsource/dm-sans/400.css'
import '@fontsource/dm-sans/700.css'
import './styles/index.css'
import App from './App'
import ErrorBoundary from './components/ErrorBoundary'
import { AuthProvider } from './features/auth/AuthContext'
import { CartProvider } from './features/cart/CartContext'
import { env } from './lib/env'

const tree = (
  <BrowserRouter>
    <AuthProvider>
      <CartProvider>
        <App />
      </CartProvider>
    </AuthProvider>
  </BrowserRouter>
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      {env.clerkPublishableKey ? (
        <ClerkProvider
          publishableKey={env.clerkPublishableKey}
          proxyUrl={env.clerkProxyUrl}
          signInUrl="/login"
          signUpUrl="/sign-up"
          signInFallbackRedirectUrl="/login?welcome=1"
          signUpFallbackRedirectUrl="/login?welcome=1"
          afterSignOutUrl="/"
        >
          {tree}
        </ClerkProvider>
      ) : (
        tree
      )}
    </ErrorBoundary>
  </StrictMode>,
)
