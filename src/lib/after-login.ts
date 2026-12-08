/**
 * Giriş yapmamış biri davet bağlantısına (`#/oda/abc123`) tıklarsa önce giriş / kayıt ekranına
 * gider. Gideceği adres burada saklanır; giriş yapınca oraya geri döner.
 * (localStorage: e-posta doğrulama bağlantısı yeni sekmede açılsa bile kaybolmasın.)
 */
const KEY = 'muhabbet.afterLogin'
const MAX_AGE_MS = 24 * 60 * 60 * 1000

export function rememberAfterLogin(path: string) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() }))
  } catch {
    /* depolama kapalı: ana sayfaya düşülür */
  }
}

/** Saklanan adresi döndürür ve siler; yoksa ya da bayatsa null. */
export function takeAfterLogin(): string | null {
  try {
    const raw = window.localStorage.getItem(KEY)
    window.localStorage.removeItem(KEY)
    if (!raw) return null
    const { path, at } = JSON.parse(raw) as { path?: unknown; at?: unknown }
    if (typeof path !== 'string' || typeof at !== 'number') return null
    if (Date.now() - at > MAX_AGE_MS) return null
    return /^\/oda\/[a-z0-9]{4,12}$/.test(path) ? path : null
  } catch {
    return null
  }
}
