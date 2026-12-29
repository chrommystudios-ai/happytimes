export const loadHome = () => import('../pages/Home')
export const loadMenu = () => import('../pages/Menu')
export const loadBuilder = () => import('../pages/Builder')
export const loadCart = () => import('../pages/Cart')
export const loadOrders = () => import('../pages/Orders')
export const loadAccount = () => import('../pages/Account')
export const loadAdmin = () => import('../pages/Admin')

const ROUTE_LOADERS: Record<string, () => Promise<unknown>> = {
  '/': loadHome,
  '/menu': loadMenu,
  '/builder': loadBuilder,
  '/cart': loadCart,
  '/account/orders': loadOrders,
  '/account': loadAccount,
  '/admin': loadAdmin,
}

const prefetched = new Set<string>()

export function prefetchRoute(path: string): void {
  const loader = ROUTE_LOADERS[path]
  if (!loader || prefetched.has(path)) return
  prefetched.add(path)
  void loader().catch(() => {
    prefetched.delete(path)
  })
}

export function prefetchCoreRoutes(): void {
  for (const path of ['/', '/menu', '/builder', '/cart']) {
    prefetchRoute(path)
  }
}
