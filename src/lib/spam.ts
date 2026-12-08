/**
 * Pure helpers for spam protection and image validation. They hold no state and touch
 * no database, so they are safe to import anywhere; the counters live in chat.functions.ts.
 */

export const MAX_LINKS_PER_MESSAGE = 2
export const MAX_IMAGE_DATA_LENGTH = 700_000
export const MAX_AVATAR_DATA_LENGTH = 80_000

const LINK_PATTERN = /(https?:\/\/|www\.)\S+/gi
const REPEATED_CHAR_PATTERN = /(\S)\1{14,}/u
const IMAGE_DATA_URL = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/

/** Lower-cases and collapses whitespace so "Selam  !" and "selam !" count as duplicates. */
export function normalizeForCompare(text: string) {
  return text.toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ').trim()
}

/** Returns a Turkish error message when the text looks like spam, otherwise null. */
export function checkText(body: string): string | null {
  const links = body.match(LINK_PATTERN)?.length ?? 0
  if (links > MAX_LINKS_PER_MESSAGE) {
    return `Tek mesajda en fazla ${MAX_LINKS_PER_MESSAGE} bağlantı paylaşabilirsin.`
  }
  if (REPEATED_CHAR_PATTERN.test(body)) {
    return 'Mesajında aynı karakter çok fazla tekrar ediyor.'
  }
  return null
}

function bytesFromBase64Prefix(base64: string, byteCount: number) {
  const chars = Math.ceil(byteCount / 3) * 4
  const binary = atob(base64.slice(0, chars))
  return Uint8Array.from(binary, (c) => c.charCodeAt(0))
}

/**
 * Validates a base64 image data URL: allowed type, size limit and matching file signature.
 * The client always re-encodes images as JPEG, so a fake "image" is rejected here.
 */
export function parseImageDataUrl(input: string, maxLength: number) {
  if (input.length > maxLength) return null
  const match = IMAGE_DATA_URL.exec(input)
  if (!match) return null
  const [, mime, base64] = match
  let head: Uint8Array
  try {
    head = bytesFromBase64Prefix(base64, 12)
  } catch {
    return null
  }
  const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff
  const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47
  const isWebp =
    head[0] === 0x52 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x46 &&
    head[8] === 0x57 && head[9] === 0x45 && head[10] === 0x42 && head[11] === 0x50
  const signatureOk =
    (mime === 'image/jpeg' && isJpeg) ||
    (mime === 'image/png' && isPng) ||
    (mime === 'image/webp' && isWebp)
  return signatureOk ? { mime, base64 } : null
}
