import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, createFileRoute, notFound, redirect, useNavigate } from '@tanstack/react-router'
import {
  ArrowLeft,
  Ban,
  Check,
  Copy,
  CornerUpLeft,
  Crown,
  EllipsisVertical,
  EyeOff,
  ImagePlus,
  KeyRound,
  Loader2,
  MessageCircleHeart,
  Pencil,
  Phone,
  SendHorizonal,
  ShieldCheck,
  Smile,
  Timer,
  Trash2,
  Undo2,
  Users,
  WifiOff,
  X,
} from 'lucide-react'
import { toast } from 'sonner'

import { Avatar } from '@/components/chat/avatar'
import { CallPanel } from '@/components/chat/call-panel'
import { ProfileFields } from '@/components/chat/profile-fields'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import {
  banMember,
  changeRoomCode,
  deleteMessage,
  getAvatars,
  getImage,
  getRoom,
  pollRoom,
  sendMessage,
  setAvatar,
  setTyping,
  unbanMember,
  type BannedMember,
  type ChatMessage,
  type ChatRoom,
  type Member,
  type ReplyPreview,
} from '@/lib/chat.functions'
import { getMe } from '@/lib/auth.functions'
import { rememberAfterLogin } from '@/lib/after-login'
import { useCall } from '@/lib/call'
import { useDevice, type DeviceInfo } from '@/lib/device'
import { IMAGE_ACCEPT, prepareImage } from '@/lib/image'
import {
  AVATAR_COLORS,
  useHiddenMessages,
  useProfile,
  useRecentRooms,
  type Profile,
  type ProfileInput,
} from '@/lib/profile'
import { MAX_IMAGE_DATA_LENGTH } from '@/lib/spam'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/oda/$code')({
  loader: async ({ params }) => {
    // Arkadaşlar davet bağlantısına tıklayınca giriş yapmamışsa önce giriş / kayıt ekranına gider,
    // giriş yapınca bu odaya geri döner.
    const me = await getMe()
    if (!me) {
      rememberAfterLogin(`/oda/${params.code}`)
      throw redirect({ to: '/giris' })
    }
    const room = await getRoom({ data: { code: params.code } })
    if (!room) throw notFound()
    return room
  },
  head: ({ loaderData }) => ({
    meta: loaderData ? [{ title: `${loaderData.emoji} ${loaderData.name} · Muhabbet` }] : [],
  }),
  component: RoomPage,
})

type BanTarget = { clientId: string; name: string }

const QUICK_EMOJIS = ['😂', '❤️', '👍', '🙌', '🔥', '😍', '🥲', '😮', '🎉', '🙏', '👀', '😎', '🤔', '💯', '🍕', '☕']
const POLL_MS = 2000
const HIDDEN_POLL_MS = 6000
/** Spam protection: at least 2 seconds between two messages (the server checks it too). */
const SEND_COOLDOWN_MS = 2000

function identityOf(profile: Profile, device: DeviceInfo) {
  return {
    clientId: profile.clientId,
    secret: profile.secret,
    name: profile.name,
    color: profile.color,
    device,
  }
}

/** Server messages are Turkish and meant for people; network errors are not. */
function friendlyError(error: unknown, fallback: string) {
  if (error instanceof Error && /[ğüşıöçĞÜŞİÖÇ]/.test(error.message)) return error.message
  return fallback
}

/** Sohbet fotoğrafları mesajla birlikte değil, görünürken ayrı çekilir (yoklama hafif kalsın). */
const imageCache = new Map<string, Promise<string>>()

function loadChatImage(roomCode: string, messageId: number): Promise<string> {
  const key = `${roomCode}:${messageId}`
  let cached = imageCache.get(key)
  if (!cached) {
    cached = getImage({ data: { code: roomCode, messageId } })
      .then((dataUrl) => {
        if (!dataUrl) throw new Error('empty')
        const match = /^data:([^;]+);base64,(.*)$/.exec(dataUrl)
        if (!match) throw new Error('bad')
        const binary = atob(match[2])
        const bytes = new Uint8Array(binary.length)
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
        return URL.createObjectURL(new Blob([bytes], { type: match[1] }))
      })
      .catch((error: unknown) => {
        imageCache.delete(key)
        throw error
      })
    imageCache.set(key, cached)
  }
  return cached
}

function ChatImage({
  roomCode,
  messageId,
  alt,
  withCaption,
}: {
  roomCode: string
  messageId: number
  alt: string
  withCaption: boolean
}) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    loadChatImage(roomCode, messageId).then(
      (u) => alive && setUrl(u),
      () => alive && setFailed(true),
    )
    return () => {
      alive = false
    }
  }, [roomCode, messageId])

  if (failed) {
    return <p className="text-sm text-muted-foreground italic">📷 Fotoğraf yüklenemedi</p>
  }
  if (!url) return <Skeleton className={cn('h-40 w-56 rounded-xl', withCaption && 'mb-1.5')} />
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className={cn('block', withCaption && 'mb-1.5')}>
      <img
        src={url}
        alt={alt}
        className="max-h-72 w-auto max-w-full rounded-xl bg-muted object-contain sm:max-w-xs"
      />
    </a>
  )
}

function RoomPage() {
  const room = Route.useLoaderData()
  const { profile, ready, saveProfile } = useProfile()
  const { remember } = useRecentRooms()
  const device = useDevice()
  const [editingProfile, setEditingProfile] = useState(false)

  useEffect(() => {
    remember({ code: room.code, name: room.name, emoji: room.emoji })
  }, [room.code, room.name, room.emoji, remember])

  if (!ready) {
    return (
      <div className="flex h-dvh items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Yükleniyor" />
      </div>
    )
  }

  if (!profile) {
    return <JoinGate room={room} onJoin={saveProfile} />
  }

  if (!device) {
    return (
      <div className="flex h-dvh items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Yükleniyor" />
      </div>
    )
  }

  return (
    <>
      <ChatRoomView
        room={room}
        profile={profile}
        device={device}
        onEditProfile={() => setEditingProfile(true)}
      />
      <ProfileDialog
        open={editingProfile}
        onOpenChange={setEditingProfile}
        profile={profile}
        onSave={(p) => {
          saveProfile(p)
          setEditingProfile(false)
          toast.success('Profilin güncellendi.')
        }}
      />
    </>
  )
}

function JoinGate({
  room,
  onJoin,
}: {
  room: ChatRoom
  onJoin: (p: ProfileInput) => void
}) {
  const [name, setName] = useState('')
  const [color, setColor] = useState(AVATAR_COLORS[0])
  const [avatar, setAvatarImage] = useState<string | null>(null)
  return (
    <div className="flex min-h-dvh items-center justify-center bg-dots px-4 py-10">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim()) {
            toast.error('Bir takma ad seç.')
            return
          }
          onJoin({ name, color, avatar })
        }}
        className="w-full max-w-md rounded-3xl border bg-card p-6 shadow-xl shadow-primary/5 sm:p-8"
      >
        <span className="text-4xl">{room.emoji}</span>
        <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight">{room.name}</h1>
        <p className="mt-1 mb-6 text-muted-foreground">
          Bu odaya davet edildin. Katılmadan önce kendini tanıt.
        </p>
        <ProfileFields
          idPrefix="gate"
          name={name}
          color={color}
          avatar={avatar}
          onNameChange={setName}
          onColorChange={setColor}
          onAvatarChange={setAvatarImage}
        />
        <Button type="submit" size="lg" className="mt-6 h-11 w-full text-base">
          Sohbete katıl
        </Button>
        <Link to="/" className="mt-4 block text-center text-sm text-muted-foreground hover:text-foreground">
          Ana sayfaya dön
        </Link>
      </form>
    </div>
  )
}

function ProfileDialog({
  open,
  onOpenChange,
  profile,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  profile: Profile
  onSave: (p: ProfileInput) => void
}) {
  const [name, setName] = useState(profile.name)
  const [color, setColor] = useState(profile.color)
  const [avatar, setAvatarImage] = useState<string | null>(profile.avatar)
  useEffect(() => {
    if (open) {
      setName(profile.name)
      setColor(profile.color)
      setAvatarImage(profile.avatar)
    }
  }, [open, profile])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (name.trim()) onSave({ name, color, avatar })
          }}
        >
          <DialogHeader className="mb-5">
            <DialogTitle>Profilini düzenle</DialogTitle>
            <DialogDescription>Yeni mesajların bu isim ve renkle görünecek; fotoğrafın herkese hemen yansır.</DialogDescription>
          </DialogHeader>
          <ProfileFields
            idPrefix="edit"
            name={name}
            color={color}
            avatar={avatar}
            onNameChange={setName}
            onColorChange={setColor}
            onAvatarChange={setAvatarImage}
          />
          <DialogFooter className="mt-6">
            <Button type="submit" disabled={!name.trim()}>
              Kaydet
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ChatRoomView({
  room,
  profile,
  device,
  onEditProfile,
}: {
  room: ChatRoom
  profile: Profile
  device: DeviceInfo
  onEditProfile: () => void
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [online, setOnline] = useState<Member[]>([])
  const [avatars, setAvatars] = useState<Record<string, string>>({})
  const [typing, setTypingNames] = useState<string[]>([])
  const [bans, setBans] = useState<BannedMember[]>([])
  const [isAdmin, setIsAdmin] = useState(false)
  const [adminClientId, setAdminClientId] = useState('')
  const [banned, setBanned] = useState(false)
  const [autoBanned, setAutoBanned] = useState(false)
  const [inCallIds, setInCallIds] = useState<string[]>([])
  const [changeCodeOpen, setChangeCodeOpen] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [connected, setConnected] = useState(true)
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null)
  const [banTarget, setBanTarget] = useState<BanTarget | null>(null)
  const [highlightId, setHighlightId] = useState<number | null>(null)
  const { hidden, hide } = useHiddenMessages(room.code)
  const { forget } = useRecentRooms()
  const navigate = useNavigate()
  const call = useCall(room.code, identityOf(profile, device))
  const lastIdRef = useRef(0)
  const minIdRef = useRef(0)
  const scrollRef = useRef<HTMLDivElement>(null)
  const stickToBottom = useRef(true)
  const avatarSyncedRev = useRef<string | null>(null)

  const mergeMessages = useCallback((incoming: ChatMessage[]) => {
    if (incoming.length === 0) return
    setMessages((prev) => {
      const seen = new Set(prev.map((m) => m.id))
      const fresh = incoming.filter((m) => !seen.has(m.id))
      if (fresh.length === 0) return prev
      return [...prev, ...fresh].sort((a, b) => a.id - b.id)
    })
    const ids = incoming.map((m) => m.id)
    lastIdRef.current = Math.max(lastIdRef.current, ...ids)
    minIdRef.current =
      minIdRef.current === 0 ? Math.min(...ids) : Math.min(minIdRef.current, ...ids)
  }, [])

  const markDeleted = useCallback((ids: number[]) => {
    if (ids.length === 0) return
    const set = new Set(ids)
    setMessages((prev) =>
      prev.some((m) => set.has(m.id) && !m.deleted)
        ? prev.map((m) =>
            set.has(m.id) && !m.deleted ? { ...m, deleted: true, body: '', hasImage: false } : m,
          )
        : prev,
    )
  }, [])

  // Poll for new messages, deletions, online members, typing status and bans.
  useEffect(() => {
    let cancelled = false
    let moved = false
    let timer: ReturnType<typeof setTimeout> | undefined
    async function tick() {
      try {
        const res = await pollRoom({
          data: {
            code: room.code,
            after: lastIdRef.current,
            from: minIdRef.current,
            name: profile.name,
            color: profile.color,
          },
        })
        if (cancelled) return
        if (res.movedTo) {
          // The admin changed the room code: follow it to the new address.
          moved = true
          forget(room.code)
          void navigate({ to: '/oda/$code', params: { code: res.movedTo }, replace: true })
          return
        }
        setBanned(res.banned)
        setAutoBanned(res.autoBanned)
        setInCallIds(res.callMembers)
        mergeMessages(res.messages)
        markDeleted(res.deletedIds)
        setOnline(res.online)
        setAvatars(res.avatars)
        setTypingNames(res.typing)
        setIsAdmin(res.isAdmin)
        setAdminClientId(res.adminClientId)
        setBans(res.bans)
        setConnected(true)
      } catch {
        if (!cancelled) setConnected(false)
      } finally {
        if (!cancelled) {
          setLoaded(true)
          if (!moved) timer = setTimeout(tick, document.hidden ? HIDDEN_POLL_MS : POLL_MS)
        }
      }
    }
    void tick()
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [
    room.code,
    profile.name,
    profile.color,
    forget,
    navigate,
    mergeMessages,
    markDeleted,
  ])

  // Upload my profile photo to this room when the server's copy is missing or out of date.
  useEffect(() => {
    if (!loaded || banned) return
    const serverRev = avatars[profile.clientId] ?? ''
    if (serverRev === profile.avatarRev) return
    if (avatarSyncedRev.current === profile.avatarRev) return
    avatarSyncedRev.current = profile.avatarRev
    const rev = profile.avatarRev
    setAvatar({ data: { avatar: rev ? profile.avatar : null, rev } })
      .then(() => setAvatars((prev) => ({ ...prev, [profile.clientId]: rev })))
      .catch((error: unknown) => {
        toast.error(friendlyError(error, 'Profil fotoğrafın yüklenemedi.'))
      })
  }, [loaded, banned, avatars, profile])

  // Başkalarının profil fotoğrafları yoklamada değil, sürümü değiştiğinde ayrıca çekilir.
  const [avatarImages, setAvatarImages] = useState<Record<string, string>>({})
  const requestedAvatars = useRef(new Set<string>())
  useEffect(() => {
    const missing = Object.entries(avatars).filter(
      ([id, rev]) => id !== profile.clientId && rev && !requestedAvatars.current.has(`${id}:${rev}`),
    )
    if (missing.length === 0) return
    for (const [id, rev] of missing) requestedAvatars.current.add(`${id}:${rev}`)
    getAvatars({ data: { code: room.code, ids: missing.map(([id]) => id) } })
      .then((res) => {
        setAvatarImages((prev) => {
          const next = { ...prev }
          for (const [id, item] of Object.entries(res)) next[`${id}:${item.rev}`] = item.data
          return next
        })
      })
      .catch(() => {
        for (const [id, rev] of missing) requestedAvatars.current.delete(`${id}:${rev}`)
      })
  }, [avatars, profile.clientId, room.code])

  const avatarFor = useCallback(
    (clientId: string) => {
      if (clientId === profile.clientId) return profile.avatar
      const rev = avatars[clientId]
      return rev ? (avatarImages[`${clientId}:${rev}`] ?? null) : null
    },
    [avatars, avatarImages, profile.avatar, profile.clientId],
  )

  const visibleMessages = useMemo(() => messages.filter((m) => !hidden.has(m.id)), [messages, hidden])

  useLayoutEffect(() => {
    const el = scrollRef.current
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight
  }, [visibleMessages, typing.length, replyTo])

  async function handleSend(body: string, image: string | null) {
    stickToBottom.current = true
    const message = await sendMessage({
      data: { code: room.code, body, image, replyToId: replyTo?.id ?? null },
    })
    mergeMessages([message])
    setReplyTo(null)
  }

  async function handleDeleteForEveryone(message: ChatMessage) {
    try {
      await deleteMessage({ data: { code: room.code, messageId: message.id } })
      markDeleted([message.id])
      if (replyTo?.id === message.id) setReplyTo(null)
      toast.success('Mesaj herkesten silindi.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Mesaj silinemedi.')
    }
  }

  function handleDeleteForMe(message: ChatMessage) {
    hide(message.id)
    if (replyTo?.id === message.id) setReplyTo(null)
    toast.success('Mesaj sadece senden silindi.')
  }

  async function handleBan(target: BanTarget) {
    try {
      await banMember({
        data: { code: room.code, targetClientId: target.clientId },
      })
      setOnline((list) => list.filter((m) => m.clientId !== target.clientId))
      // A ban always removes everything the person wrote or sent.
      markDeleted(messages.filter((m) => m.clientId === target.clientId).map((m) => m.id))
      if (replyTo?.clientId === target.clientId) setReplyTo(null)
      setBanTarget(null)
      toast.success(`${target.name} banlandı, mesajları silindi.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Kullanıcı banlanamadı.')
    }
  }

  async function handleUnban(target: BannedMember) {
    try {
      await unbanMember({
        data: { code: room.code, targetClientId: target.clientId },
      })
      setBans((list) => list.filter((b) => b.clientId !== target.clientId))
      toast.success(`${target.name} için ban kaldırıldı.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Ban kaldırılamadı.')
    }
  }

  async function handleChangeCode() {
    try {
      const result = await changeRoomCode({ data: { code: room.code } })
      forget(room.code)
      setChangeCodeOpen(false)
      void navigate({ to: '/oda/$code', params: { code: result.code }, replace: true })
      toast.success(`Oda kodu değişti. Yeni kod: ${result.code}`)
    } catch (error) {
      toast.error(friendlyError(error, 'Oda kodu değiştirilemedi.'))
    }
  }

  function jumpTo(messageId: number) {
    const el = document.getElementById(`msg-${messageId}`)
    if (!el) {
      toast.info('Bu mesaj artık görünmüyor.')
      return
    }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setHighlightId(messageId)
    setTimeout(() => setHighlightId((current) => (current === messageId ? null : current)), 1600)
  }

  if (banned) return <BannedScreen room={room} auto={autoBanned} />

  const sidebar = (
    <RoomSidebar
      room={room}
      online={online}
      bans={bans}
      profile={profile}
      avatarFor={avatarFor}
      isAdmin={isAdmin}
      inCall={call.phase === 'active' ? call.members.map((m) => m.clientId) : inCallIds}
      onEditProfile={onEditProfile}
      onBan={setBanTarget}
      onUnban={handleUnban}
      onChangeCode={() => setChangeCodeOpen(true)}
    />
  )

  return (
    <div className="flex h-dvh bg-background">
      <aside className="hidden w-72 shrink-0 flex-col border-r bg-sidebar lg:flex">
        <div className="border-b px-5 py-4">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" /> Ana sayfa
          </Link>
        </div>
        {sidebar}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b bg-card/80 px-3 py-3 backdrop-blur sm:px-5">
          <Button asChild variant="ghost" size="icon-sm" className="lg:hidden">
            <Link to="/" aria-label="Ana sayfaya dön">
              <ArrowLeft />
            </Link>
          </Button>
          <span className="flex size-10 items-center justify-center rounded-xl bg-muted text-xl">
            {room.emoji}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-2 truncate font-display text-lg leading-tight font-bold">
              <span className="truncate">{room.name}</span>
              {isAdmin && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 font-sans text-xs font-semibold text-primary">
                  <Crown className="size-3" /> Yönetici
                </span>
              )}
            </h1>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {connected ? (
                <>
                  <span className="size-2 rounded-full bg-emerald-500" />
                  {online.length} çevrimiçi
                </>
              ) : (
                <>
                  <WifiOff className="size-3.5 text-destructive" /> Bağlantı yeniden kuruluyor…
                </>
              )}
            </p>
          </div>
          <div className="hidden -space-x-2 sm:flex">
            {online.slice(0, 4).map((m) => (
              <Avatar
                key={m.clientId}
                name={m.name}
                color={m.color}
                src={avatarFor(m.clientId)}
                className="size-8 text-xs"
              />
            ))}
          </div>
          {call.phase !== 'active' && (
            <Button
              variant="outline"
              size="icon-sm"
              className="relative"
              disabled={call.phase === 'joining'}
              onClick={() => void call.join()}
              aria-label="Sesli aramaya katıl"
              title="Sesli arama"
            >
              {call.phase === 'joining' ? <Loader2 className="animate-spin" /> : <Phone />}
              {inCallIds.length > 0 && call.phase === 'idle' && (
                <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-emerald-500 ring-2 ring-card" />
              )}
            </Button>
          )}
          <InviteButton code={room.code} compact />
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon-sm" className="lg:hidden" aria-label="Odadakiler">
                <Users />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-80 bg-sidebar p-0">
              <SheetHeader className="border-b">
                <SheetTitle>Oda bilgileri</SheetTitle>
                <SheetDescription>Davet bağlantısı ve çevrimiçi arkadaşların.</SheetDescription>
              </SheetHeader>
              {sidebar}
            </SheetContent>
          </Sheet>
        </header>

        <CallPanel
          call={call}
          inCallIds={inCallIds}
          online={online}
          selfId={profile.clientId}
          avatarFor={avatarFor}
        />

        <div
          ref={scrollRef}
          onScroll={(e) => {
            const el = e.currentTarget
            stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120
          }}
          className="flex-1 overflow-y-auto bg-dots"
          aria-live="polite"
          aria-label="Mesajlar"
        >
          <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-end px-3 py-6 sm:px-6">
            {!loaded ? (
              <MessagesSkeleton />
            ) : visibleMessages.length === 0 ? (
              <EmptyRoom room={room} />
            ) : (
              <MessageList
                messages={visibleMessages}
                selfId={profile.clientId}
                roomCode={room.code}
                avatarFor={avatarFor}
                adminClientId={adminClientId}
                isAdmin={isAdmin}
                hidden={hidden}
                highlightId={highlightId}
                onReply={setReplyTo}
                onJump={jumpTo}
                onDeleteForMe={handleDeleteForMe}
                onDeleteForEveryone={handleDeleteForEveryone}
                onBan={setBanTarget}
              />
            )}
            {typing.length > 0 && <TypingIndicator names={typing} />}
          </div>
        </div>

        <Composer
          code={room.code}
          replyTo={replyTo}
          onCancelReply={() => setReplyTo(null)}
          onSend={handleSend}
        />
      </div>

      <ChangeCodeDialog
        open={changeCodeOpen}
        onClose={() => setChangeCodeOpen(false)}
        onConfirm={handleChangeCode}
      />
      <BanDialog
        target={banTarget}
        onClose={() => setBanTarget(null)}
        onConfirm={async () => {
          if (banTarget) await handleBan(banTarget)
        }}
      />
    </div>
  )
}

function BannedScreen({ room, auto }: { room: ChatRoom; auto: boolean }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-dots px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border bg-card p-6 text-center shadow-xl shadow-primary/5 sm:p-8">
        <span className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
          <Ban className="size-8" />
        </span>
        <h1 className="mt-4 font-display text-2xl font-extrabold tracking-tight">
          {auto ? 'Cihazın banlandı' : 'Bu odadan banlandın'}
        </h1>
        <p className="mt-2 text-muted-foreground">
          {auto
            ? 'Tekrarlanan spam / troll davranışı nedeniyle bu cihaz otomatik olarak banlandı. Mesaj gönderemez ve konuşmaları göremezsin.'
            : `${room.emoji} ${room.name} odasının yöneticisi seni banladı. Mesaj gönderemez ve konuşmaları göremezsin.`}
        </p>
        <Button asChild className="mt-6 w-full" size="lg">
          <Link to="/">Ana sayfaya dön</Link>
        </Button>
      </div>
    </div>
  )
}

function BanDialog({
  target,
  onClose,
  onConfirm,
}: {
  target: BanTarget | null
  onClose: () => void
  onConfirm: () => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (target) setBusy(false)
  }, [target])

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{target?.name} kullanıcısını banla</DialogTitle>
          <DialogDescription>
            Banlanan kişi bu odaya mesaj gönderemez ve konuşmaları göremez. Daha önce yazdığı
            tüm mesajlar ve fotoğraflar otomatik olarak herkesten silinir. Cihazı da
            banlanır, tarayıcı verisini silip ya da takma adını değiştirip tekrar giremez.
            Banı sonradan kaldırabilirsin ama silinen mesajlar geri gelmez.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Vazgeç
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await onConfirm()
              } finally {
                setBusy(false)
              }
            }}
          >
            {busy ? <Loader2 className="animate-spin" /> : <Ban />} Banla
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ChangeCodeDialog({
  open,
  onClose,
  onConfirm,
}: {
  open: boolean
  onClose: () => void
  onConfirm: () => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (open) setBusy(false)
  }, [open])

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Oda kodunu değiştir</DialogTitle>
          <DialogDescription>
            Odaya yeni bir kod verilir. Eski kod ve eski davet bağlantıları artık yeni
            kimseyi içeri almaz. Odadaki herkes kesintisiz yeni koda geçer, mesajlar kaybolmaz.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Vazgeç
          </Button>
          <Button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await onConfirm()
              } finally {
                setBusy(false)
              }
            }}
          >
            {busy ? <Loader2 className="animate-spin" /> : <KeyRound />} Kodu değiştir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function RoomSidebar({
  room,
  online,
  bans,
  profile,
  avatarFor,
  isAdmin,
  inCall,
  onEditProfile,
  onBan,
  onUnban,
  onChangeCode,
}: {
  room: ChatRoom
  online: Member[]
  bans: BannedMember[]
  profile: Profile
  avatarFor: (clientId: string) => string | null
  isAdmin: boolean
  /** clientIds currently in the voice call. */
  inCall: string[]
  onEditProfile: () => void
  onBan: (target: BanTarget) => void
  onUnban: (target: BannedMember) => void
  onChangeCode: () => void
}) {
  return (
    <div className="flex flex-1 flex-col gap-6 overflow-y-auto p-5">
      <section className="rounded-2xl border bg-card p-4">
        <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Davet kodu</h2>
        <p className="mt-1 font-display text-3xl font-extrabold tracking-[0.15em] text-primary">
          {room.code}
        </p>
        <p className="mt-1 mb-3 text-xs text-muted-foreground">
          Bağlantıyı arkadaşlarına gönder, tek tıkla katılsınlar.
        </p>
        <InviteButton code={room.code} />
        {isAdmin && (
          <Button type="button" variant="ghost" size="sm" className="mt-1 w-full" onClick={onChangeCode}>
            <KeyRound /> Kodu değiştir
          </Button>
        )}
      </section>

      {isAdmin && (
        <p className="flex items-start gap-2 rounded-2xl bg-primary/10 p-3 text-xs text-primary">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" />
          <span>
            Bu odanın yöneticisisin. Herkesin mesajını silebilir, kullanıcıları banlayabilirsin; banlanan kişinin mesajları otomatik silinir.
          </span>
        </p>
      )}

      <section>
        <h2 className="mb-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Çevrimiçi — {online.length}
        </h2>
        <ul className="grid gap-1">
          {online.map((m) => {
            const isMe = m.clientId === profile.clientId
            return (
              <li key={m.clientId} className="flex items-center gap-3 rounded-lg px-2 py-1.5">
                <span className="relative">
                  <Avatar
                    name={m.name}
                    color={m.color}
                    src={avatarFor(m.clientId)}
                    className="size-8 text-xs ring-0"
                  />
                  <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full bg-emerald-500 ring-2 ring-sidebar" />
                </span>
                <span className="truncate text-sm font-medium">{m.name}</span>
                {inCall.includes(m.clientId) && (
                  <Phone className="size-3.5 shrink-0 text-emerald-600" aria-label="Aramada" />
                )}
                {m.isAdmin && (
                  <Crown className="size-3.5 shrink-0 text-primary" aria-label="Oda yöneticisi" />
                )}
                {isMe && <span className="ml-auto text-xs text-muted-foreground">sen</span>}
                {isAdmin && !isMe && !m.isAdmin && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="ml-auto text-muted-foreground hover:text-destructive"
                    aria-label={`${m.name} kullanıcısını banla`}
                    onClick={() => onBan({ clientId: m.clientId, name: m.name })}
                  >
                    <Ban />
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      {isAdmin && bans.length > 0 && (
        <section>
          <h2 className="mb-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Banlananlar — {bans.length}
          </h2>
          <ul className="grid gap-1">
            {bans.map((b) => (
              <li key={b.clientId} className="flex items-center gap-2 rounded-lg px-2 py-1.5">
                <Ban className="size-4 shrink-0 text-destructive" />
                <span className="min-w-0 flex-1 truncate text-sm">{b.name}</span>
                <Button type="button" variant="outline" size="xs" onClick={() => onUnban(b)}>
                  <Undo2 /> Banı kaldır
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-auto flex items-center gap-3 rounded-2xl border bg-card p-3">
        <Avatar name={profile.name} color={profile.color} src={profile.avatar} className="ring-0" />
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{profile.name}</span>
        <Button variant="ghost" size="icon-sm" onClick={onEditProfile} aria-label="Profilini düzenle">
          <Pencil />
        </Button>
      </div>
    </div>
  )
}

function InviteButton({ code, compact = false }: { code: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    // Sayfa hash yönlendirmesi kullanır (GitHub Pages'te yenilemede 404 olmasın diye).
    const url = `${window.location.origin}${window.location.pathname}#/oda/${code}`
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      toast.success('Davet bağlantısı kopyalandı.')
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error(`Kopyalanamadı. Bağlantı: ${url}`)
    }
  }
  if (compact) {
    return (
      <Button variant="outline" size="sm" onClick={copy} className="hidden sm:inline-flex lg:hidden">
        {copied ? <Check /> : <Copy />} Davet et
      </Button>
    )
  }
  return (
    <Button onClick={copy} className="w-full">
      {copied ? <Check /> : <Copy />} {copied ? 'Kopyalandı' : 'Bağlantıyı kopyala'}
    </Button>
  )
}

function dayLabel(date: Date) {
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  if (date.toDateString() === today.toDateString()) return 'Bugün'
  if (date.toDateString() === yesterday.toDateString()) return 'Dün'
  return date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })
}

function formatTime(date: Date) {
  return date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
}

const URL_PATTERN = /(https?:\/\/[^\s]+)/g

function MessageBody({ text }: { text: string }) {
  const parts = text.split(URL_PATTERN)
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <a key={i} href={part} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2">
            {part}
          </a>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  )
}

function isEmojiOnly(text: string) {
  return /^(\p{Extended_Pictographic}|\p{Emoji_Component}|‍|️|\s){1,12}$/u.test(text) && !/\d/.test(text)
}

function TypingIndicator({ names }: { names: string[] }) {
  const label =
    names.length === 1
      ? `${names[0]} yazıyor`
      : names.length === 2
        ? `${names[0]} ve ${names[1]} yazıyor`
        : `${names.length} kişi yazıyor`
  return (
    <div className="mt-3 flex items-center gap-2 px-1 text-sm text-muted-foreground" role="status">
      <span className="inline-flex gap-1 rounded-full border bg-card px-3 py-2">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="typing-dot size-1.5 rounded-full bg-muted-foreground"
            style={{ animationDelay: `${i * 0.15}s` }}
          />
        ))}
      </span>
      {label}…
    </div>
  )
}

function EmptyRoom({ room }: { room: ChatRoom }) {
  return (
    <div className="my-auto flex flex-col items-center py-16 text-center">
      <span className="flex size-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <MessageCircleHeart className="size-8" />
      </span>
      <h2 className="mt-4 font-display text-2xl font-bold">{room.name} seni bekliyor</h2>
      <p className="mt-2 max-w-sm text-muted-foreground">
        Henüz mesaj yok. Davet bağlantısını gruba at ve ilk mesajı sen yaz!
      </p>
      <div className="mt-5 w-60">
        <InviteButton code={room.code} />
      </div>
    </div>
  )
}

function MessagesSkeleton() {
  return (
    <div className="grid gap-5" aria-label="Mesajlar yükleniyor">
      {[60, 40, 72, 50].map((w, i) => (
        <div key={i} className={cn('flex items-end gap-2', i === 2 && 'flex-row-reverse')}>
          <Skeleton className="size-9 rounded-full" />
          <div className="grid gap-1.5" style={{ width: `${w}%` }}>
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-10 w-full rounded-2xl" />
          </div>
        </div>
      ))}
    </div>
  )
}

function resolveReply(
  m: ChatMessage,
  byId: Map<number, ChatMessage>,
  hidden: Set<number>,
): ReplyPreview | null {
  if (m.replyToId === null) return null
  if (hidden.has(m.replyToId)) {
    return { id: m.replyToId, author: m.replyTo?.author ?? '', body: '', deleted: true, image: false }
  }
  const target = byId.get(m.replyToId)
  if (target) {
    return {
      id: target.id,
      author: target.author,
      body: target.deleted ? '' : target.body.replace(/\s+/g, ' ').slice(0, 140),
      deleted: target.deleted,
      image: !target.deleted && target.hasImage,
    }
  }
  return m.replyTo ?? { id: m.replyToId, author: '', body: '', deleted: true, image: false }
}

function ReplyQuote({
  preview,
  mine,
  onClick,
}: {
  preview: ReplyPreview
  mine: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'mb-1.5 block w-full rounded-lg border-l-4 px-2.5 py-1 text-left text-xs',
        mine ? 'border-primary-foreground/70 bg-primary-foreground/15' : 'border-primary/60 bg-muted',
      )}
    >
      <span className="block truncate font-semibold">
        {preview.deleted ? 'Silinmiş mesaj' : preview.author}
      </span>
      {!preview.deleted && (
        <span className="line-clamp-2 break-words opacity-80">
          {preview.body || (preview.image ? '📷 Fotoğraf' : '')}
        </span>
      )}
    </button>
  )
}

function MessageActions({
  canDeleteForEveryone,
  canBan,
  onReply,
  onDeleteForMe,
  onDeleteForEveryone,
  onBan,
}: {
  canDeleteForEveryone: boolean
  canBan: boolean
  onReply: () => void
  onDeleteForMe: () => void
  onDeleteForEveryone: () => void
  onBan: () => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="Mesaj seçenekleri"
          className="shrink-0 text-muted-foreground opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100"
        >
          <EllipsisVertical />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onSelect={onReply}>
          <CornerUpLeft /> Yanıtla
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onDeleteForMe}>
          <EyeOff /> Benden sil
        </DropdownMenuItem>
        {canDeleteForEveryone && (
          <DropdownMenuItem variant="destructive" onSelect={onDeleteForEveryone}>
            <Trash2 /> Herkesten sil
          </DropdownMenuItem>
        )}
        {canBan && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onBan}>
              <Ban /> Kullanıcıyı banla
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function MessageList({
  messages,
  selfId,
  roomCode,
  avatarFor,
  adminClientId,
  isAdmin,
  hidden,
  highlightId,
  onReply,
  onJump,
  onDeleteForMe,
  onDeleteForEveryone,
  onBan,
}: {
  messages: ChatMessage[]
  selfId: string
  roomCode: string
  avatarFor: (clientId: string) => string | null
  adminClientId: string
  isAdmin: boolean
  hidden: Set<number>
  highlightId: number | null
  onReply: (message: ChatMessage) => void
  onJump: (messageId: number) => void
  onDeleteForMe: (message: ChatMessage) => void
  onDeleteForEveryone: (message: ChatMessage) => void
  onBan: (target: BanTarget) => void
}) {
  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages])

  return (
    <ol className="grid gap-0.5">
      {messages.map((m, i) => {
        const prev = messages[i - 1]
        const date = new Date(m.createdAt)
        const prevDate = prev ? new Date(prev.createdAt) : null
        const newDay = !prevDate || prevDate.toDateString() !== date.toDateString()
        const grouped =
          prev !== undefined &&
          prevDate !== null &&
          !newDay &&
          prev.clientId === m.clientId &&
          date.getTime() - prevDate.getTime() < 5 * 60_000
        const mine = m.clientId === selfId
        const emojiOnly = !m.deleted && isEmojiOnly(m.body)
        const reply = resolveReply(m, byId, hidden)
        const authorIsAdmin = adminClientId !== '' && m.clientId === adminClientId
        return (
          <Fragment key={m.id}>
            {newDay && (
              <li className="my-4 flex justify-center">
                <span className="rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
                  {dayLabel(date)}
                </span>
              </li>
            )}
            <li
              id={`msg-${m.id}`}
              className={cn(
                'group animate-pop-in flex items-end gap-2 rounded-xl transition-colors duration-500',
                mine && 'flex-row-reverse',
                !grouped && 'mt-3',
                highlightId === m.id && 'bg-primary/15',
              )}
            >
              {grouped ? (
                <span className="w-9 shrink-0" />
              ) : (
                <Avatar name={m.author} color={m.color} src={avatarFor(m.clientId)} />
              )}
              <div className={cn('flex max-w-[82%] min-w-0 flex-col', mine ? 'items-end' : 'items-start')}>
                {!grouped && (
                  <span className="mb-1 flex items-center gap-2 px-1 text-xs">
                    <span className="font-semibold" style={{ color: mine ? undefined : m.color }}>
                      {mine ? 'Sen' : m.author}
                    </span>
                    {authorIsAdmin && (
                      <Crown className="size-3 text-primary" aria-label="Oda yöneticisi" />
                    )}
                    <time dateTime={m.createdAt} className="text-muted-foreground">
                      {formatTime(date)}
                    </time>
                  </span>
                )}
                <div className={cn('flex min-w-0 items-center gap-1', mine && 'flex-row-reverse')}>
                  {m.deleted ? (
                    <p className="flex items-center gap-1.5 rounded-2xl border border-dashed px-3.5 py-2 text-sm text-muted-foreground italic">
                      <Ban className="size-3.5" /> Bu mesaj silindi
                    </p>
                  ) : (
                    <>
                      <div
                        title={formatTime(date)}
                        className={cn(
                          'min-w-0 break-words whitespace-pre-wrap',
                          emojiOnly && !reply && !m.hasImage
                            ? 'px-1 text-4xl leading-tight'
                            : cn(
                                'rounded-2xl text-[0.95rem] leading-relaxed shadow-sm',
                                m.hasImage && m.body === '' ? 'p-1.5' : 'px-3.5 py-2',
                                mine
                                  ? 'bg-primary text-primary-foreground'
                                  : 'border bg-card text-card-foreground',
                                !grouped && (mine ? 'rounded-tr-md' : 'rounded-tl-md'),
                              ),
                        )}
                      >
                        {reply && (
                          <ReplyQuote preview={reply} mine={mine} onClick={() => onJump(reply.id)} />
                        )}
                        {m.hasImage && (
                          <ChatImage
                            roomCode={roomCode}
                            messageId={m.id}
                            alt={`${mine ? 'Senin' : m.author} gönderdiği fotoğraf`}
                            withCaption={m.body !== ''}
                          />
                        )}
                        {m.body !== '' && <MessageBody text={m.body} />}
                      </div>
                      <MessageActions
                        canDeleteForEveryone={mine || isAdmin}
                        canBan={isAdmin && !mine && !authorIsAdmin}
                        onReply={() => onReply(m)}
                        onDeleteForMe={() => onDeleteForMe(m)}
                        onDeleteForEveryone={() => onDeleteForEveryone(m)}
                        onBan={() => onBan({ clientId: m.clientId, name: m.author })}
                      />
                    </>
                  )}
                </div>
              </div>
            </li>
          </Fragment>
        )
      })}
    </ol>
  )
}

function Composer({
  code,
  replyTo,
  onCancelReply,
  onSend,
}: {
  code: string
  replyTo: ChatMessage | null
  onCancelReply: () => void
  onSend: (body: string, image: string | null) => Promise<void>
}) {
  const [value, setValue] = useState('')
  const [image, setImage] = useState<string | null>(null)
  const [preparing, setPreparing] = useState(false)
  const [sending, setSending] = useState(false)
  const [cooling, setCooling] = useState(false)
  const lastSendAt = useRef(0)
  const fileRef = useRef<HTMLInputElement>(null)
  const lastTypingPing = useRef(0)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }, [value])

  const replyId = replyTo?.id
  useEffect(() => {
    if (replyId !== undefined) inputRef.current?.focus()
  }, [replyId])

  function pingTyping() {
    const now = Date.now()
    if (now - lastTypingPing.current < 3000) return
    lastTypingPing.current = now
    void setTyping({ data: { code } }).catch(() => {})
  }

  async function pickImage(file: File | undefined) {
    if (!file) return
    setPreparing(true)
    try {
      setImage(await prepareImage(file, { maxSide: 1280, maxLength: MAX_IMAGE_DATA_LENGTH }))
    } catch (error) {
      toast.error(friendlyError(error, 'Fotoğraf hazırlanamadı.'))
    } finally {
      setPreparing(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function submit() {
    const body = value.trim()
    if ((!body && !image) || sending || preparing) return
    if (Date.now() - lastSendAt.current < SEND_COOLDOWN_MS) {
      toast.info('Mesajlar arasında en az 2 saniye beklemelisin.', { id: 'send-cooldown' })
      return
    }
    lastSendAt.current = Date.now()
    setCooling(true)
    setTimeout(() => setCooling(false), SEND_COOLDOWN_MS)
    setSending(true)
    try {
      await onSend(body, image)
      setValue('')
      setImage(null)
      lastTypingPing.current = 0
    } catch (error) {
      toast.error(
        error instanceof Error && error.message.startsWith('Bu odadan banlandın')
          ? 'Bu odadan banlandığın için mesaj gönderemezsin.'
          : friendlyError(error, 'Mesaj gönderilemedi. Tekrar dene.'),
      )
    } finally {
      setSending(false)
      inputRef.current?.focus()
    }
  }

  function insertEmoji(emoji: string) {
    const el = inputRef.current
    const start = el?.selectionStart ?? value.length
    const end = el?.selectionEnd ?? value.length
    const next = value.slice(0, start) + emoji + value.slice(end)
    setValue(next)
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + emoji.length, start + emoji.length)
    })
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
      className="border-t bg-card px-3 py-3 sm:px-5"
    >
      {replyTo && (
        <div
          className="mx-auto mb-2 flex max-w-3xl items-center gap-2 rounded-xl border-l-4 bg-muted px-3 py-2 text-sm"
          style={{ borderLeftColor: replyTo.color }}
        >
          <CornerUpLeft className="size-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold">{replyTo.author} kişisini yanıtlıyorsun</p>
            <p className="truncate text-muted-foreground">
              {replyTo.body.replace(/\s+/g, ' ') || (replyTo.hasImage ? '📷 Fotoğraf' : '')}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={onCancelReply}
            aria-label="Yanıtı iptal et"
          >
            <X />
          </Button>
        </div>
      )}
      {(image || preparing) && (
        <div className="mx-auto mb-2 flex max-w-3xl items-center gap-3 rounded-xl border bg-muted px-3 py-2">
          {image ? (
            <img src={image} alt="Göndermek üzere seçtiğin fotoğraf" className="size-14 rounded-lg object-cover" />
          ) : (
            <span className="flex size-14 items-center justify-center rounded-lg bg-background">
              <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Fotoğraf hazırlanıyor" />
            </span>
          )}
          <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
            {image ? 'Fotoğraf hazır. İstersen bir mesaj ekleyip gönder.' : 'Fotoğraf hazırlanıyor…'}
          </p>
          {image && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setImage(null)}
              aria-label="Fotoğrafı kaldır"
            >
              <X />
            </Button>
          )}
        </div>
      )}
      <div className="mx-auto flex max-w-3xl items-end gap-2">
        <input
          ref={fileRef}
          type="file"
          accept={IMAGE_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-label="Fotoğraf seç"
          onChange={(e) => void pickImage(e.target.files?.[0])}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          aria-label="Fotoğraf ekle"
          disabled={sending || preparing}
          onClick={() => fileRef.current?.click()}
        >
          <ImagePlus />
        </Button>
        <Popover>
          <PopoverTrigger asChild>
            <Button type="button" variant="ghost" size="icon-lg" aria-label="Emoji ekle">
              <Smile />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-64 p-2">
            <div className="grid grid-cols-8 gap-1">
              {QUICK_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => insertEmoji(em)}
                  aria-label={`${em} ekle`}
                  className="flex size-7 items-center justify-center rounded-md text-lg hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  {em}
                </button>
              ))}
            </div>
          </PopoverContent>
        </Popover>
        <label htmlFor="composer" className="sr-only">
          Mesaj yaz
        </label>
        <Textarea
          id="composer"
          ref={inputRef}
          rows={1}
          value={value}
          maxLength={2000}
          placeholder={image ? 'Fotoğrafa bir açıklama ekle…' : replyTo ? 'Yanıtını yaz…' : 'Bir mesaj yaz…'}
          onPaste={(e) => {
            const file = Array.from(e.clipboardData.files).find((f: File) => f.type.startsWith('image/'))
            if (file) {
              e.preventDefault()
              void pickImage(file)
            }
          }}
          onChange={(e) => {
            setValue(e.target.value)
            if (e.target.value.trim()) pingTyping()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && replyTo) {
              onCancelReply()
              return
            }
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              void submit()
            }
          }}
          className="max-h-40 min-h-10 resize-none rounded-2xl bg-background py-2.5"
        />
        <Button
          type="submit"
          size="icon-lg"
          className="rounded-full"
          disabled={(!value.trim() && !image) || sending || preparing || cooling}
          aria-label="Gönder"
          title={cooling ? 'Mesajlar arasında 2 saniye beklemelisin' : undefined}
        >
          {sending ? (
            <Loader2 className="animate-spin" />
          ) : cooling ? (
            <Timer />
          ) : (
            <SendHorizonal />
          )}
        </Button>
      </div>
      <p className="mx-auto mt-1.5 hidden max-w-3xl pl-12 text-xs text-muted-foreground sm:block">
        Göndermek için Enter, yeni satır için Shift + Enter
      </p>
    </form>
  )
}
