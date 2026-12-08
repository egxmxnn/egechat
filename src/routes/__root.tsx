import { useEffect } from 'react'
import { HeadContent, Link, Outlet, createRootRoute } from '@tanstack/react-router'

import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { NotFoundPage } from '@/components/error-pages'
import { applyTheme, getStoredTheme, isDark, useIsDark } from '@/lib/theme'
import { applyColorScheme, getStoredColorScheme } from '@/lib/color-scheme'
import { CookieBanner } from '@/components/cookie-banner'

import '../styles.css'

const siteName = 'Muhabbet — Arkadaşlarınla sohbet et'
const siteDescription =
  'Saniyeler içinde bir oda kur, bağlantıyı arkadaşlarına gönder ve hemen sohbete başla. Hesabınla giriş yap, uğraşma.'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { title: siteName },
      { name: 'description', content: siteDescription },
      { property: 'og:title', content: siteName },
      { property: 'og:description', content: siteDescription },
      { property: 'og:type', content: 'website' },
    ],
  }),
  component: RootLayout,
  notFoundComponent: NotFoundPage,
})

function RootLayout() {
  const dark = useIsDark()

  // İlk yüklemede tema + renk şemasını uygula
  useEffect(() => {
    const theme = getStoredTheme()
    applyTheme(theme)
    applyColorScheme(getStoredColorScheme(), isDark(theme))
  }, [])

  // Tema değişince (koyu/açık) renk şemasını yeniden uygula
  useEffect(() => {
    applyColorScheme(getStoredColorScheme(), dark)
  }, [dark])

  return (
    <>
      <HeadContent />
      <TooltipProvider>
        <Outlet />
      </TooltipProvider>
      <Toaster />
      <CookieBanner />
      <footer className="fixed bottom-0 left-0 right-0 pointer-events-none z-40">
        {/* legal links — shown only when banner is not visible */}
        <div className="pointer-events-auto flex justify-center gap-4 pb-2 text-[11px] text-muted-foreground/60 hover:text-muted-foreground transition-colors">
          <Link to="/gizlilik" className="hover:underline">
            Gizlilik Politikası
          </Link>
          <span>·</span>
          <Link to="/kullanim-kosullari" className="hover:underline">
            Kullanım Koşulları
          </Link>
        </div>
      </footer>
    </>
  )
}
