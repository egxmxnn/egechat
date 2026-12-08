/**
 * Browser-side image helpers. Photos are re-encoded as JPEG on a canvas before upload, which
 * shrinks them to a few hundred KB and strips metadata such as GPS location.
 */

export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/gif'
const MAX_INPUT_BYTES = 20 * 1024 * 1024

async function loadBitmap(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() }
    } catch {
      /* fall back to an <img> element below */
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => {} }
  } finally {
    URL.revokeObjectURL(url)
  }
}

/**
 * Turns a picked file into a JPEG data URL no longer than `maxLength` characters.
 * `square` crops the centre to a square (profile photos); otherwise the aspect ratio is kept.
 */
export async function prepareImage(
  file: File,
  opts: { maxSide: number; maxLength: number; square?: boolean },
): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Lütfen bir fotoğraf seç.')
  if (file.size > MAX_INPUT_BYTES) throw new Error('Fotoğraf çok büyük (en fazla 20 MB).')

  let bitmap
  try {
    bitmap = await loadBitmap(file)
  } catch {
    throw new Error('Bu fotoğraf okunamadı. Başka bir dosya dene.')
  }

  try {
    const crop = opts.square ? Math.min(bitmap.width, bitmap.height) : null
    const sx = crop ? (bitmap.width - crop) / 2 : 0
    const sy = crop ? (bitmap.height - crop) / 2 : 0
    const sw = crop ?? bitmap.width
    const sh = crop ?? bitmap.height

    let side = opts.maxSide
    for (let attempt = 0; attempt < 6; attempt++) {
      const scale = Math.min(1, side / Math.max(sw, sh))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(sw * scale))
      canvas.height = Math.max(1, Math.round(sh * scale))
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Fotoğraf işlenemedi.')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(bitmap.source, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)

      for (const quality of [0.82, 0.7, 0.55]) {
        const dataUrl = canvas.toDataURL('image/jpeg', quality)
        if (dataUrl.length <= opts.maxLength) return dataUrl
      }
      side = Math.round(side * 0.75)
    }
  } finally {
    bitmap.close()
  }
  throw new Error('Fotoğraf yeterince küçültülemedi. Başka bir dosya dene.')
}
