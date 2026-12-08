/**
 * Gerçek hesap sistemi (Supabase Auth + `public.profiles` tablosu).
 *
 *  - Kayıt: kullanıcı adı + e-posta + şifre. Şifre Supabase tarafında bcrypt ile saklanır.
 *  - Oturum: Supabase oturumu tarayıcıda saklanır ve otomatik yenilenir.
 *  - Yönetici: `profiles.is_admin` alanı. Bu alan yalnızca veritabanından (SQL Editor) verilebilir;
 *    tarayıcıdan değiştirilemez (bkz. supabase/schema.sql).
 */
import type { AuthError } from '@supabase/supabase-js'
import { z } from 'zod'

import { createServerFn } from './server-fn'
import { getSupabase, isBackendConfigured } from './supabase'

export type CurrentUser = { id: string; username: string; isSuperAdmin: boolean; isBanned: boolean }

const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9_]{3,24}$/,
    'Kullanıcı adı 3-24 karakter olmalı; yalnızca harf (a-z), rakam ve alt çizgi (_) kullanılabilir.',
  )

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'E-posta çok uzun.')
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Geçerli bir e-posta adresi yaz.')

const newPasswordSchema = z
  .string()
  .min(8, 'Şifre en az 8 karakter olmalı.')
  .max(72, 'Şifre en fazla 72 karakter olabilir.')

function authMessage(error: AuthError): string {
  switch (error.code) {
    case 'invalid_credentials':
      return 'E-posta ya da şifre hatalı.'
    case 'email_not_confirmed':
      return 'E-posta adresini henüz doğrulamadın. Gelen kutundaki bağlantıya tıkla.'
    case 'user_already_exists':
    case 'email_exists':
      return 'Bu e-posta ile zaten bir hesap var. Giriş yapmayı dene.'
    case 'weak_password':
      return 'Şifre çok zayıf. Daha uzun ve tahmin edilmesi zor bir şifre seç.'
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.'
    case 'signup_disabled':
      return 'Yeni kayıtlar şu an kapalı.'
    default:
      break
  }
  if (/database error saving new user/i.test(error.message)) {
    return 'Hesap oluşturulamadı. Kullanıcı adı alınmış ya da geçersiz olabilir.'
  }
  return 'İşlem başarısız oldu. Lütfen tekrar dene.'
}

/**
 * Oturumdaki kullanıcıyı ve yönetici bilgisini veritabanından okur.
 * `verify = true` ise oturum belirteci Supabase sunucusuna doğrulatılır (yönetici işlemleri için);
 * aksi halde tarayıcıdaki oturum kullanılır (hızlı yol).
 */
export async function currentUser(verify = false): Promise<CurrentUser | null> {
  if (!isBackendConfigured) return null
  const sb = getSupabase()

  let userId: string | null = null
  if (verify) {
    const { data, error } = await sb.auth.getUser()
    if (error || !data.user) return null
    userId = data.user.id
  } else {
    const { data } = await sb.auth.getSession()
    userId = data.session?.user.id ?? null
  }
  if (!userId) return null

  const { data: profile, error } = await sb
    .from('profiles')
    .select('username, is_admin, is_banned')
    .eq('id', userId)
    .maybeSingle()
  if (error) throw new Error('Hesap bilgileri okunamadı. Bağlantını kontrol edip tekrar dene.')
  if (!profile) return null

  return {
    id: userId,
    username: profile.username,
    isSuperAdmin: profile.is_admin === true,
    isBanned: profile.is_banned === true,
  }
}

export const registerUser = createServerFn({ method: 'POST' })
  .validator(z.object({ username: usernameSchema, email: emailSchema, password: newPasswordSchema }))
  .handler(async ({ data }) => {
    const sb = getSupabase()

    const { data: free, error: freeError } = await sb.rpc('username_available', {
      p_username: data.username,
    })
    if (freeError) throw new Error('Sunucuya ulaşılamadı. Bağlantını kontrol edip tekrar dene.')
    if (free !== true) throw new Error('Bu kullanıcı adı kullanılamıyor. Başka bir tane dene.')

    const { data: res, error } = await sb.auth.signUp({
      email: data.email,
      password: data.password,
      options: {
        data: { username: data.username },
        // E-posta doğrulaması açıksa bağlantı sitenin ana sayfasına döner.
        emailRedirectTo: `${window.location.origin}${window.location.pathname}`,
      },
    })
    if (error) throw new Error(authMessage(error))

    // E-posta doğrulaması açıkken kayıtlı bir e-posta tekrar kaydedilirse Supabase hata vermez;
    // sahte bir kullanıcı döndürür (identities boştur).
    if (res.user && Array.isArray(res.user.identities) && res.user.identities.length === 0) {
      throw new Error('Bu e-posta ile zaten bir hesap var. Giriş yapmayı dene.')
    }

    return { needsEmailConfirmation: !res.session }
  })

export const loginUser = createServerFn({ method: 'POST' })
  .validator(z.object({ email: emailSchema, password: z.string().min(1, 'Şifreni yaz.').max(128) }))
  .handler(async ({ data }) => {
    const sb = getSupabase()
    const { error } = await sb.auth.signInWithPassword({ email: data.email, password: data.password })
    if (error) throw new Error(authMessage(error))

    const user = await currentUser()
    if (!user) {
      await sb.auth.signOut()
      throw new Error('Hesabın bulunamadı. Lütfen yeniden kayıt ol.')
    }
    if (user.isBanned) {
      await sb.auth.signOut()
      throw new Error('Hesabın askıya alınmış. Daha fazla bilgi için yöneticiyle iletişime geç.')
    }
    return { username: user.username, isSuperAdmin: user.isSuperAdmin }
  })

export const logoutUser = createServerFn({ method: 'POST' }).handler(async () => {
  if (isBackendConfigured) await getSupabase().auth.signOut()
  return { ok: true }
})

/** Hızlı kontrol (ana sayfa gibi yerler için). */
export const getMe = createServerFn({ method: 'GET' }).handler(async () => currentUser(false))

/** Sunucuya doğrulatılmış kontrol (yönetici paneli için). */
export const getVerifiedMe = createServerFn({ method: 'GET' }).handler(async () => currentUser(true))
