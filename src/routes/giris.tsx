import { useState } from 'react'
import { createFileRoute, useNavigate, useRouter, Link } from '@tanstack/react-router'
import { Loader2, LogIn } from 'lucide-react'
import { toast } from 'sonner'

import { Logo } from '@/components/chat/logo'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { takeAfterLogin } from '@/lib/after-login'
import { loginUser } from '@/lib/auth.functions'
import { isBackendConfigured } from '@/lib/supabase'

export const Route = createFileRoute('/giris')({
  component: LoginPage,
})

function LoginPage() {
  const navigate = useNavigate()
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const user = await loginUser({ data: { email, password } })
      const back = takeAfterLogin()
      if (back) {
        router.history.push(back)
      } else if (user.isSuperAdmin) {
        await navigate({ to: '/admin' })
      } else {
        await navigate({ to: '/' })
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Giriş yapılamadı.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="discord-bg relative flex min-h-screen items-center justify-center p-4">
      <ThemeToggle className="absolute top-4 right-4" />
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <Logo />
          <p className="text-muted-foreground text-sm">Hesabınla giriş yap</p>
        </div>
        <div className="rounded-2xl border bg-card p-6 shadow-xl">
          <form onSubmit={handleSubmit} className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="email">E-posta</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ornek@eposta.com"
                autoComplete="email"
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="password">Şifre</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                required
              />
            </div>
            <Button type="submit" className="mt-2 h-11" disabled={loading}>
              {loading ? <Loader2 className="animate-spin" /> : <LogIn />}
              {loading ? 'Giriş yapılıyor…' : 'Giriş yap'}
            </Button>
          </form>
          {!isBackendConfigured && (
            <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-center text-xs text-destructive">
              Veritabanı bağlantısı ayarlanmamış (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY). Kurulum için
              README'ye bak.
            </p>
          )}
          <p className="mt-4 text-center text-sm text-muted-foreground">
            Hesabın yok mu?{' '}
            <Link to="/kayit" className="text-primary font-medium hover:underline">
              Kayıt ol
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
