import { useRef, useState } from 'react'
import { Camera, Check, Loader2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { IMAGE_ACCEPT, prepareImage } from '@/lib/image'
import { AVATAR_COLORS } from '@/lib/profile'
import { MAX_AVATAR_DATA_LENGTH } from '@/lib/spam'
import { cn } from '@/lib/utils'

import { Avatar } from './avatar'

export function ProfileFields({
  name,
  color,
  avatar,
  onNameChange,
  onColorChange,
  onAvatarChange,
  idPrefix = 'profile',
}: {
  name: string
  color: string
  avatar: string | null
  onNameChange: (value: string) => void
  onColorChange: (value: string) => void
  onAvatarChange: (value: string | null) => void
  idPrefix?: string
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  async function handleFile(file: File | undefined) {
    if (!file) return
    setBusy(true)
    try {
      onAvatarChange(
        await prepareImage(file, { maxSide: 256, maxLength: MAX_AVATAR_DATA_LENGTH, square: true }),
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Fotoğraf yüklenemedi.')
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor={`${idPrefix}-name`}>Takma adın</Label>
        <div className="flex items-center gap-3">
          <Avatar name={name || '?'} color={color} src={avatar} className="size-10" />
          <Input
            id={`${idPrefix}-name`}
            value={name}
            maxLength={24}
            autoComplete="nickname"
            placeholder="ör. Deniz"
            onChange={(e) => onNameChange(e.target.value)}
            className="h-10"
          />
        </div>
      </div>
      <div className="grid gap-2">
        <span className="text-sm font-medium">Profil fotoğrafı</span>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept={IMAGE_ACCEPT}
            className="sr-only"
            tabIndex={-1}
            aria-label="Profil fotoğrafı seç"
            onChange={(e) => void handleFile(e.target.files?.[0])}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
          >
            {busy ? <Loader2 className="animate-spin" /> : <Camera />}
            {avatar ? 'Fotoğrafı değiştir' : 'Fotoğraf yükle'}
          </Button>
          {avatar && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-muted-foreground hover:text-destructive"
              onClick={() => onAvatarChange(null)}
            >
              <Trash2 /> Kaldır
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          İstersen eklemeyebilirsin; fotoğraf yoksa renkli baş harfin görünür.
        </p>
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Rengin</legend>
        <div className="flex flex-wrap gap-2">
          {AVATAR_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Renk ${c}`}
              aria-pressed={c === color}
              onClick={() => onColorChange(c)}
              className={cn(
                'inline-flex size-8 items-center justify-center rounded-full text-white transition-transform outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 motion-reduce:transition-none',
                c === color ? 'scale-110 ring-2 ring-foreground/70 ring-offset-2 ring-offset-card' : 'hover:scale-105',
              )}
              style={{ backgroundColor: c }}
            >
              {c === color && <Check className="size-4" />}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  )
}
