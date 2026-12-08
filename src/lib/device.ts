import { useEffect, useState } from 'react'


/** SHA-256 (hex). Güvenli olmayan (http) bağlamlarda crypto.subtle yoksa basit bir yedek özet kullanılır. */
async function hashText(text: string): Promise<string> {
  try {
    if (globalThis.crypto?.subtle) {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
      return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
    }
  } catch {
    /* aşağıdaki yedeğe geç */
  }
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(16, '0')
}

/**
 * Device identification used only to stop banned people from coming straight back.
 *
 * A web page cannot read a real hardware ID, so this is a best-effort replacement:
 *  - `token`: a random id that is kept in localStorage, a cookie and IndexedDB at once, so
 *    clearing only one of them does not make a banned person look new.
 *  - `fp`: a fingerprint of the browser / graphics hardware (user agent, screen, GPU,
 *    canvas rendering ...). Many identical phones share the same fingerprint, so the server
 *    only trusts it together with other signals.
 */
export type DeviceInfo = { token: string; fp: string }

const STORAGE_KEY = 'muhabbet.device'
const COOKIE_NAME = 'muhabbet_dev'
const IDB_NAME = 'muhabbet-device'
const IDB_STORE = 'kv'
const TOKEN_PATTERN = /^[a-f0-9]{32,64}$/

async function sha256Hex(text: string) {
  return hashText(text)
}

function readStorage(): string | null {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY)
    return value && TOKEN_PATTERN.test(value) ? value : null
  } catch {
    return null
  }
}

function readCookie(): string | null {
  const match = document.cookie.split('; ').find((c) => c.startsWith(`${COOKIE_NAME}=`))
  const value = match?.slice(COOKIE_NAME.length + 1)
  return value && TOKEN_PATTERN.test(value) ? value : null
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(IDB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(IDB_STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function readIdb(): Promise<string | null> {
  try {
    const db = await openDb()
    return await new Promise((resolve) => {
      const request = db.transaction(IDB_STORE).objectStore(IDB_STORE).get('token')
      request.onsuccess = () => {
        const value = request.result as unknown
        resolve(typeof value === 'string' && TOKEN_PATTERN.test(value) ? value : null)
      }
      request.onerror = () => resolve(null)
    })
  } catch {
    return null
  }
}

async function writeIdb(token: string) {
  try {
    const db = await openDb()
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite')
      tx.objectStore(IDB_STORE).put(token, 'token')
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    })
  } catch {
    /* IndexedDB blocked (private mode on some browsers): the other copies still work */
  }
}

function persistToken(token: string) {
  try {
    window.localStorage.setItem(STORAGE_KEY, token)
  } catch {
    /* storage blocked */
  }
  try {
    document.cookie = `${COOKIE_NAME}=${token}; max-age=34560000; path=/; SameSite=Lax${
      window.location.protocol === 'https:' ? '; Secure' : ''
    }`
  } catch {
    /* cookies blocked */
  }
  void writeIdb(token)
}

function newToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
}

function graphicsInfo() {
  try {
    const canvas = document.createElement('canvas')
    const gl = (canvas.getContext('webgl') ?? canvas.getContext('experimental-webgl')) as
      | WebGLRenderingContext
      | null
    if (!gl) return 'nogl'
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const vendor = ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR)
    const renderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
    return `${String(vendor)}|${String(renderer)}|${String(gl.getParameter(gl.MAX_TEXTURE_SIZE))}`
  } catch {
    return 'glerr'
  }
}

function canvasInfo() {
  try {
    const canvas = document.createElement('canvas')
    canvas.width = 220
    canvas.height = 40
    const ctx = canvas.getContext('2d')
    if (!ctx) return 'nocanvas'
    ctx.textBaseline = 'top'
    ctx.font = '16px Arial'
    ctx.fillStyle = '#f60'
    ctx.fillRect(10, 5, 90, 25)
    ctx.fillStyle = '#069'
    ctx.fillText('Muhabbet ğüşıöç 😀', 4, 8)
    ctx.strokeStyle = 'rgba(102, 204, 0, 0.7)'
    ctx.arc(150, 20, 14, 0, Math.PI * 2)
    ctx.stroke()
    return canvas.toDataURL()
  } catch {
    return 'canvaserr'
  }
}

async function buildFingerprint() {
  const nav = navigator as Navigator & { deviceMemory?: number }
  const parts = [
    nav.userAgent,
    nav.platform,
    nav.language,
    (nav.languages ?? []).join(','),
    String(nav.hardwareConcurrency ?? ''),
    String(nav.deviceMemory ?? ''),
    String(nav.maxTouchPoints ?? ''),
    `${screen.width}x${screen.height}x${screen.colorDepth}`,
    String(window.devicePixelRatio ?? ''),
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    graphicsInfo(),
    canvasInfo(),
  ]
  return sha256Hex(parts.join('\u241f'))
}

let cached: Promise<DeviceInfo> | null = null

/** Resolves the device token + fingerprint (computed once per page load). */
export function getDevice(): Promise<DeviceInfo> {
  cached ??= (async () => {
    const token = readStorage() ?? readCookie() ?? (await readIdb()) ?? newToken()
    persistToken(token) // re-fill any copy the person cleared
    return { token, fp: await buildFingerprint() }
  })()
  return cached
}

/** Device info after mount (null until ready), safe for server-side rendering. */
export function useDevice() {
  const [device, setDevice] = useState<DeviceInfo | null>(null)
  useEffect(() => {
    let alive = true
    void getDevice().then((d) => {
      if (alive) setDevice(d)
    })
    return () => {
      alive = false
    }
  }, [])
  return device
}
