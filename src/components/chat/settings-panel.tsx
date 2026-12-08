import { useEffect, useState } from 'react'
import { Moon, Mic, Speaker, Sun, Monitor } from 'lucide-react'

import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Separator } from '@/components/ui/separator'
import type { Theme } from '@/lib/theme'

export { useTheme } from '@/lib/theme'
export type { Theme } from '@/lib/theme'

type MediaDevice = { deviceId: string; label: string }

function useMediaDevices(kind: 'audioinput' | 'audiooutput') {
  const [devices, setDevices] = useState<MediaDevice[]>([])

  useEffect(() => {
    navigator.mediaDevices
      ?.enumerateDevices()
      .then((all) =>
        setDevices(
          all
            .filter((d) => d.kind === kind)
            .map((d, i) => ({
              deviceId: d.deviceId,
              label: d.label || `${kind === 'audioinput' ? 'Mikrofon' : 'Hoparlör'} ${i + 1}`,
            })),
        ),
      )
      .catch(() => {})
  }, [kind])

  return devices
}

type Props = {
  open: boolean
  onClose: () => void
  theme: Theme
  onThemeChange: (t: Theme) => void
}

export function SettingsPanel({ open, onClose, theme, onThemeChange }: Props) {
  const micDevices = useMediaDevices('audioinput')
  const speakerDevices = useMediaDevices('audiooutput')

  const [mic, setMic] = useState('')
  const [speaker, setSpeaker] = useState('')

  useEffect(() => {
    setMic(localStorage.getItem('muhabbet.mic') ?? 'default')
    setSpeaker(localStorage.getItem('muhabbet.speaker') ?? 'default')
  }, [])

  function saveMic(id: string) {
    setMic(id)
    localStorage.setItem('muhabbet.mic', id)
  }

  function saveSpeaker(id: string) {
    setSpeaker(id)
    localStorage.setItem('muhabbet.speaker', id)
  }

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-80 overflow-y-auto">
        <SheetHeader className="mb-4">
          <SheetTitle>Ayarlar</SheetTitle>
        </SheetHeader>

        {/* Theme */}
        <section className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-3">
            Görünüm
          </p>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: 'light', label: 'Açık', Icon: Sun },
                { value: 'dark', label: 'Koyu', Icon: Moon },
                { value: 'system', label: 'Sistem', Icon: Monitor },
              ] as const
            ).map(({ value, label, Icon }) => (
              <button
                key={value}
                onClick={() => onThemeChange(value)}
                className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  theme === value
                    ? 'border-primary bg-primary/10 text-primary font-medium'
                    : 'hover:bg-muted'
                }`}
              >
                <Icon className="size-5" />
                {label}
              </button>
            ))}
          </div>
        </section>

        <Separator className="my-4" />

        {/* Microphone */}
        <section className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-3">
            Ses Girişi
          </p>
          <div className="grid gap-2">
            <Label htmlFor="mic-select" className="flex items-center gap-2 text-sm">
              <Mic className="size-4" /> Mikrofon
            </Label>
            {micDevices.length > 0 ? (
              <Select value={mic} onValueChange={saveMic}>
                <SelectTrigger id="mic-select">
                  <SelectValue placeholder="Seç…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="default">Sistem varsayılanı</SelectItem>
                  {micDevices.map((d) => (
                    <SelectItem key={d.deviceId} value={d.deviceId}>
                      {d.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <p className="text-sm text-muted-foreground">
                Mikrofon listesi için sesli arama başlatın.
              </p>
            )}
          </div>
        </section>

        <Separator className="my-4" />

        {/* Speaker */}
        <section className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-3">
            Ses Çıkışı
          </p>
          <div className="grid gap-2">
            <Label htmlFor="speaker-select" className="flex items-center gap-2 text-sm">
              <Speaker className="size-4" /> Hoparlör
            </Label>
            {speakerDevices.length > 0 ? (
              <Select value={speaker} onValueChange={saveSpeaker}>
                <SelectTrigger id="speaker-select">
                  <SelectValue placeholder="Seç…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="default">Sistem varsayılanı</SelectItem>
                  {speakerDevices.map((d) => (
                    <SelectItem key={d.deviceId} value={d.deviceId}>
                      {d.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <p className="text-sm text-muted-foreground">
                Hoparlör listesi tarayıcınız tarafından desteklenmiyor olabilir.
              </p>
            )}
          </div>
        </section>
      </SheetContent>
    </Sheet>
  )
}
