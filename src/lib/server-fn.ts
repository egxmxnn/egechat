import type { z } from 'zod'

/**
 * Orijinal projedeki `createServerFn(...).validator(...).handler(...)` yazımını korur; fakat
 * fonksiyonlar doğrudan tarayıcıda çalışır. Veri erişimi `src/lib/supabase.ts` üzerinden
 * veritabanına gider; yetkilendirmeyi istemci değil, veritabanı (RLS) zorunlu kılar.
 */
export function createServerFn(_options?: { method?: 'GET' | 'POST' }) {
  void _options
  return {
    validator<S extends z.ZodType>(schema: S) {
      return {
        handler<O>(fn: (ctx: { data: z.output<S> }) => Promise<O> | O) {
          return async (input: { data: z.input<S> }): Promise<O> => {
            const parsed = schema.safeParse(input?.data)
            if (!parsed.success) {
              // Ham zod hatası (JSON) yerine kullanıcıya okunur bir mesaj göster.
              throw new Error(parsed.error.issues[0]?.message || 'Geçersiz bilgi.')
            }
            return await fn({ data: parsed.data })
          }
        },
      }
    },
    handler<O>(fn: () => Promise<O> | O) {
      return async (): Promise<O> => await fn()
    },
  }
}
