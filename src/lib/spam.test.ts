import { describe, expect, it } from 'vitest'

import { checkText, normalizeForCompare, parseImageDataUrl } from './spam'

const jpegHead = btoa(String.fromCharCode(0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1))

describe('checkText', () => {
  it('accepts normal messages', () => {
    expect(checkText('Selam, akşam görüşelim mi? 😂😂')).toBeNull()
    expect(checkText('bak https://a.com ve https://b.com')).toBeNull()
  })

  it('rejects link floods', () => {
    expect(checkText('https://a.com https://b.com www.c.com')).not.toBeNull()
  })

  it('rejects long runs of the same character', () => {
    expect(checkText('a'.repeat(20))).not.toBeNull()
  })
})

describe('normalizeForCompare', () => {
  it('ignores case and extra whitespace', () => {
    expect(normalizeForCompare('  SELAM   Dünya ')).toBe(normalizeForCompare('selam dünya'))
  })
})

describe('parseImageDataUrl', () => {
  it('accepts an image whose bytes match its type', () => {
    expect(parseImageDataUrl(`data:image/jpeg;base64,${jpegHead}`, 1000)).toEqual({
      mime: 'image/jpeg',
      base64: jpegHead,
    })
  })

  it('rejects a mismatched signature, other types and oversized data', () => {
    expect(parseImageDataUrl(`data:image/png;base64,${jpegHead}`, 1000)).toBeNull()
    expect(parseImageDataUrl(`data:text/html;base64,${jpegHead}`, 1000)).toBeNull()
    expect(parseImageDataUrl(`data:image/jpeg;base64,${jpegHead}`, 10)).toBeNull()
  })
})
