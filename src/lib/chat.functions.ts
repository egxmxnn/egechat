/**
 * Muhabbet — sohbet işlemleri (Supabase).
 *
 * Odalar, mesajlar, çevrimiçi durumu, banlar ve sesli arama sinyalleri Supabase'te durur
 * (bkz. supabase/schema.sql); bu yüzden farklı cihazlardaki arkadaşlar aynı odayı görür.
 * Kullanıcı kimliği istemciden değil oturumdan gelir (auth.uid()): başkası adına işlem yapılamaz.
 *
 * Fonksiyon adları ve veri şekilleri arayüzle uyumludur. Çağıranların gönderdiği kimlik alanları
 * (clientId, secret, device ...) artık gerekmez; zod bunları sessizce atar.
 */
import { z } from 'zod'

import { createServerFn } from './server-fn'
import { rpc } from './rpc'
import { MAX_AVATAR_DATA_LENGTH, MAX_IMAGE_DATA_LENGTH, checkText, parseImageDataUrl } from './spam'

const code = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]{4,12}$/, 'Geçerli bir oda kodu gir.')

const uuid = z.string().trim().min(8).max(64)
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/)

/* ------------------------------------------------------------------ */
/* Tipler                                                               */
/* ------------------------------------------------------------------ */

export type ChatRoom = { code: string; name: string; emoji: string; createdAt: string }

export type ReplyPreview = {
  id: number
  author: string
  body: string
  deleted: boolean
  /** Yanıtlanan mesajda fotoğraf var. */
  image: boolean
}

export type ChatMessage = {
  id: number
  clientId: string
  author: string
  color: string
  /** Herkesten silindiyse boş. */
  body: string
  hasImage: boolean
  createdAt: string
  deleted: boolean
  replyToId: number | null
  replyTo: ReplyPreview | null
}

export type Member = { clientId: string; name: string; color: string; isAdmin: boolean }
export type BannedMember = { clientId: string; name: string; bannedAt: string }

export type PollResult = {
  messages: ChatMessage[]
  /** `from` imlecinden itibaren herkesten silinen mesaj kimlikleri. */
  deletedIds: number[]
  online: Member[]
  /** clientId -> profil fotoğrafı sürümü. */
  avatars: Record<string, string>
  typing: string[]
  isAdmin: boolean
  adminClientId: string
  banned: boolean
  autoBanned: boolean
  /** Yönetici oda kodunu değiştirdi: istemci bu koda geçmeli. */
  movedTo: string | null
  /** Şu an sesli aramada olan clientId'ler. */
  callMembers: string[]
  /** Sadece oda yöneticisi için dolu. */
  bans: BannedMember[]
}

/* ------------------------------------------------------------------ */
/* Odalar ve mesajlar                                                   */
/* ------------------------------------------------------------------ */

export const createRoom = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      name: z.string().trim().min(1).max(24),
      color,
      roomName: z.string().trim().min(1).max(40),
      emoji: z.string().trim().min(1).max(8),
    }),
  )
  .handler(({ data }) =>
    rpc<ChatRoom>('create_room', {
      p_name: data.roomName,
      p_emoji: data.emoji,
      p_user_name: data.name,
      p_color: data.color,
    }),
  )

export const getRoom = createServerFn({ method: 'GET' })
  .validator(z.object({ code: z.string().trim().toLowerCase().max(40) }))
  .handler(async ({ data }) => {
    const parsed = code.safeParse(data.code)
    if (!parsed.success) return null
    return rpc<ChatRoom | null>('get_room', { p_code: parsed.data })
  })

export const pollRoom = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      code,
      after: z.number().int().min(0),
      /** İstemcinin gösterdiği en küçük mesaj kimliği; silinenleri eşitlemek için. */
      from: z.number().int().min(0),
      name: z.string().trim().min(1).max(24),
      color,
    }),
  )
  .handler(({ data }) =>
    rpc<PollResult>('poll_room', {
      p_code: data.code,
      p_after: data.after,
      p_from: data.from,
      p_name: data.name,
      p_color: data.color,
    }),
  )

export const sendMessage = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      code,
      /** Fotoğraf eklenmişse boş olabilir. */
      body: z.string().trim().max(2000),
      /** Tarayıcıda küçültülmüş base64 data URL. */
      image: z.string().max(MAX_IMAGE_DATA_LENGTH).nullable().optional(),
      replyToId: z.number().int().positive().nullable().optional(),
    }),
  )
  .handler(async ({ data }) => {
    if (data.image && !parseImageDataUrl(data.image, MAX_IMAGE_DATA_LENGTH)) {
      throw new Error('Bu fotoğraf kabul edilmedi. JPG, PNG veya WebP dene.')
    }
    if (!data.body && !data.image) throw new Error('Boş mesaj gönderilemez.')
    const textProblem = checkText(data.body)
    if (textProblem) throw new Error(textProblem)
    return rpc<ChatMessage>('send_message', {
      p_code: data.code,
      p_body: data.body,
      p_image: data.image ?? null,
      p_reply_to: data.replyToId ?? null,
    })
  })

/** "Herkesten sil": yazar kendi mesajını, oda yöneticisi herkesinkini silebilir. */
export const deleteMessage = createServerFn({ method: 'POST' })
  .validator(z.object({ code, messageId: z.number().int().positive() }))
  .handler(({ data }) =>
    rpc<{ ok: boolean; messageId: number }>('delete_message', {
      p_code: data.code,
      p_message_id: data.messageId,
    }),
  )

export const banMember = createServerFn({ method: 'POST' })
  .validator(z.object({ code, targetClientId: uuid }))
  .handler(({ data }) =>
    rpc<{ ok: boolean; name: string; deleted: number }>('ban_member', {
      p_code: data.code,
      p_target: data.targetClientId,
    }),
  )

export const unbanMember = createServerFn({ method: 'POST' })
  .validator(z.object({ code, targetClientId: uuid }))
  .handler(({ data }) =>
    rpc<{ ok: boolean }>('unban_member', { p_code: data.code, p_target: data.targetClientId }),
  )

/** Profil fotoğrafı hesaba bağlıdır; `avatar` null ise fotoğraf kaldırılır. */
export const setAvatar = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      avatar: z.string().max(MAX_AVATAR_DATA_LENGTH).nullable(),
      /** İstemcinin bu fotoğraf için seçtiği rastgele kimlik; önbelleği yenilemeye yarar. */
      rev: z.string().trim().max(40),
    }),
  )
  .handler(({ data }) => {
    if (data.avatar !== null && data.rev !== '' && !parseImageDataUrl(data.avatar, MAX_AVATAR_DATA_LENGTH)) {
      throw new Error('Bu fotoğraf kabul edilmedi. JPG, PNG veya WebP dene.')
    }
    return rpc<{ ok: boolean }>('set_avatar', {
      p_rev: data.rev,
      p_data: data.rev === '' ? null : data.avatar,
    })
  })

/** Odadaki kişilerin profil fotoğrafları: clientId -> { rev, data }. */
export const getAvatars = createServerFn({ method: 'POST' })
  .validator(z.object({ code, ids: z.array(uuid).max(100) }))
  .handler(({ data }) =>
    data.ids.length === 0
      ? Promise.resolve({} as Record<string, { rev: string; data: string }>)
      : rpc<Record<string, { rev: string; data: string }>>('get_avatars', {
          p_code: data.code,
          p_ids: data.ids,
        }),
  )

/** Mesajdaki fotoğrafın data URL'si (yoksa ya da silindiyse null). */
export const getImage = createServerFn({ method: 'POST' })
  .validator(z.object({ code, messageId: z.number().int().positive() }))
  .handler(({ data }) =>
    rpc<string | null>('get_image', { p_code: data.code, p_message_id: data.messageId }),
  )

export const setTyping = createServerFn({ method: 'POST' })
  .validator(z.object({ code }))
  .handler(({ data }) => rpc<{ ok: boolean }>('set_typing', { p_code: data.code }))

/**
 * Oda yöneticisi: odaya yepyeni bir kod verir. Eski kod yeni gelenler için çalışmaz (davet
 * bağlantıları ölür), içeridekiler ise kendiliğinden yeni koda geçer (`movedTo`).
 */
export const changeRoomCode = createServerFn({ method: 'POST' })
  .validator(z.object({ code }))
  .handler(({ data }) => rpc<{ code: string }>('change_room_code', { p_code: data.code }))

/* ------------------------------------------------------------------ */
/* Sesli arama + ekran paylaşımı                                        */
/* Medya doğrudan tarayıcılar arasında akar (WebRTC); buradaki fonksiyonlar yalnızca     */
/* sinyalleşmeyi (kim aramada, offer/answer/ICE) taşır.                                  */
/* ------------------------------------------------------------------ */

export type CallPeer = {
  clientId: string
  name: string
  color: string
  sharing: boolean
  /** Epoch ms; bağlantıyı her zaman daha yeni katılan başlatır. */
  joinedAt: number
}

export type CallSignal = {
  id: number
  from: string
  kind: 'offer' | 'answer' | 'candidate'
  payload: string
}

export type CallState = {
  /** Bu istemci aramada değilse (ayrıldı ya da zaman aşımı) false. */
  inCall: boolean
  members: CallPeer[]
  signals: CallSignal[]
}

export const joinCall = createServerFn({ method: 'POST' })
  .validator(z.object({ code }))
  .handler(({ data }) => rpc<{ ok: boolean }>('join_call', { p_code: data.code }))

export const leaveCall = createServerFn({ method: 'POST' })
  .validator(z.object({ code }))
  .handler(({ data }) => rpc<{ ok: boolean }>('leave_call', { p_code: data.code }))

/** Kalp atışı + "aramada kim var" + bana gelen, henüz görmediğim sinyaller. */
export const pollCall = createServerFn({ method: 'POST' })
  .validator(z.object({ code, after: z.number().int().min(0) }))
  .handler(({ data }) => rpc<CallState>('poll_call', { p_code: data.code, p_after: data.after }))

export const sendSignal = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      code,
      to: uuid,
      kind: z.enum(['offer', 'answer', 'candidate']),
      payload: z.string().min(2).max(30_000),
    }),
  )
  .handler(({ data }) =>
    rpc<{ ok: boolean }>('send_signal', {
      p_code: data.code,
      p_to: data.to,
      p_kind: data.kind,
      p_payload: data.payload,
    }),
  )

export const setSharing = createServerFn({ method: 'POST' })
  .validator(z.object({ code, sharing: z.boolean() }))
  .handler(({ data }) => rpc<{ ok: boolean }>('set_sharing', { p_code: data.code, p_sharing: data.sharing }))
