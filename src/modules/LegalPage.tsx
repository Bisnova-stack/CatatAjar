import React from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { Button, Card } from '../components/ui/primitives';
import { BrandLogo } from '../components/ui/BrandLogo';

export type LegalDocKind = 'privacy' | 'terms';

interface LegalPageProps {
  kind: LegalDocKind;
  onBack: () => void;
  onSwitch: (kind: LegalDocKind) => void;
}

export const LegalPage: React.FC<LegalPageProps> = ({ kind, onBack, onSwitch }) => {
  const isPrivacy = kind === 'privacy';
  const lastUpdated = '29 Desember 2026';

  return (
    <div className="min-h-screen bg-[#CFDCEF] text-[#0F2440]">
      <header className="sticky top-0 z-30 border-b border-[#B2C8E4] bg-[#D6E4F7]/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-2.5 text-[16px] font-bold tracking-tight text-[#0F2440]"
          >
            <BrandLogo size="md" />
            <span>CatatAjar</span>
          </button>
          <Button size="sm" variant="secondary" onClick={onBack}>
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Beranda
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-12 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E40AF]">
              <ShieldCheck className="h-4 w-4" />
              Dokumen Legal Resmi CatatAjar
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F2440]">
              {isPrivacy ? 'Kebijakan Privasi' : 'Ketentuan Layanan'}
            </h1>
            <p className="text-xs text-[#4F6A8C]">Terakhir diperbarui: {lastUpdated}</p>
          </div>
          <div className="inline-flex rounded-lg border border-[#94B2D8] bg-[#D3E1F4] p-1">
            <button
              type="button"
              onClick={() => onSwitch('privacy')}
              className={
                isPrivacy
                  ? 'rounded-md bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-[#F0F6FF]'
                  : 'rounded-md px-3 py-1.5 text-xs font-medium text-[#334E6F] hover:text-[#0F2440]'
              }
            >
              Kebijakan Privasi
            </button>
            <button
              type="button"
              onClick={() => onSwitch('terms')}
              className={
                !isPrivacy
                  ? 'rounded-md bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-[#F0F6FF]'
                  : 'rounded-md px-3 py-1.5 text-xs font-medium text-[#334E6F] hover:text-[#0F2440]'
              }
            >
              Ketentuan Layanan
            </button>
          </div>
        </div>

        <Card className="p-6 sm:p-8 space-y-6 text-sm leading-relaxed text-[#243D5C]">
          {isPrivacy ? (
            <>
              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F2440]">1. Ringkasan Komitmen Privasi</h2>
                <p>
                  CatatAjar dirancang untuk membantu guru mata pelajaran di Indonesia mengelola administrasi kelas secara
                  aman, transparan, dan sesuai prinsip pelindungan data pribadi. Kami tidak menjual data pengguna maupun
                  data siswa kepada pihak ketiga dan tidak menampilkan iklan berbasis data belajar.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F2440]">2. Data yang Diakses Melalui Login Google</h2>
                <p>Saat Anda memilih masuk dengan akun Google, CatatAjar hanya meminta izin minimal berikut:</p>
                <ul className="list-disc pl-5 space-y-1.5">
                  <li>
                    <strong>Identitas Dasar (<code className="font-mono text-xs">openid</code>, <code className="font-mono text-xs">email</code>, <code className="font-mono text-xs">profile</code>):</strong>{' '}
                    nama, alamat email, foto profil, dan ID akun Google untuk autentikasi sesi serta pengelolaan status
                    langganan.
                  </li>
                  <li>
                    <strong>Google Drive Terbatas (<code className="font-mono text-xs">drive.file</code>):</strong>{' '}
                    izin non-sensitif yang <em>hanya</em> memungkinkan CatatAjar membuat dan mengelola folder serta file
                    yang dibuat oleh aplikasi ini sendiri (misalnya folder <code className="font-mono text-xs">CatatAjar Data/Media</code>{' '}
                    untuk foto jurnal, logo sekolah, dan arsip cetak). CatatAjar <strong>tidak dapat</strong> membaca,
                    mengubah, atau menghapus file pribadi lain di Google Drive Anda.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F2440]">3. Lokasi Penyimpanan &amp; Keamanan Data</h2>
                <ul className="list-disc pl-5 space-y-1.5">
                  <li>
                    <strong>Mode Demo Lokal:</strong> seluruh data disimpan sepenuhnya di browser perangkat Anda
                    (<code className="font-mono text-xs">localStorage</code>) tanpa dikirim ke server CatatAjar.
                  </li>
                  <li>
                    <strong>Mode Akun Google (Cloud):</strong> data teks administrasi pembelajaran disimpan secara
                    terisolasi per akun pada database cloud terenkripsi (Turso libSQL), sedangkan token penyegaran Google
                    disimpan terenkripsi dengan standar <strong>AES-256-GCM</strong>. File foto jurnal dan logo sekolah
                    diunggah langsung ke Google Drive pribadi Anda.
                  </li>
                  <li>
                    <strong>Kunci API AI (BYOK):</strong> jika Anda mengisi API key layanan AI sendiri (Gemini, OpenAI,
                    atau OpenRouter), kunci tersebut hanya disimpan di perangkat lokal Anda dan tidak dikirim ke database
                    akun CatatAjar.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F2440]">4. Penggunaan Fitur AI &amp; Privasi Siswa</h2>
                <p>
                  Pada fitur <strong>Analisis Ketuntasan Kelas</strong> dan <strong>Saran Remedial AI</strong>, CatatAjar
                  tidak mengirimkan nama maupun NISN siswa ke penyedia AI—hanya metrik agregat dan/atau deskripsi tujuan
                  pembelajaran. Pada fitur deskripsi rapor, pastikan penggunaan API key AI mematuhi kebijakan privasi
                  sekolah dan penyedia AI pilihan Anda.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F2440]">5. Hak Pengguna &amp; Penghapusan Data</h2>
                <p>
                  Anda berhak mengekspor seluruh data Anda kapan saja dalam format Excel, Word, PDF, atau JSON. Anda juga
                  dapat mencabut akses CatatAjar kapan saja melalui halaman{' '}
                  <strong>Keamanan Akun Google → Aplikasi pihak ketiga</strong> atau meminta penghapusan akun beserta
                  seluruh data cloud Anda melalui kontak dukungan resmi.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F2440]">6. Kontak Dukungan Privasi</h2>
                <p>
                  Untuk pertanyaan terkait privasi atau permintaan penghapusan data, silakan hubungi pengelola layanan
                  melalui email dukungan resmi yang tercantum pada halaman profil pengembang di konsol otorisasi Google.
                </p>
              </section>
            </>
          ) : (
            <>
              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F2440]">1. Penerimaan Ketentuan</h2>
                <p>
                  Dengan mengakses atau menggunakan aplikasi web <strong>CatatAjar</strong>, Anda menyetujui ketentuan
                  layanan ini. Jika Anda menggunakan CatatAjar atas nama sekolah atau satuan pendidikan, Anda menyatakan
                  memiliki kewenangan untuk mengelola data administrasi pembelajaran yang dimasukkan.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F2440]">2. Akun, Akses Awal &amp; Paket Langganan</h2>
                <ul className="list-disc pl-5 space-y-1.5">
                  <li>
                    Pengguna baru yang masuk dengan akun Google otomatis memperoleh akses awal (<strong>Trial / Free</strong>)
                    tanpa memerlukan kartu kredit.
                  </li>
                  <li>
                    Apabila masa aktif paket berbayar atau percobaan berakhir, data yang telah tersimpan tetap aman dan
                    dapat diekspor/dicadangkan sebelum perpanjangan.
                  </li>
                  <li>
                    Anda bertanggung jawab menjaga keamanan akun Google dan perangkat yang digunakan untuk mengakses
                    CatatAjar.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F2440]">3. Kepemilikan Konten &amp; Akurasi Dokumen</h2>
                <p>
                  Seluruh data kelas, perangkat ajar, presensi, jurnal, soal, nilai, dan dokumen yang Anda buat tetap
                  menjadi milik Anda sepenuhnya. CatatAjar menyediakan alat bantu perhitungan dan draf otomatis (termasuk
                  bantuan AI opsional), namun <strong>verifikasi akhir</strong> terhadap angka nilai, deskripsi rapor, dan
                  kesesuaian regulasi satuan pendidikan tetap berada di tangan guru.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F2440]">4. Penggunaan yang Wajar</h2>
                <p>Pengguna dilarang:</p>
                <ul className="list-disc pl-5 space-y-1.5">
                  <li>Menyalahgunakan layanan untuk aktivitas ilegal, spam, atau menyerang infrastruktur server.</li>
                  <li>Mencoba mengakses data milik akun guru lain di luar hak aksesnya.</li>
                  <li>Memasukkan konten yang melanggar hak cipta atau merugikan peserta didik.</li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F2440]">5. Ketersediaan Layanan &amp; Pembaruan</h2>
                <p>
                  Kami berupaya menjaga layanan tetap cepat, stabil, dan tersedia. Meski demikian, pemeliharaan berkala
                  atau gangguan pihak ketiga (seperti penyedia jaringan atau layanan Google Drive/AI) dapat terjadi
                  sewaktu-waktu. Kami menganjurkan guru menyimpan cadangan berkala melalui fitur ekspor Excel/JSON.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F2440]">6. Perubahan Ketentuan</h2>
                <p>
                  Ketentuan ini dapat diperbarui dari waktu ke waktu mengikuti perkembangan fitur dan peraturan yang
                  berlaku. Tanggal pembaruan terbaru selalu tercantum di bagian atas halaman ini.
                </p>
              </section>
            </>
          )}
        </Card>
      </main>
    </div>
  );
};
