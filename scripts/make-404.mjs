/**
 * Derleme sonrası (`npm run build` → postbuild) çalışır ve dist/ içine şunları koyar:
 *
 *  - 404.html : GitHub Pages'te `https://.../depo/admin` gibi "temiz" bir adres doğrudan açılınca
 *               sitede o dosya olmadığı için 404 çıkar. Bu sayfa adresi `https://.../depo/#/admin`
 *               biçimine çevirip uygulamaya yönlendirir (yönlendirme `#/` tabanlı).
 *  - .nojekyll: GitHub Pages'in Jekyll işlemesini kapatır (`_` ile başlayan dosyalar kaybolmasın).
 *
 * Sitenin taban yolu VITE_BASE ortam değişkeninden gelir (ör. "/depo-adi/"; kök için "/").
 */
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

export function normalizeBase(raw) {
  let base = (raw ?? '/').trim()
  if (base === '' || base === './' || base === '.') base = '/'
  if (!base.startsWith('/')) base = '/' + base
  if (!base.endsWith('/')) base += '/'
  return base
}

export function build404(base) {
  return `<!doctype html>
<html lang="tr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Yönlendiriliyor…</title>
    <script>
      (function () {
        var base = ${JSON.stringify(base)};
        var l = window.location;
        var path = l.pathname;
        path = path.indexOf(base) === 0 ? path.slice(base.length) : path.replace(/^\\/+/, '');
        path = path.replace(/^index\\.html$/, '').replace(/\\/+$/, '');
        // Taban yola gelinmişse ya da yönlendirilecek bir şey yoksa döngüye girme.
        if (path === '') return;
        l.replace(l.origin + base + '#/' + path + l.search);
      })();
    </script>
  </head>
  <body style="font-family: system-ui, sans-serif; padding: 2rem; text-align: center">
    <p>Yönlendiriliyor…</p>
    <p><a id="home" href="./">Ana sayfaya git</a></p>
    <script>document.getElementById('home').href = ${JSON.stringify(base)};</script>
  </body>
</html>
`
}

// CLI olarak çalıştırıldığında dosyaları yaz.
if (import.meta.url === new URL(process.argv[1], 'file://').href || process.argv[1]?.endsWith('make-404.mjs')) {
  const dist = join(process.cwd(), 'dist')
  if (!existsSync(dist)) mkdirSync(dist, { recursive: true })
  const base = normalizeBase(process.env.VITE_BASE)
  writeFileSync(join(dist, '404.html'), build404(base))
  writeFileSync(join(dist, '.nojekyll'), '')
  console.log(`dist/404.html ve dist/.nojekyll yazıldı (taban yol: ${base})`)
}
