import { useState } from 'react'
import { createFileRoute, useNavigate, useRouter, Link } from '@tanstack/react-router'
import { Loader2, UserPlus } from 'lucide-react'
import { toast } from 'sonner'

import { Logo } from '@/components/chat/logo'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { takeAfterLogin } from '@/lib/after-login'
import { registerUser } from '@/lib/auth.functions'
import { isBackendConfigured } from '@/lib/supabase'

export const Route = createFileRoute('/kayit')({
  component: RegisterPage,
})

function RegisterPage() {
  const navigate = useNavigate()
  const router = useRouter()
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (password !== password2) {
      toast.error('Şifreler eşleşmiyor.')
      return
    }
    setLoading(true)
    try {
      const result = await registerUser({ data: { username, email, password } })
      if (result.needsEmailConfirmation) {
        toast.success('Hesabın oluşturuldu! E-postana gelen bağlantıyla adresini doğrula, sonra giriş yap.')
        await navigate({ to: '/giris' })
      } else {
        const back = takeAfterLogin()
        if (back) router.history.push(back)
        else await navigate({ to: '/' })
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Kayıt başarısız.')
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
          <p className="text-muted-foreground text-sm">Yeni hesap oluştur</p>
        </div>
        <div className="rounded-2xl border bg-card p-6 shadow-xl">
          <form onSubmit={handleSubmit} className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="username">Kullanıcı adı</Label>
              <Input
                id="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="kullaniciadi"
                maxLength={24}
                minLength={3}
                pattern="[A-Za-z0-9_]{3,24}"
                title="3-24 karakter: harf (a-z), rakam ve alt çizgi (_)"
                autoComplete="username"
                required
              />
              <p className="text-xs text-muted-foreground">
                3-24 karakter: harf (a-z), rakam ve alt çizgi (_).
              </p>
            </div>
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
                autoComplete="new-password"
                minLength={8}
                maxLength={72}
                required
              />
              <p className="text-xs text-muted-foreground">En az 8 karakter.</p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="password2">Şifre tekrar</Label>
              <Input
                id="password2"
                type="password"
                value={password2}
                onChange={(e) => setPassword2(e.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
                required
              />
            </div>
            <Button type="submit" className="mt-2 h-11" disabled={loading}>
              {loading ? <Loader2 className="animate-spin" /> : <UserPlus />}
              {loading ? 'Hesap oluşturuluyor…' : 'Kayıt ol'}
            </Button>
          </form>
          {!isBackendConfigured && (
            <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-center text-xs text-destructive">
              Veritabanı bağlantısı ayarlanmamış (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY). Kurulum için
              README'ye bak.
            </p>
          )}
          <p className="mt-4 text-center text-sm text-muted-foreground">
            Zaten hesabın var mı?{' '}
            <Link to="/giris" className="text-primary font-medium hover:underline">
              Giriş yap
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
