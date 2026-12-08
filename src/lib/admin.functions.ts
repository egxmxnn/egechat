import { z } from 'zod'

import { currentUser } from './auth.functions'
import { createServerFn } from './server-fn'
import { getSupabase } from './supabase'
import { rpc } from './rpc'

/**
 * Yönetici kontrolü: oturum Supabase'e doğrulatılır ve `profiles.is_admin` veritabanından okunur.
 * (Tarayıcıdaki hiçbir değer yönetici olmak için yeterli değildir.)
 */
async function requireSuperAdmin() {
  const me = await currentUser(true)
  if (!me?.isSuperAdmin) throw new Error('Yetkisiz erişim.')
  return me
}

export type AdminUser = {
  id: string
  username: string
  isAdmin: boolean
  isBanned: boolean
  createdAt: Date
}

/** Kayıtlı hesaplar. Veritabanı RLS'i bunu yalnızca adminlere gösterir; diğerleri yalnızca kendi satırını görür. */
export const adminListUsers = createServerFn({ method: 'GET' }).handler(async (): Promise<AdminUser[]> => {
  await requireSuperAdmin()
  const { data, error } = await getSupabase()
    .from('profiles')
    .select('id, username, is_admin, is_banned, created_at')
    .order('created_at', { ascending: false })
    .limit(500)
  if (error) throw new Error('Kullanıcılar yüklenemedi.')
  return (data ?? []).map((u) => ({
    id: u.id as string,
    username: u.username as string,
    isAdmin: u.is_admin === true,
    isBanned: u.is_banned === true,
    createdAt: new Date(u.created_at as string),
  }))
})

export const adminBanUser = createServerFn({ method: 'POST' })
  .validator(z.object({ userId: z.string(), ban: z.boolean() }))
  .handler(async ({ data }) => {
    await requireSuperAdmin()
    const { error } = await getSupabase().rpc('admin_ban_user', {
      p_user_id: data.userId,
      p_ban: data.ban,
    })
    if (error) throw new Error('İşlem başarısız oldu: ' + error.message)
    return { ok: true }
  })

export type AdminRoom = {
  id: number
  code: string
  name: string
  emoji: string
  adminClientId: string
  createdAt: Date
}

export const adminListRooms = createServerFn({ method: 'GET' }).handler(async (): Promise<AdminRoom[]> => {
  await requireSuperAdmin()
  const rows = await rpc<(Omit<AdminRoom, 'createdAt'> & { createdAt: string })[]>('admin_list_rooms')
  return rows.map((r) => ({ ...r, createdAt: new Date(r.createdAt) }))
})

export const adminSetRoomActive = createServerFn({ method: 'POST' })
  .validator(z.object({ code: z.string(), active: z.boolean() }))
  .handler(async ({ data }) => {
    await requireSuperAdmin()
    return rpc<{ ok: boolean }>('admin_set_room_active', { p_code: data.code, p_active: data.active })
  })

export const adminDeleteRoom = createServerFn({ method: 'POST' })
  .validator(z.object({ code: z.string() }))
  .handler(async ({ data }) => {
    await requireSuperAdmin()
    return rpc<{ ok: boolean }>('admin_delete_room', { p_code: data.code })
  })
