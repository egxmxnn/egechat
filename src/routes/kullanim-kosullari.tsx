import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

export const Route = createFileRoute('/kullanim-kosullari')({
  component: KullanimKosullariPage,
})

const SITE_ADI = 'Muhabbet'
const ILETISIM_EMAIL = 'egemenaksu190352@gmail.com' 
const SON_GUNCELLEME = '6 Aralık 2026'

function KullanimKosullariPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-8"
        >
          <ArrowLeft className="size-4" /> Ana sayfaya dön
        </Link>

        <h1 className="text-3xl font-bold mb-1">{SITE_ADI} — Kullanım Koşulları</h1>
        <p className="text-sm text-muted-foreground mb-10">Son güncelleme: {SON_GUNCELLEME}</p>

        <div className="space-y-8 text-sm text-muted-foreground leading-relaxed">
          <Section title="1. Kabul">
            <p>
              {SITE_ADI}'i kullanarak bu Kullanım Koşulları'nı ve{' '}
              <Link to="/gizlilik" className="underline hover:text-foreground transition-colors">
                Gizlilik Politikası
              </Link>
              'nı okuduğunuzu ve kabul ettiğinizi onaylarsınız. Koşulları kabul etmiyorsanız
              lütfen hizmeti kullanmayınız.
            </p>
          </Section>

          <Section title="2. Hizmetin Tanımı">
            <p>
              {SITE_ADI}, anlık metin ve sesli iletişim odaları sunan bir web uygulamasıdır.
              Hizmet "olduğu gibi" sağlanır; kesintisiz veya hatasız çalışma güvencesi
              verilmemektedir.
            </p>
          </Section>

          <Section title="3. Kullanıcı Yükümlülükleri">
            <p>Hizmeti kullanırken aşağıdaki kurallara uymayı kabul edersiniz:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>18 yaşından küçükseniz ebeveyn veya vasi izni olmadan kayıt olamazsınız.</li>
              <li>
                Yürürlükteki Türk hukukuna ve uluslararası hukuka aykırı içerik
                paylaşamazsınız.
              </li>
              <li>
                Taciz, nefret söylemi, tehdit, müstehcen içerik veya başkasının haklarını
                ihlal eden materyaller göndermek yasaktır.
              </li>
              <li>
                Spam, otomatik bot trafiği veya platforma zarar verecek her türlü teknik
                saldırı yasaktır.
              </li>
              <li>
                Başkasının kimliğine bürünmek, sahte bilgi paylaşmak veya sistemi yanıltıcı
                biçimde kullanmak yasaktır.
              </li>
              <li>
                Hesabınızın güvenliğinden siz sorumlusunuzdur; şifrenizi kimseyle
                paylaşmamalısınız.
              </li>
            </ul>
          </Section>

          <Section title="4. Fikri Mülkiyet">
            <p>
              Platform arayüzü, logosu ve tasarımı {SITE_ADI}'e aittir. Kullanıcılar odalarına
              gönderdikleri içeriklerin telif haklarını saklı tutar; ancak bu içeriklerin
              iletilmesi için {SITE_ADI}'e gereken teknik lisansı vermektedir.
            </p>
          </Section>

          <Section title="5. Hesap Askıya Alma ve Sonlandırma">
            <p>
              Bu koşulları ihlal etmeniz hâlinde hesabınız önceden bildirim yapılmaksızın
              askıya alınabilir veya kalıcı olarak kapatılabilir. Siz de istediğiniz zaman
              hesabınızı{' '}
              <a href={`mailto:${ILETISIM_EMAIL}`} className="underline hover:text-foreground transition-colors">
                {ILETISIM_EMAIL}
              </a>{' '}
              adresine yazarak silebilirsiniz.
            </p>
          </Section>

          <Section title="6. Sorumluluk Sınırlaması">
            <p>
              {SITE_ADI}, kullanıcıların oluşturduğu içeriklerden sorumlu değildir. Platform,
              hizmet kesintileri, veri kayıpları veya dolaylı zararlardan doğabilecek tazminat
              taleplerinden muaftır; bu muafiyet yürürlükteki hukukun izin verdiği azami
              ölçüdedir.
            </p>
          </Section>

          <Section title="7. Yürürlük Hukuku ve Yetki">
            <p>
              Bu koşullar Türkiye Cumhuriyeti hukukuna tabidir. Uyuşmazlıklarda Türkiye
              mahkemeleri yetkilidir.
            </p>
          </Section>

          <Section title="8. Değişiklikler">
            <p>
              Koşullar tek taraflı olarak güncellenebilir. Önemli değişiklikler platform
              üzerinden duyurulur. Değişikliklerin ardından hizmeti kullanmaya devam etmeniz
              yeni koşulları kabul ettiğiniz anlamına gelir.
            </p>
          </Section>

          <Section title="9. İletişim">
            <p>
              Sorularınız için:{' '}
              <a
                href={`mailto:${ILETISIM_EMAIL}`}
                className="underline hover:text-foreground transition-colors"
              >
                {ILETISIM_EMAIL}
              </a>
            </p>
          </Section>
        </div>
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-base font-semibold text-foreground mb-2">{title}</h2>
      <div className="space-y-2">{children}</div>
    </section>
  )
}
