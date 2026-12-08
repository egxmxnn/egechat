import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

export const Route = createFileRoute('/gizlilik')({
  component: GizlilikPage,
})

const SITE_ADI = 'Muhabbet'
const ILETISIM_EMAIL = 'egemenaksugif@gmail.com' // ← kendi e-postanla değiştir
const SON_GUNCELLEME = '6 Aralık 2026'

function GizlilikPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-8"
        >
          <ArrowLeft className="size-4" /> Ana sayfaya dön
        </Link>

        <h1 className="text-3xl font-bold mb-1">{SITE_ADI} — Gizlilik Politikası</h1>
        <p className="text-sm text-muted-foreground mb-10">Son güncelleme: {SON_GUNCELLEME}</p>

        <Prose>
          <Section title="1. Veri Sorumlusu">
            <p>
              Bu Gizlilik Politikası, <strong>{SITE_ADI}</strong> ("biz", "platform") tarafından
              işletilen web sitesine ilişkindir. 6698 sayılı Kişisel Verilerin Korunması Kanunu
              (KVKK) kapsamında veri sorumlusuna ilişkin bilgiler aşağıdaki iletişim kanalı
              üzerinden talep edilebilir:{' '}
              <a href={`mailto:${ILETISIM_EMAIL}`} className="underline hover:opacity-80">
                {ILETISIM_EMAIL}
              </a>
            </p>
          </Section>

          <Section title="2. Toplanan Kişisel Veriler">
            <ul>
              <li>
                <strong>Hesap bilgileri:</strong> Kayıt sırasında girdiğiniz kullanıcı adı ve
                şifresi (şifreler hash'lenerek saklanır, düz metin olarak tutulmaz).
              </li>
              <li>
                <strong>Profil bilgileri:</strong> Takma ad, seçilen renk ve isteğe bağlı profil
                fotoğrafı.
              </li>
              <li>
                <strong>Sohbet içerikleri:</strong> Oluşturduğunuz veya katıldığınız odalarda
                gönderdiğiniz mesajlar ve ses/görüntü akışı meta verileri.
              </li>
              <li>
                <strong>Teknik veriler:</strong> IP adresi, tarayıcı türü, cihaz türü, oturum
                süresi ve hata logları — yalnızca güvenlik ve teknik sorun giderme amacıyla
                işlenir.
              </li>
            </ul>
          </Section>

          <Section title="3. Verilerin İşlenme Amaçları ve Hukuki Dayanakları">
            <table>
              <thead>
                <tr>
                  <th>Amaç</th>
                  <th>Hukuki Dayanak (KVKK m. 5)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Oturum yönetimi ve kimlik doğrulama</td>
                  <td>Sözleşmenin ifası</td>
                </tr>
                <tr>
                  <td>Hizmetin sunulması ve odaların yönetimi</td>
                  <td>Sözleşmenin ifası</td>
                </tr>
                <tr>
                  <td>Spam ve kötüye kullanım önleme</td>
                  <td>Meşru menfaat</td>
                </tr>
                <tr>
                  <td>Hata ayıklama ve güvenlik izleme</td>
                  <td>Meşru menfaat</td>
                </tr>
                <tr>
                  <td>Yasal yükümlülüklerin yerine getirilmesi</td>
                  <td>Kanuni yükümlülük</td>
                </tr>
              </tbody>
            </table>
          </Section>

          <Section title="4. Çerezler (Cookie) Politikası">
            <p>
              {SITE_ADI} yalnızca <strong>zorunlu çerezler</strong> kullanır:
            </p>
            <ul>
              <li>
                <strong>Oturum çerezi:</strong> Supabase Auth tarafından yönetilen oturum
                token'ı. Tarayıcı kapatıldığında sona erer veya çıkış yapıldığında silinir.
              </li>
              <li>
                <strong>Tema tercihi:</strong> Açık/koyu mod tercihiniz tarayıcı yerel
                depolamasında (localStorage) saklanır. Hiçbir sunucuya iletilmez.
              </li>
            </ul>
            <p>
              Analitik, reklam veya üçüncü taraf izleme çerezleri <strong>kullanılmamaktadır</strong>.
            </p>
          </Section>

          <Section title="5. Veri Paylaşımı">
            <p>
              Kişisel verileriniz; yasal zorunluluk, mahkeme kararı veya yetkili makam talebi
              dışında üçüncü taraflarla paylaşılmaz. Altyapı hizmetleri için{' '}
              <strong>Supabase</strong> (veri tabanı ve kimlik doğrulama) kullanılmaktadır;
              Supabase'in gizlilik politikası için{' '}
              <a
                href="https://supabase.com/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:opacity-80"
              >
                supabase.com/privacy
              </a>{' '}
              adresini inceleyiniz.
            </p>
          </Section>

          <Section title="6. Veri Saklama Süreleri">
            <ul>
              <li>Hesap verileri: Hesap silinene kadar.</li>
              <li>
                Sohbet mesajları: Oda kapatıldıktan veya son mesajın gönderilmesinden itibaren{' '}
                <strong>24 saat</strong> içinde otomatik olarak silinir.
              </li>
              <li>Teknik log kayıtları: En fazla <strong>30 gün</strong>.</li>
            </ul>
          </Section>

          <Section title="7. KVKK Kapsamındaki Haklarınız">
            <p>KVKK'nın 11. maddesi uyarınca aşağıdaki haklara sahipsiniz:</p>
            <ul>
              <li>Kişisel verilerinizin işlenip işlenmediğini öğrenme,</li>
              <li>İşlenmişse buna ilişkin bilgi talep etme,</li>
              <li>İşlenme amacını ve amacına uygun kullanılıp kullanılmadığını öğrenme,</li>
              <li>Yurt içinde veya yurt dışında aktarıldığı üçüncü kişileri bilme,</li>
              <li>Eksik veya yanlış işlenmiş verilerin düzeltilmesini isteme,</li>
              <li>Verilerinizin silinmesini veya yok edilmesini talep etme,</li>
              <li>İşlemenin otomatik sistemler aracılığıyla gerçekleştirilmesi hâlinde aleyhte bir sonucun ortaya çıkmasına itiraz etme,</li>
              <li>Verilerin kanuna aykırı işlenmesi sebebiyle zarara uğramanız hâlinde zararın giderilmesini talep etme.</li>
            </ul>
            <p>
              Başvurularınızı{' '}
              <a href={`mailto:${ILETISIM_EMAIL}`} className="underline hover:opacity-80">
                {ILETISIM_EMAIL}
              </a>{' '}
              adresine iletebilirsiniz. Talepler yasal süre olan <strong>30 gün</strong> içinde
              yanıtlanır.
            </p>
          </Section>

          <Section title="8. Veri Güvenliği">
            <p>
              Verileriniz şifreli bağlantılar (HTTPS/TLS) aracılığıyla iletilir. Şifreler
              bcrypt algoritması ile hash'lenerek saklanır. Oturum token'ları güvenli HTTP-only
              çerez yöntemiyle taşınır.
            </p>
          </Section>

          <Section title="9. Politika Değişiklikleri">
            <p>
              Bu politika güncellendiğinde yukarıdaki "Son güncelleme" tarihi revize edilir.
              Önemli değişiklikler platform üzerinden duyurulur.
            </p>
          </Section>

          <Section title="10. İletişim">
            <p>
              Her türlü soru, talep ve şikâyet için:{' '}
              <a href={`mailto:${ILETISIM_EMAIL}`} className="underline hover:opacity-80">
                {ILETISIM_EMAIL}
              </a>
            </p>
          </Section>
        </Prose>
      </div>
    </div>
  )
}

function Prose({ children }: { children: React.ReactNode }) {
  return (
    <div className="prose prose-sm dark:prose-invert max-w-none [&_table]:w-full [&_th]:text-left [&_th]:font-semibold [&_td]:py-1 [&_th]:py-1 [&_table]:border-collapse [&_td]:border [&_th]:border [&_td]:px-3 [&_th]:px-3 [&_td]:border-border [&_th]:border-border [&_p+p]:mt-3">
      {children}
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="text-lg font-semibold mb-3">{title}</h2>
      <div className="text-sm text-muted-foreground leading-relaxed space-y-2">{children}</div>
    </section>
  )
}
