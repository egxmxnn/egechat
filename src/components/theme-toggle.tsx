import { Moon, Sun } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { setStoredTheme, useIsDark } from '@/lib/theme'

/** Açık / koyu mod düğmesi (giriş ve kayıt ekranları için). Tercih cihazda saklanır. */
export function ThemeToggle({ className }: { className?: string }) {
  const dark = useIsDark()
  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      className={className}
      onClick={() => setStoredTheme(dark ? 'light' : 'dark')}
      aria-label={dark ? 'Açık moda geç' : 'Koyu moda geç'}
      title={dark ? 'Açık mod' : 'Koyu mod'}
    >
      {dark ? <Sun /> : <Moon />}
    </Button>
  )
}
