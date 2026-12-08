import { useCallback, useEffect, useState } from 'react'

import { getSupabase, isBackendConfigured } from '@/lib/supabase'

export const AVATAR_COLORS = [
  '#e8572a',
  '#d93a6b',
  '#8b5cf6',
  '#2f6fdb',
  '#0f9f8f',
  '#4d9a2a',
  '#c98a0b',
  '#5b4636',
]

export const ROOM_EMOJIS = ['💬', '🎉', '🍕', '🎮', '☕', '⚽', '🎧', '🌙', '🔥', '📚']

export type Profile = {
  clientId: string
  secret: string
  name: string
  color: string
  /** Small JPEG data URL kept on this device; uploaded to each room you join. */
  avatar: string | null
  /** Changes whenever the photo changes, so rooms know when to refresh it ('' = no photo). */
  avatarRev: string
}
export type ProfileInput = { name: string; color: string; avatar?: string | null }
export type RecentRoom = { code: string; name: string; emoji: string; visitedAt: number }

const PROFILE_KEY = 'muhabbet.profile'
const RECENT_KEY = 'muhabbet.recentRooms'

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function newRev() {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('')
}

function newClientId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  // Güvenli olmayan (http) bağlamlarda randomUUID yoktur.
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Private token that proves a clientId is really yours (never shown to other people). */
function newSecret() {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Oturum açmış hesabın kimliği. Sohbette herkes bu kimlikle görünür (başkası adına yazılamaz). */
async function accountId(): Promise<string | null> {
  if (!isBackendConfigured) return null
  try {
    const { data } = await getSupabase().auth.getSession()
    return data.session?.user.id ?? null
  } catch {
    return null
  }
}

/**
 * Takma ad / renk / fotoğraf bu cihazda (localStorage) durur; sohbet kimliği (`clientId`) ise
 * her zaman giriş yapılan hesabın kimliğidir. Yalnızca bağlandıktan sonra okunur.
 */
export function useProfile() {
  const [profile, setProfileState] = useState<Profile | null>(null)
  const [ready, setReady] = useState(false)
  const [uid, setUid] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    void (async () => {
      const id = await accountId()
      if (!alive) return
      setUid(id)
      const stored = readJson<Partial<Profile> | null>(PROFILE_KEY, null)
      if (stored?.name) {
        const value: Profile = {
          clientId: id ?? stored.clientId ?? newClientId(),
          secret: stored.secret ?? newSecret(),
          name: stored.name,
          color: stored.color ?? AVATAR_COLORS[0],
          avatar: stored.avatar ?? null,
          avatarRev: stored.avatar ? (stored.avatarRev ?? newRev()) : '',
        }
        try {
          window.localStorage.setItem(PROFILE_KEY, JSON.stringify(value))
        } catch {
          /* depolama dolu ya da kapalı: profil yalnızca bu oturumda geçerli */
        }
        setProfileState(value)
      }
      setReady(true)
    })()
    return () => {
      alive = false
    }
  }, [])

  const saveProfile = useCallback(
    (next: ProfileInput) => {
      const avatar = next.avatar === undefined ? (profile?.avatar ?? null) : next.avatar
      const avatarChanged = avatar !== (profile?.avatar ?? null)
      const value: Profile = {
        clientId: uid ?? profile?.clientId ?? newClientId(),
        secret: profile?.secret ?? newSecret(),
        name: next.name.trim().slice(0, 24),
        color: next.color,
        avatar,
        avatarRev: avatar ? (avatarChanged ? newRev() : (profile?.avatarRev ?? newRev())) : '',
      }
      try {
        window.localStorage.setItem(PROFILE_KEY, JSON.stringify(value))
      } catch {
        /* storage full or blocked: keep the profile for this session only */
      }
      setProfileState(value)
      return value
    },
    [uid, profile?.clientId, profile?.secret, profile?.avatar, profile?.avatarRev],
  )

  return { profile, ready, saveProfile }
}

export function useRecentRooms() {
  const [rooms, setRooms] = useState<RecentRoom[]>([])

  useEffect(() => {
    setRooms(readJson<RecentRoom[]>(RECENT_KEY, []))
  }, [])

  const remember = useCallback((room: Omit<RecentRoom, 'visitedAt'>) => {
    const list = readJson<RecentRoom[]>(RECENT_KEY, []).filter(
      (r) => r.code !== room.code,
    )
    const next = [{ ...room, visitedAt: Date.now() }, ...list].slice(0, 8)
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next))
    setRooms(next)
  }, [])

  const forget = useCallback((roomCode: string) => {
    const next = readJson<RecentRoom[]>(RECENT_KEY, []).filter(
      (r) => r.code !== roomCode,
    )
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next))
    setRooms(next)
  }, [])

  return { rooms, remember, forget }
}

export function initials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toLocaleUpperCase('tr-TR') ?? '')
      .join('') || '?'
  )
}

const HIDDEN_KEY = 'muhabbet.hiddenMessages'

/** "Benden sil": messages a person hid only for themselves, kept per room on this device. */
export function useHiddenMessages(roomCode: string) {
  const [hidden, setHidden] = useState<Set<number>>(() => new Set())

  useEffect(() => {
    const all = readJson<Record<string, number[]>>(HIDDEN_KEY, {})
    setHidden(new Set(all[roomCode] ?? []))
  }, [roomCode])

  const hide = useCallback(
    (messageId: number) => {
      const all = readJson<Record<string, number[]>>(HIDDEN_KEY, {})
      const list = Array.from(new Set([...(all[roomCode] ?? []), messageId])).slice(-1000)
      try {
        window.localStorage.setItem(HIDDEN_KEY, JSON.stringify({ ...all, [roomCode]: list }))
      } catch {
        /* storage full or blocked: still hide for this session */
      }
      setHidden(new Set(list))
    },
    [roomCode],
  )

  return { hidden, hide }
}
