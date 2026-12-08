// Renk varyasyonları sistemi
export type ColorScheme = 'default' | 'purple' | 'blue' | 'green' | 'rose' | 'cyan'

const STORAGE_KEY = 'muhabbet.color-scheme'
const EVENT = 'muhabbet-color-scheme'

export const COLOR_SCHEMES: { value: ColorScheme; label: string; light: string; dark: string }[] = [
  { value: 'default', label: 'Turuncu', light: 'oklch(0.64 0.19 38)',  dark: 'oklch(0.72 0.17 42)' },
  { value: 'rose',    label: 'Pembe',   light: 'oklch(0.60 0.22 10)',  dark: 'oklch(0.70 0.20 10)' },
  { value: 'purple',  label: 'Mor',     light: 'oklch(0.58 0.22 290)', dark: 'oklch(0.68 0.20 290)' },
  { value: 'blue',    label: 'Mavi',    light: 'oklch(0.55 0.22 250)', dark: 'oklch(0.65 0.20 250)' },
  { value: 'cyan',    label: 'Cyan',    light: 'oklch(0.58 0.18 200)', dark: 'oklch(0.68 0.17 200)' },
  { value: 'green',   label: 'Yeşil',   light: 'oklch(0.55 0.18 150)', dark: 'oklch(0.65 0.17 150)' },
]

const FOREGROUNDS: Record<ColorScheme, { light: string; dark: string }> = {
  default: { light: 'oklch(0.99 0.005 75)',  dark: 'oklch(0.20 0.02 45)'  },
  rose:    { light: 'oklch(0.99 0.005 10)',  dark: 'oklch(0.18 0.03 10)'  },
  purple:  { light: 'oklch(0.99 0.005 290)', dark: 'oklch(0.18 0.03 290)' },
  blue:    { light: 'oklch(0.99 0.005 250)', dark: 'oklch(0.18 0.03 250)' },
  cyan:    { light: 'oklch(0.99 0.005 200)', dark: 'oklch(0.18 0.03 200)' },
  green:   { light: 'oklch(0.99 0.005 150)', dark: 'oklch(0.18 0.03 150)' },
}

// Arka plan renkleri — primary hue'ya hafif ton katıyor
// Light: çok soluk, neredeyse beyaz ama hafif renkli
// Dark: koyu ama primary'nin hue'sunu taşıyor
const BACKGROUNDS: Record<ColorScheme, { light: string; dark: string; card_light: string; card_dark: string; sidebar_light: string; sidebar_dark: string }> = {
  default: {
    light:   'oklch(0.975 0.012 75)',
    dark:    'oklch(0.18 0.012 50)',
    card_light:    'oklch(0.995 0.004 75)',
    card_dark:     'oklch(0.22 0.014 50)',
    sidebar_light: 'oklch(0.955 0.018 72)',
    sidebar_dark:  'oklch(0.16 0.012 50)',
  },
  rose: {
    light:   'oklch(0.975 0.010 10)',
    dark:    'oklch(0.17 0.014 10)',
    card_light:    'oklch(0.993 0.005 10)',
    card_dark:     'oklch(0.21 0.016 10)',
    sidebar_light: 'oklch(0.955 0.015 10)',
    sidebar_dark:  'oklch(0.15 0.014 10)',
  },
  purple: {
    light:   'oklch(0.975 0.010 290)',
    dark:    'oklch(0.17 0.016 290)',
    card_light:    'oklch(0.993 0.005 290)',
    card_dark:     'oklch(0.21 0.018 290)',
    sidebar_light: 'oklch(0.955 0.015 290)',
    sidebar_dark:  'oklch(0.15 0.016 290)',
  },
  blue: {
    light:   'oklch(0.975 0.010 250)',
    dark:    'oklch(0.17 0.016 250)',
    card_light:    'oklch(0.993 0.005 250)',
    card_dark:     'oklch(0.21 0.018 250)',
    sidebar_light: 'oklch(0.955 0.015 250)',
    sidebar_dark:  'oklch(0.15 0.016 250)',
  },
  cyan: {
    light:   'oklch(0.975 0.010 200)',
    dark:    'oklch(0.17 0.014 200)',
    card_light:    'oklch(0.993 0.005 200)',
    card_dark:     'oklch(0.21 0.016 200)',
    sidebar_light: 'oklch(0.955 0.015 200)',
    sidebar_dark:  'oklch(0.15 0.014 200)',
  },
  green: {
    light:   'oklch(0.975 0.010 150)',
    dark:    'oklch(0.17 0.014 150)',
    card_light:    'oklch(0.993 0.005 150)',
    card_dark:     'oklch(0.21 0.016 150)',
    sidebar_light: 'oklch(0.955 0.015 150)',
    sidebar_dark:  'oklch(0.15 0.014 150)',
  },
}

export function getStoredColorScheme(): ColorScheme {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY) as ColorScheme
    return COLOR_SCHEMES.some(s => s.value === v) ? v : 'default'
  } catch {
    return 'default'
  }
}

export function applyColorScheme(scheme: ColorScheme, isDarkMode: boolean) {
  const s = COLOR_SCHEMES.find(c => c.value === scheme)!
  const primary = isDarkMode ? s.dark : s.light
  const fg = isDarkMode ? FOREGROUNDS[scheme].dark : FOREGROUNDS[scheme].light
  const bg = BACKGROUNDS[scheme]
  const root = document.documentElement

  // Primary & ring
  const primaryVars = ['--primary', '--ring', '--sidebar-primary', '--sidebar-ring']
  primaryVars.forEach(v => root.style.setProperty(v, primary))
  root.style.setProperty('--primary-foreground', fg)
  root.style.setProperty('--sidebar-primary-foreground', fg)

  // Background & surfaces
  root.style.setProperty('--background',  isDarkMode ? bg.dark  : bg.light)
  root.style.setProperty('--card',        isDarkMode ? bg.card_dark    : bg.card_light)
  root.style.setProperty('--popover',     isDarkMode ? bg.card_dark    : bg.card_light)
  root.style.setProperty('--sidebar',     isDarkMode ? bg.sidebar_dark : bg.sidebar_light)
}

export function setColorScheme(scheme: ColorScheme, isDarkMode: boolean) {
  try { window.localStorage.setItem(STORAGE_KEY, scheme) } catch { /* ignore */ }
  applyColorScheme(scheme, isDarkMode)
  window.dispatchEvent(new Event(EVENT))
}

export function subscribeColorScheme(cb: () => void) {
  window.addEventListener(EVENT, cb)
  window.addEventListener('storage', cb)
  return () => {
    window.removeEventListener(EVENT, cb)
    window.removeEventListener('storage', cb)
  }
}
