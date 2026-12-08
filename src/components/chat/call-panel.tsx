import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  MonitorUp,
  MonitorX,
  Phone,
  PhoneOff,
  Settings2,
  Volume2,
} from 'lucide-react'

import { Avatar } from '@/components/chat/avatar'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { Member } from '@/lib/chat.functions'
import type { CallController } from '@/lib/call'
import { cn } from '@/lib/utils'

type SinkElement = HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }

/** Plays one remote person's voice on the chosen speaker. */
function StreamAudio({
  stream,
  outputId,
  onBlocked,
  retry,
}: {
  stream: MediaStream
  outputId: string
  /** The browser refused to start the sound without a click. */
  onBlocked: () => void
  /** Changes whenever the person clicks "Sesi aç", to try playing again. */
  retry: number
}) {
  const ref = useRef<SinkElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (el.srcObject !== stream) el.srcObject = stream
    el.play().catch(() => onBlocked())
  }, [stream, retry, onBlocked])
  useEffect(() => {
    const el = ref.current
    if (!el?.setSinkId) return
    el.setSinkId(outputId || 'default').catch(() => {
      /* the speaker is gone: the browser keeps using the default one */
    })
  }, [outputId, stream])
  return <audio ref={ref} autoPlay playsInline />
}

function StreamVideo({
  stream,
  muted = false,
  label,
}: {
  stream: MediaStream
  muted?: boolean
  label: string
}) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const el = ref.current
    if (el) el.srcObject = stream
  }, [stream])
  return (
    <div className="group relative overflow-hidden rounded-xl bg-black">
      <video
        ref={ref}
        autoPlay
        playsInline
        muted={muted}
        className="max-h-[40dvh] w-full object-contain"
        aria-label={label}
      />
      <span className="absolute bottom-2 left-2 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-white">
        {label}
      </span>
      <Button
        type="button"
        variant="secondary"
        size="icon-xs"
        className="absolute top-2 right-2 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 max-sm:opacity-100"
        aria-label="Tam ekran"
        onClick={() => void ref.current?.requestFullscreen?.()}
      >
        <Maximize2 />
      </Button>
    </div>
  )
}

/** Microphone and speaker pickers. */
function DeviceSettings({ call }: { call: CallController }) {
  const { inputs, outputs, inputId, outputId, hasMic, canPickOutput } = call
  const defaultOut = outputs.find((o) => o.id === 'default')?.id ?? outputs[0]?.id ?? ''
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="icon-sm" aria-label="Ses ayarları">
          <Settings2 />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-3">
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 text-sm font-medium">
            <Mic className="size-4" /> Giriş aygıtı (mikrofon)
          </p>
          {inputs.length > 0 ? (
            <Select value={inputId} onValueChange={(id) => void call.switchInput(id)}>
              <SelectTrigger className="w-full" aria-label="Mikrofon seç">
                <SelectValue placeholder="Mikrofon seç" />
              </SelectTrigger>
              <SelectContent>
                {inputs.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <Button type="button" size="sm" variant="outline" onClick={() => void call.switchInput('')}>
              Mikrofonu dene
            </Button>
          )}
          {!hasMic && inputs.length > 0 && (
            <p className="text-xs text-muted-foreground">Şu an mikrofon yok, bir tane seç.</p>
          )}
        </div>

        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 text-sm font-medium">
            <Volume2 className="size-4" /> Çıkış aygıtı (hoparlör)
          </p>
          {canPickOutput && outputs.length > 0 ? (
            <Select value={outputId || defaultOut} onValueChange={call.switchOutput}>
              <SelectTrigger className="w-full" aria-label="Hoparlör seç">
                <SelectValue placeholder="Hoparlör seç" />
              </SelectTrigger>
              <SelectContent>
                {outputs.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <p className="text-xs text-muted-foreground">
              Bu tarayıcı çıkış aygıtı seçmeyi desteklemiyor. Ses cihazının varsayılan çıkışından
              çalar (Chrome ve Edge destekler).
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

export function CallPanel({
  call,
  inCallIds,
  online,
  selfId,
  avatarFor,
}: {
  call: CallController
  /** Everyone in the call according to the room poll (used while I am not in it). */
  inCallIds: string[]
  online: Member[]
  selfId: string
  avatarFor: (clientId: string) => string | null
}) {
  const { phase, members, remotes, muted, screenStream, sharing, canShare } = call
  const [blocked, setBlocked] = useState(false)
  const [retry, setRetry] = useState(0)
  const markBlocked = useCallback(() => setBlocked(true), [])

  if (phase === 'idle') {
    if (inCallIds.length === 0) return null
    const names = inCallIds
      .map((id) => online.find((m) => m.clientId === id)?.name)
      .filter((n): n is string => !!n)
    return (
      <div className="flex items-center gap-3 border-b bg-emerald-500/10 px-3 py-2 sm:px-5">
        <Volume2 className="size-4 shrink-0 text-emerald-600" />
        <p className="min-w-0 flex-1 truncate text-sm">
          <span className="font-semibold">Sesli arama sürüyor</span>
          {names.length > 0 && (
            <span className="text-muted-foreground"> · {names.slice(0, 3).join(', ')}</span>
          )}
        </p>
        <Button size="sm" onClick={() => void call.join()}>
          <Phone /> Katıl
        </Button>
      </div>
    )
  }

  if (phase === 'joining') {
    return (
      <div className="flex items-center gap-3 border-b bg-muted px-3 py-2 text-sm sm:px-5">
        <Loader2 className="size-4 animate-spin" />
        Aramaya bağlanılıyor…
      </div>
    )
  }

  const others = members.filter((m) => m.clientId !== selfId)
  const sharers = others.filter((m) => m.sharing && remotes[m.clientId]?.screen)

  return (
    <section
      className="border-b bg-card/70 px-3 py-3 sm:px-5"
      aria-label="Sesli arama"
    >
      {Object.entries(remotes).map(([id, r]) =>
        r.audio ? (
          <StreamAudio
            key={id}
            stream={r.audio}
            outputId={call.outputId}
            onBlocked={markBlocked}
            retry={retry}
          />
        ) : null,
      )}

      {blocked && (
        <div className="mb-3 flex items-center gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
          <Volume2 className="size-4 shrink-0 text-amber-600" />
          <p className="min-w-0 flex-1">Tarayıcı sesi engelledi. Duymak için butona dokun.</p>
          <Button
            size="sm"
            onClick={() => {
              setBlocked(false)
              setRetry((n) => n + 1)
            }}
          >
            Sesi aç
          </Button>
        </div>
      )}

      {(sharing || sharers.length > 0) && (
        <div className={cn('mb-3 grid gap-2', sharers.length + (sharing ? 1 : 0) > 1 && 'sm:grid-cols-2')}>
          {sharers.map((m) => {
            const stream = remotes[m.clientId]?.screen
            return stream ? (
              <StreamVideo key={m.clientId} stream={stream} label={`${m.name} ekranını paylaşıyor`} />
            ) : null
          })}
          {sharing && screenStream && (
            <StreamVideo stream={screenStream} muted label="Ekranın paylaşılıyor" />
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <ul className="flex min-w-0 flex-1 flex-wrap items-center gap-2" aria-label="Aramadakiler">
          {members.map((m) => (
            <li
              key={m.clientId}
              className="flex items-center gap-1.5 rounded-full border bg-background py-0.5 pr-3 pl-0.5 text-sm"
            >
              <Avatar
                name={m.name}
                color={m.color}
                src={avatarFor(m.clientId)}
                className="size-6 text-[10px] ring-0"
              />
              <span className="max-w-24 truncate font-medium">
                {m.clientId === selfId ? 'Sen' : m.name}
              </span>
              {m.sharing && <MonitorUp className="size-3.5 text-primary" aria-label="Ekran paylaşıyor" />}
              {m.clientId === selfId && muted && (
                <MicOff className="size-3.5 text-destructive" aria-label="Mikrofon kapalı" />
              )}
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant={muted ? 'destructive' : 'outline'}
            size="icon-sm"
            onClick={call.toggleMute}
            aria-label={muted ? 'Mikrofonu aç' : 'Mikrofonu kapat'}
            aria-pressed={muted}
          >
            {muted ? <MicOff /> : <Mic />}
          </Button>
          <DeviceSettings call={call} />
          {canShare && (
            <Button
              type="button"
              variant={sharing ? 'default' : 'outline'}
              size="icon-sm"
              onClick={() => void call.toggleShare()}
              aria-label={sharing ? 'Ekran paylaşımını durdur' : 'Ekranını paylaş'}
              aria-pressed={sharing}
            >
              {sharing ? <MonitorX /> : <MonitorUp />}
            </Button>
          )}
          <Button type="button" variant="destructive" size="sm" onClick={call.leave}>
            <PhoneOff /> Ayrıl
          </Button>
        </div>
      </div>
    </section>
  )
}
