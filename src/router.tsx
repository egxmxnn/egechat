import { createHashHistory, createRouter } from '@tanstack/react-router'
import { RouteErrorPage } from '@/components/error-pages'

// Import the generated route tree
import { routeTree } from './routeTree.gen'

/**
 * Hash yönlendirmesi (`#/oda/abc123`): statik barındırmada (GitHub Pages) sayfa yenilenince
 * ya da bağlantı doğrudan açılınca 404 almamak için.
 */
export const getRouter = () =>
  createRouter({
    routeTree,
    history: createHashHistory(),
    defaultErrorComponent: RouteErrorPage,
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
  })

export const router = getRouter()

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
