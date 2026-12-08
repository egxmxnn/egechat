import { useCallback, useSyncExternalStore } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  type ColorScheme,
  COLOR_SCHEMES,
  getStoredColorScheme,
  setColorScheme,
  subscribeColorScheme,
} from '@/lib/color-scheme'
import { useIsDark } from '@/lib/theme'

function useColorScheme() {
  const scheme = useSyncExternalStore(
    subscribeColorScheme,
    getStoredColorScheme,
    () => 'default' as ColorScheme,
  )
  const isDark = useIsDark()
  const set = useCallback(
    (s: ColorScheme) => setColorScheme(s, isDark),
    [isDark],
  )
  return { scheme, set, isDark }
}

export function ColorSchemePicker() {
  const { scheme, set, isDark } = useColorScheme()

  return (
    <div className="flex items-center gap-1.5" aria-label="Tema rengi seç">
      {COLOR_SCHEMES.map((opt) => {
        const isActive = scheme === opt.value
        const color = isDark ? opt.dark : opt.light
        return (
          <Tooltip key={opt.value}>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label={opt.label}
                aria-pressed={isActive}
                onClick={() => set(opt.value)}
                className="relative size-5 rounded-full transition-transform hover:scale-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
                style={{ background: color }}
              >
                {isActive && (
                  <span
                    className="absolute inset-0 rounded-full ring-2 ring-offset-1 ring-offset-background"
                    style={{ ringColor: color, boxShadow: `0 0 0 2px var(--background), 0 0 0 3.5px ${color}` }}
                  />
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="text-xs">
              {opt.label}
            </TooltipContent>
          </Tooltip>
        )
      })}
    </div>
  )
}
