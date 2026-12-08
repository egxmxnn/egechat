import { useCallback, useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark' | 'system'

const STORAGE_KEY = 'muhabbet.theme'
const EVENT = 'muhabbet-theme'

export function getStoredTheme(): Theme {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY)
    return value === 'light' || value === 'dark' || value === 'system' ? value : 'system'
  } catch {
    return 'system'
  }
}

function systemPrefersDark() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export function isDark(theme: Theme) {
  return theme === 'dark' || (theme === 'system' && systemPrefersDark())
}

export function applyTheme(theme: Theme) {
  const dark = isDark(theme)
  document.documentElement.classList.toggle('dark', dark)
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
}

export function setStoredTheme(theme: Theme) {
  try {
    window.localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    /* depolama kapalı: tema yalnızca bu oturumda geçerli */
  }
  applyTheme(theme)
  window.dispatchEvent(new Event(EVENT))
}

function subscribe(onChange: () => void) {
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  const onSystem = () => {
    if (getStoredTheme() === 'system') applyTheme('system')
    onChange()
  }
  window.addEventListener(EVENT, onChange)
  window.addEventListener('storage', onChange)
  media.addEventListener('change', onSystem)
  return () => {
    window.removeEventListener(EVENT, onChange)
    window.removeEventListener('storage', onChange)
    media.removeEventListener('change', onSystem)
  }
}

/** Kayıtlı tercih ('light' | 'dark' | 'system'); tüm bileşenler arasında eşzamanlıdır. */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getStoredTheme, () => 'system' as Theme)
  const setTheme = useCallback((next: Theme) => setStoredTheme(next), [])
  return { theme, setTheme }
}

/** Şu an gerçekten koyu mu görünüyor ('system' seçiliyse cihaz ayarına göre)? */
export function useIsDark() {
  const { theme } = useTheme()
  return useSyncExternalStore(
    subscribe,
    () => isDark(theme),
    () => false,
  )
}
