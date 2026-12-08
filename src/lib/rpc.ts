import { getSupabase } from './supabase'

/**
 * Supabase'teki bir SQL fonksiyonunu (supabase/schema.sql) çağırır.
 * Fonksiyonların `raise exception` ile ürettiği Türkçe mesajlar kullanıcıya olduğu gibi gösterilir;
 * ağ ya da şema hataları anlaşılır bir mesaja çevrilir.
 */
export async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await getSupabase().rpc(fn, args)
  if (!error) return data as T

  if (error.code === 'P0001') throw new Error(error.message)
  if (error.code === 'PGRST202' || error.code === '42883') {
    throw new Error(
      'Veritabanı şeması eksik: supabase/schema.sql dosyasının tamamını Supabase SQL Editor\'de çalıştır.',
    )
  }
  if (error.code === '42501' || error.code === 'PGRST301' || /jwt/i.test(error.message)) {
    throw new Error('Oturumun süresi dolmuş olabilir. Yeniden giriş yap.')
  }
  throw new Error('Sunucuya ulaşılamadı. Bağlantını kontrol edip tekrar dene.')
}
