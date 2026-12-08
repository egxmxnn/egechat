/**
 * Supabase (PostgreSQL + Auth) istemcisi.
 *
 * `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` derleme sırasında koda gömülür. "anon" anahtarı
 * zaten herkese açık olacak şekilde tasarlanmıştır; asıl güvenliği veritabanındaki RLS politikaları
 * sağlar (bkz. supabase/schema.sql). `service_role` anahtarını ASLA buraya koyma.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isBackendConfigured = Boolean(url && anonKey)

let client: SupabaseClient | null = null

export function getSupabase(): SupabaseClient {
  if (!url || !anonKey) {
    throw new Error(
      'Veritabanı bağlantısı ayarlanmamış. VITE_SUPABASE_URL ve VITE_SUPABASE_ANON_KEY tanımlanmalı (README\'ye bak).',
    )
  }
  client ??= createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      // Yönlendirme `#/` tabanlı olduğu için, e-posta doğrulama bağlantısı oturumu URL'nin
      // `#` kısmında değil `?code=` sorgusunda getirsin (PKCE); aksi halde yönlendiriciyle çakışır.
      flowType: 'pkce',
      detectSessionInUrl: true,
    },
  })
  return client
}
