import { useEffect, useRef, useState } from 'react'
import { Link, createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { ArrowRight, Crown, Hash, Loader2, LogOut, Plus, Settings, Sparkles, X } from 'lucide-react'
import { toast } from 'sonner'

import { Avatar } from '@/components/chat/avatar'
import { ColorSchemePicker } from '@/components/chat/color-scheme-picker'
import { Logo } from '@/components/chat/logo'
import { ProfileFields } from '@/components/chat/profile-fields'
import { SettingsPanel, useTheme } from '@/components/chat/settings-panel'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { createRoom } from '@/lib/chat.functions'
import { getMe, logoutUser } from '@/lib/auth.functions'
import { AVATAR_COLORS, ROOM_EMOJIS, useProfile, useRecentRooms } from '@/lib/profile'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/')({
  loader: async () => {
    const me = await getMe()
    if (!me) throw redirect({ to: '/giris' })
    if (me.isBanned) throw redirect({ to: '/giris' })
    return { me }
  },
  component: Home,
})

function parseRoomCode(input: string) {
  const trimmed = input.trim().toLowerCase()
  const fromLink = trimmed.match(/\/oda\/([a-z0-9]{4,12})/)
  if (fromLink) return fromLink[1]
  return /^[a-z0-9]{4,12}$/.test(trimmed) ? trimmed : null
}

// Mouse-following purple glow
function MouseGlow() {
  const glowRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const move = (e: MouseEvent) => {
      if (!glowRef.current) return
      glowRef.current.style.left = `${e.clientX}px`
      glowRef.current.style.top = `${e.clientY}px`
    }
    window.addEventListener('mousemove', move, { passive: true })
    return () => window.removeEventListener('mousemove', move)
  }, [])

  return (
    <div
      ref={glowRef}
      aria-hidden="true"
      className="pointer-events-none fixed z-0 -translate-x-1/2 -translate-y-1/2 rounded-full"
      style={{
        width: 480,
        height: 480,
        background:
          'radial-gradient(circle, oklch(0.55 0.25 290 / 0.18) 0%, transparent 70%)',
        transition: 'left 0.07s ease-out, top 0.07s ease-out',
      }}
    />
  )
}

function Home() {
  const { me } = Route.useLoaderData()
  const navigate = useNavigate()
  const { profile, ready, saveProfile } = useProfile()
  const { rooms: recentRooms, forget } = useRecentRooms()
  const { theme, setTheme } = useTheme()

  const [name, setName] = useState('')
  const [color, setColor] = useState(AVATAR_COLORS[0])
  const [avatar, setAvatar] = useState<string | null>(null)
  const [roomName, setRoomName] = useState('')
  const [emoji, setEmoji] = useState(ROOM_EMOJIS[0])
  const [joinInput, setJoinInput] = useState('')
  const [creating, setCreating] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [newRoomOpen, setNewRoomOpen] = useState(false)

  useEffect(() => {
    if (profile) {
      setName(profile.name)
      setColor(profile.color)
      setAvatar(profile.avatar)
    }
  }, [profile])

  function ensureProfile() {
    if (!name.trim()) {
      toast.error('Önce kendine bir takma ad seç.')
      return null
    }
    return saveProfile({ name, color, avatar })
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    const me = ensureProfile()
    if (!me) return
    if (!roomName.trim()) {
      toast.error('Odana bir isim ver.')
      return
    }
    setCreating(true)
    try {
      const room = await createRoom({
        data: {
          name: me.name,
          color: me.color,
          roomName: roomName.trim(),
          emoji,
        },
      })
      setNewRoomOpen(false)
      await navigate({ to: '/oda/$code', params: { code: room.code } })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Oda oluşturulamadı. Lütfen tekrar dene.')
      setCreating(false)
    }
  }

  function handleJoin(e: React.FormEvent) {
    e.preventDefault()
    const code = parseRoomCode(joinInput)
    if (!code) {
      toast.error('Geçerli bir oda kodu ya da bağlantısı gir.')
      return
    }
    if (!ensureProfile()) return
    void navigate({ to: '/oda/$code', params: { code } })
  }

  async function handleLogout() {
    await logoutUser()
    await navigate({ to: '/giris' })
  }

  return (
    <div className="discord-layout relative overflow-hidden">
      <MouseGlow />

      {/* ── Discord-style left sidebar ── */}
      <aside className="discord-sidebar flex flex-col items-center gap-2 py-3 px-2">
        {/* Logo pill */}
        <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/30 text-xl font-bold select-none transition-all hover:rounded-xl">
          M
        </div>

        <div className="w-8 h-px bg-border my-1" />

        {/* Recent rooms as server icons */}
        {recentRooms.slice(0, 7).map((room) => (
          <Link
            key={room.code}
            to="/oda/$code"
            params={{ code: room.code }}
            onClick={(e) => { if (!ensureProfile()) e.preventDefault() }}
            title={room.name}
            className="group relative flex h-12 w-12 items-center justify-center rounded-3xl bg-card border text-xl transition-all hover:rounded-xl hover:border-primary/40 hover:bg-primary/10 hover:shadow-sm"
          >
            {room.emoji}
            {/* pill indicator on left */}
            <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r bg-primary opacity-0 group-hover:opacity-100 transition-opacity" />
          </Link>
        ))}

        {/* Add new room */}
        <button
          title="Yeni oda kur"
          onClick={() => setNewRoomOpen(true)}
          className="flex h-12 w-12 items-center justify-center rounded-3xl border border-dashed text-muted-foreground transition-all hover:rounded-xl hover:border-primary hover:text-primary"
        >
          <Plus className="size-5" />
        </button>

        {/* Spacer */}
        <div className="flex-1" />
        <div className="w-8 h-px bg-border mb-1" />

        {/* Admin link (super admin only) */}
        {me.isSuperAdmin && (
          <Link
            to="/admin"
            title="Yönetici Paneli"
            className="flex h-12 w-12 items-center justify-center rounded-3xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 transition-all hover:rounded-xl hover:bg-amber-500/20"
          >
            <Crown className="size-5" />
          </Link>
        )}

        {/* Settings */}
        <button
          title="Ayarlar"
          onClick={() => setSettingsOpen(true)}
          className="flex h-12 w-12 items-center justify-center rounded-3xl border text-muted-foreground transition-all hover:rounded-xl hover:border-primary/40 hover:text-primary"
        >
          <Settings className="size-5" />
        </button>

        {/* User avatar / logout */}
        <div className="relative group">
          {profile ? (
            <button
              title={`${me.username} — Çıkış yap`}
              onClick={handleLogout}
              className="flex h-12 w-12 items-center justify-center rounded-3xl overflow-hidden border transition-all hover:rounded-xl"
            >
              <Avatar name={profile.name} color={profile.color} src={profile.avatar} className="size-full text-xs ring-0" />
              <span className="absolute inset-0 bg-background/60 opacity-0 group-hover:opacity-100 flex items-center justify-center rounded-3xl group-hover:rounded-xl transition-all">
                <LogOut className="size-4 text-foreground" />
              </span>
            </button>
          ) : (
            <button
              title="Çıkış yap"
              onClick={handleLogout}
              className="flex h-12 w-12 items-center justify-center rounded-3xl border text-muted-foreground transition-all hover:rounded-xl"
            >
              <LogOut className="size-4" />
            </button>
          )}
        </div>
      </aside>

      {/* ── Main content ── */}
      <div className="discord-main overflow-y-auto relative z-10">
        <div className="min-h-screen">
          <header className="mx-auto flex max-w-content items-center justify-between px-4 py-5 sm:px-6">
            <Logo />
            <div className="flex items-center gap-2">
              {ready && profile && (
                <div className="flex items-center gap-2 rounded-full border bg-card/80 py-1 pr-3 pl-1 text-sm shadow-sm backdrop-blur">
                  <Avatar
                    name={profile.name}
                    color={profile.color}
                    src={profile.avatar}
                    className="size-7 text-xs ring-0"
                  />
                  <span className="font-medium">{profile.name}</span>
                </div>
              )}
              <span className="text-xs text-muted-foreground hidden sm:block">
                {me.username}
                {me.isSuperAdmin && (
                  <Crown className="size-3 inline ml-1 text-amber-500" />
                )}
              </span>
              <ColorSchemePicker />
            </div>
          </header>

          <main className="mx-auto grid max-w-content items-start gap-10 px-4 pt-6 pb-16 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:gap-14 lg:pt-14">
            <section className="lg:pt-6">
              <p className="mb-5 inline-flex items-center gap-2 rounded-full bg-accent px-3 py-1 text-sm font-medium text-accent-foreground">
                <Sparkles className="size-4" /> Kurulum yok, indirme yok
              </p>
              <h1 className="font-display text-5xl leading-[0.95] font-extrabold tracking-tight text-balance sm:text-6xl lg:text-7xl">
                Arkadaşlarınla <span className="text-primary">muhabbetin</span> en kısa yolu.
              </h1>
              <p className="mt-6 max-w-reading text-lg text-muted-foreground">
                Bir oda kur, bağlantıyı gruba at, herkes saniyeler içinde içeride. Kim çevrimiçi,
                kim yazıyor — hepsi anında.
              </p>

              {/* Recent rooms list (channel style) */}
              {recentRooms.length > 0 && (
                <div className="mt-8">
                  <h2 className="mb-3 text-sm font-semibold text-muted-foreground uppercase tracking-widest">Son Odalar</h2>
                  <ul className="grid gap-1.5">
                    {recentRooms.map((room) => (
                      <li key={room.code} className="group flex items-center gap-2">
                        <Link
                          to="/oda/$code"
                          params={{ code: room.code }}
                          onClick={(e) => { if (!ensureProfile()) e.preventDefault() }}
                          className="flex flex-1 items-center gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-primary/8 hover:text-primary group-hover:bg-primary/5"
                        >
                          <Hash className="size-4 text-muted-foreground group-hover:text-primary" />
                          <span className="font-medium text-sm">{room.name}</span>
                          <span className="text-xs text-muted-foreground ml-auto">{room.emoji}</span>
                        </Link>
                        <Button variant="ghost" size="icon-sm" onClick={() => forget(room.code)}>
                          <X className="size-3.5" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {/* Join/Create card */}
            <section
              aria-labelledby="start-heading"
              className="rounded-3xl border bg-card p-5 shadow-xl shadow-primary/5 sm:p-7 relative z-10"
            >
              <h2 id="start-heading" className="font-display text-2xl font-bold">
                Sohbete başla
              </h2>
              <p className="mt-1 mb-6 text-sm text-muted-foreground">
                Arkadaşların seni bu isim, renk ve fotoğrafla görecek.
              </p>

              <ProfileFields
                idPrefix="home"
                name={name}
                color={color}
                avatar={avatar}
                onNameChange={setName}
                onColorChange={setColor}
                onAvatarChange={setAvatar}
              />

              <Tabs defaultValue="join" className="mt-7">
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="join">Odaya katıl</TabsTrigger>
                  <TabsTrigger value="create">Yeni oda kur</TabsTrigger>
                </TabsList>

                <TabsContent value="join" className="mt-4">
                  <form onSubmit={handleJoin} className="grid gap-4">
                    <div className="grid gap-2">
                      <Label htmlFor="join-code">Oda kodu ya da bağlantısı</Label>
                      <Input
                        id="join-code"
                        value={joinInput}
                        placeholder="ör. k7m2qa"
                        onChange={(e) => setJoinInput(e.target.value)}
                        className="h-10"
                      />
                      <p className="text-xs text-muted-foreground">
                        Arkadaşının sana gönderdiği kodu ya da davet bağlantısını yapıştır.
                      </p>
                    </div>
                    <Button type="submit" size="lg" className="h-11 text-base">
                      <ArrowRight /> Odaya gir
                    </Button>
                  </form>
                </TabsContent>

                <TabsContent value="create" className="mt-4">
                  <form onSubmit={handleCreate} className="grid gap-4">
                    <div className="grid gap-2">
                      <Label htmlFor="room-name">Oda adı</Label>
                      <Input
                        id="room-name"
                        value={roomName}
                        maxLength={40}
                        placeholder="ör. Cuma akşamı ekibi"
                        onChange={(e) => setRoomName(e.target.value)}
                        className="h-10"
                      />
                    </div>
                    <fieldset>
                      <legend className="mb-2 text-sm font-medium">Oda simgesi</legend>
                      <div className="flex flex-wrap gap-1.5">
                        {ROOM_EMOJIS.map((em) => (
                          <button
                            key={em}
                            type="button"
                            aria-label={`Simge ${em}`}
                            aria-pressed={em === emoji}
                            onClick={() => setEmoji(em)}
                            className={cn(
                              'inline-flex size-9 items-center justify-center rounded-lg border text-lg transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 motion-reduce:transition-none',
                              em === emoji ? 'border-primary bg-primary/10' : 'bg-background hover:bg-muted',
                            )}
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                    <Button type="submit" size="lg" className="h-11 text-base" disabled={creating}>
                      {creating ? <Loader2 className="animate-spin" /> : <ArrowRight />}
                      {creating ? 'Oda hazırlanıyor…' : 'Odayı kur ve gir'}
                    </Button>
                  </form>
                </TabsContent>
              </Tabs>
            </section>
          </main>

          <footer className="mx-auto max-w-content px-4 pb-8 text-sm text-muted-foreground sm:px-6">
            Muhabbet · {me.username} olarak giriş yapıldı
          </footer>
        </div>
      </div>

      {/* Settings panel */}
      <SettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        theme={theme}
        onThemeChange={setTheme}
      />

      {/* Quick new room dialog (from sidebar + button) */}
      <Dialog open={newRoomOpen} onOpenChange={setNewRoomOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Yeni Oda Kur</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="grid gap-4 mt-2">
            <div className="grid gap-2">
              <Label htmlFor="qr-name">Oda adı</Label>
              <Input
                id="qr-name"
                value={roomName}
                maxLength={40}
                placeholder="ör. Oyun gecesi"
                onChange={(e) => setRoomName(e.target.value)}
              />
            </div>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Simge</legend>
              <div className="flex flex-wrap gap-1.5">
                {ROOM_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setEmoji(em)}
                    className={cn(
                      'inline-flex size-9 items-center justify-center rounded-lg border text-lg transition-colors',
                      em === emoji ? 'border-primary bg-primary/10' : 'hover:bg-muted',
                    )}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </fieldset>
            <Button type="submit" disabled={creating} className="h-11">
              {creating ? <Loader2 className="animate-spin" /> : <Plus />}
              {creating ? 'Oluşturuluyor…' : 'Odayı kur'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
