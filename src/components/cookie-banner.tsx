import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'

const COOKIE_KEY = 'muhabbet_cookie_consent'

type ConsentValue = 'accepted' | 'rejected'

export function CookieBanner() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const stored = localStorage.getItem(COOKIE_KEY)
    if (!stored) setVisible(true)
  }, [])

  function respond(value: ConsentValue) {
    localStorage.setItem(COOKIE_KEY, value)
    setVisible(false)
  }

  if (!visible) return null

  return (
    <div
      role="dialog"
      aria-label="Çerez onayı"
      className="fixed bottom-0 inset-x-0 z-50 p-4 sm:p-6"
    >
      <div className="mx-auto max-w-2xl rounded-2xl border bg-card shadow-2xl shadow-black/20 p-5 flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="flex-1 text-sm text-muted-foreground leading-relaxed">
          <p className="font-semibold text-foreground mb-1">Çerezler ve Gizlilik 🍪</p>
          <p>
            Muhabbet, oturum yönetimi ve tema tercihi gibi temel işlevler için zorunlu çerezler
            kullanır. Analitik veya reklam çerezi kullanılmaz.{' '}
            <Link to="/gizlilik" className="underline hover:text-foreground transition-colors">
              Gizlilik Politikası
            </Link>{' '}
            ve{' '}
            <Link to="/kullanim-kosullari" className="underline hover:text-foreground transition-colors">
              Kullanım Koşulları
            </Link>
            'nı inceleyebilirsiniz.
          </p>
        </div>
        <div className="flex gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => respond('rejected')}
            className="h-9"
          >
            Reddet
          </Button>
          <Button size="sm" onClick={() => respond('accepted')} className="h-9">
            Kabul et
          </Button>
        </div>
        <button
          aria-label="Kapat"
          onClick={() => respond('rejected')}
          className="absolute top-3 right-3 p-1 rounded-md text-muted-foreground hover:text-foreground transition-colors sm:hidden"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  )
}

/** Returns the stored consent value, or null if not yet decided. */
export function getCookieConsent(): ConsentValue | null {
  if (typeof window === 'undefined') return null
  return (localStorage.getItem(COOKIE_KEY) as ConsentValue) ?? null
}
