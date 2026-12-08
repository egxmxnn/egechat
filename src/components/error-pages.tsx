import {
  Link,
  useRouter,
  type ErrorComponentProps,
} from '@tanstack/react-router'
import { Button } from '@/components/ui/button'

export function NotFoundPage() {
  return (
    <main className="grid min-h-svh place-items-center px-6 py-16">
      <div className="max-w-md space-y-6 text-center">
        <p className="text-sm font-medium text-muted-foreground">404</p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Sayfa bulunamadı
        </h1>
        <p className="text-muted-foreground">
          Bu sayfa yok. Adresi kontrol et ya da ana sayfaya dön.
        </p>
        <Button asChild>
          <Link to="/">Ana sayfaya dön</Link>
        </Button>
      </div>
    </main>
  )
}

export function RouteErrorPage({ reset }: ErrorComponentProps) {
  const router = useRouter()

  return (
    <main className="grid min-h-svh place-items-center px-6 py-16">
      <div className="max-w-md space-y-6 text-center">
        <h1 className="text-3xl font-semibold tracking-tight">
          Bu sayfa yüklenemedi
        </h1>
        <p role="alert" className="text-muted-foreground">
          Lütfen tekrar dene ya da ana sayfaya dön.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button
            onClick={() => {
              void router.invalidate()
              reset()
            }}
          >
            Tekrar dene
          </Button>
          <Button variant="outline" asChild>
            <Link to="/">Ana sayfaya dön</Link>
          </Button>
        </div>
      </div>
    </main>
  )
}
