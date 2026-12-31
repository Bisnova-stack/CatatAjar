import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  GraduationCap,
  Lock,
  Printer,
  Settings2,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { Accordion, Button, Card } from '../components/ui/primitives';
import { LegalDocKind } from './LegalPage';
import { BrandLogo } from '../components/ui/BrandLogo';

interface LandingPageProps {
  cloudConfigured: boolean;
  authError?: string | null;
  onDismissAuthError?: () => void;
  onGoogleLogin: () => void;
  onEnterDemo: () => void;
  onOpenLegal: (kind: LegalDocKind) => void;
}

const GoogleMark: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.86c2.26-2.08 3.56-5.15 3.56-8.87Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.86-3c-1.07.72-2.44 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.29v3.1A12 12 0 0 0 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.13-1.56.37-2.28v-3.1H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.98-3.1Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l3.98 3.1C6.22 6.88 8.87 4.77 12 4.77Z"
    />
  </svg>
);

const FEATURES = [
  {
    title: 'Kelas, Siswa & Kalender',
    desc: 'Kelola rombel, impor Excel siswa, jadwal mingguan, dan tandai pekan libur/ujian otomatis.',
    icon: Users,
    iconCls: 'bg-[#D5E5FA] text-[#1D4ED8] border-[#93B8EA]',
  },
  {
    title: 'Perangkat Ajar Terpadu',
    desc: 'Susun CP/TP/ATP, Prota/Promes klik-sel interaktif, Modul Ajar/RPP, dan bank bahan ajar.',
    icon: BookOpen,
    iconCls: 'bg-[#FDECC8] text-[#8A4B08] border-[#F2CA7E]',
  },
  {
    title: 'KBM, Presensi & Jurnal',
    desc: 'Presensi cepat keyboard H/S/I/A, rekap kehadiran langsung, dan jurnal berfoto rapi.',
    icon: ClipboardCheck,
    iconCls: 'bg-[#D1F2E1] text-[#0E5A36] border-[#86D9B1]',
  },
  {
    title: 'Buku Nilai & Bank Soal',
    desc: 'Kolom nilai jelas berkode TP asli, bobot Merdeka/K-13 otomatis, warna KKTP, dan bank soal.',
    icon: FileSpreadsheet,
    iconCls: 'bg-[#D5E5FA] text-[#1D4ED8] border-[#93B8EA]',
  },
  {
    title: 'Laporan & Bundel Supervisi',
    desc: 'Cetak leger, daftar hadir, analisis ketuntasan, hingga bundel supervisi PDF/DOCX/XLSX.',
    icon: Printer,
    iconCls: 'bg-[#FDECC8] text-[#8A4B08] border-[#F2CA7E]',
  },
  {
    title: 'Asisten AI Siap Pakai',
    desc: 'Bantu draf CP→TP, Modul Ajar, Soal, Jurnal, Batch Deskripsi Rapor, Analisis & Remedial.',
    icon: Sparkles,
    iconCls: 'bg-[#D1F2E1] text-[#0E5A36] border-[#86D9B1]',
  },
];

const PREVIEW_ROWS = [
  { nama: 'Aulia Rahmadhani', tp1: 88, tp2: 84, form: 90, sts: 86, sas: 88, rapor: 87, status: 'Pengayaan', tone: 'blue' },
  { nama: 'Bima Pratama Putra', tp1: 79, tp2: 76, form: 80, sts: 78, sas: 81, rapor: 79, status: 'Tuntas', tone: 'emerald' },
  { nama: 'Citra Dewi Lestari', tp1: 68, tp2: 72, form: 75, sts: 65, sas: 70, rapor: 69, status: 'Bimbingan', tone: 'amber' },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  cloudConfigured,
  authError,
  onDismissAuthError,
  onGoogleLogin,
  onEnterDemo,
  onOpenLegal,
}) => {
  const [showSetupModal, setShowSetupModal] = useState(false);

  const handleGoogleClick = () => {
    if (cloudConfigured) {
      onGoogleLogin();
      return;
    }
    setShowSetupModal(true);
  };

  return (
    <div className="min-h-screen bg-[#E6EEF8] text-[#0F2440]">
      {/* Sticky Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#B2C8E4] bg-[#D6E4F7]/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <a href="#top" className="flex items-center gap-2.5 text-[17px] font-bold tracking-tight text-[#0F2440]">
            <BrandLogo size="md" />
            <span>CatatAjar</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#243D5C]">
            <a href="#fitur" className="hover:text-[#1D4ED8] transition-colors">
              Fitur
            </a>
            <a href="#alur" className="hover:text-[#1D4ED8] transition-colors">
              Alur Kerja
            </a>
            <a href="#keamanan" className="hover:text-[#1D4ED8] transition-colors">
              Keamanan Data
            </a>
            <a href="#faq" className="hover:text-[#1D4ED8] transition-colors">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Button size="sm" variant="secondary" onClick={onEnterDemo} className="hidden sm:inline-flex">
              Demo Lokal
            </Button>
            <Button size="sm" variant="primary" onClick={handleGoogleClick}>
              <GoogleMark className="h-3.5 w-3.5" />
              <span>Masuk Google</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Optional OAuth error alert */}
      {authError ? (
        <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#EEA4A0] bg-[#FADAD8] px-4 py-3 text-sm text-[#8B1E1E]">
            <span>Proses masuk Google belum berhasil ({authError}). Silakan coba lagi atau gunakan Demo Lokal.</span>
            {onDismissAuthError ? (
              <button
                type="button"
                onClick={onDismissAuthError}
                className="rounded p-1 hover:bg-[#EEA4A0]/40"
                aria-label="Tutup pesan"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Hero Section */}
      <section id="top" className="mx-auto max-w-6xl px-4 pt-12 pb-14 sm:px-6 lg:px-8 lg:pt-16 lg:pb-20">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Copy & CTA */}
          <div className="space-y-6 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-lg border border-[#93B8EA] bg-[#D5E5FA] px-3 py-1 text-xs font-semibold text-[#1E40AF]">
              <GraduationCap className="h-3.5 w-3.5" />
              Administrasi Guru Mata Pelajaran · PAUD–SMK
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight leading-[1.15] text-[#0F2440]">
              Satu aplikasi untuk seluruh administrasi mengajar Anda.
            </h1>

            <p className="text-[15px] sm:text-base leading-relaxed text-[#334E6F] max-w-xl">
              Kelola kelas, CP/TP/ATP, Prota/Promes, Modul Ajar, presensi, jurnal, bank soal, hingga buku nilai digital
              dan bundel supervisi siap cetak—ringan, rapi, dan ramah guru.
            </p>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center pt-1">
              <button
                type="button"
                onClick={handleGoogleClick}
                className="inline-flex h-12 items-center justify-center gap-2.5 rounded-xl border border-[#B45309] bg-[#D97706] px-6 text-sm font-bold text-[#FEFCE8] shadow-sm hover:bg-[#B45309] transition-colors cursor-pointer"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F2F6FC]">
                  <GoogleMark className="h-3.5 w-3.5" />
                </span>
                Masuk dengan Google
              </button>
              <Button size="md" variant="secondary" onClick={onEnterDemo} className="h-12 px-6 rounded-xl text-sm font-semibold">
                Coba Demo Lokal
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-[#4F6A8C]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#0E8A55]" />
                Akses awal Trial / Free aktif otomatis
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#0E8A55]" />
                Tanpa kartu kredit
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#0E8A55]" />
                Ekspor PDF, DOCX &amp; Excel
              </span>
            </div>
          </div>

          {/* Right Live Workspace Preview (Realistic Blue/Amber UI) */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-[#94B2D8] bg-[#0F294A] p-4 sm:p-5 shadow-xl">
              {/* Mock top window bar */}
              <div className="flex items-center justify-between gap-3 border-b border-[#1E406E] pb-3 mb-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#F0F6FF]">
                  <BrandLogo size="xs" tone="onDark" />
                  Buku Nilai Digital · Kelas VII-A Matematika
                </div>
                <span className="rounded-md bg-[#1D4ED8] px-2 py-0.5 text-[10px] font-semibold text-[#FDE68A]">
                  Sem. Ganjil
                </span>
              </div>

              {/* Mini KPI strip */}
              <div className="grid grid-cols-3 gap-2.5 mb-3.5">
                <div className="rounded-lg border border-[#234878] bg-[#15355D] px-3 py-2">
                  <p className="text-[10px] text-[#A9C2E2]">Rata-rata Kelas</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-[#F0F6FF]">83</p>
                </div>
                <div className="rounded-lg border border-[#234878] bg-[#15355D] px-3 py-2">
                  <p className="text-[10px] text-[#A9C2E2]">Ketuntasan</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-[#86D9B1]">91%</p>
                </div>
                <div className="rounded-lg border border-[#234878] bg-[#15355D] px-3 py-2">
                  <p className="text-[10px] text-[#A9C2E2]">KKTP Acuan</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-[#FDE68A]">75</p>
                </div>
              </div>

              {/* Realistic Gradebook table preview */}
              <div className="overflow-hidden rounded-xl border border-[#94B2D8] bg-[#F2F6FC]">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[440px] border-collapse text-[11px] tabular-nums">
                    <thead>
                      <tr className="border-b border-[#BFD2EA] bg-[#DCE7F5] text-[#243D5C] font-semibold">
                        <th className="px-2.5 py-2 text-left">Nama Siswa</th>
                        <th className="px-1.5 py-2 text-center font-mono">TP-7.1</th>
                        <th className="px-1.5 py-2 text-center font-mono">TP-7.2</th>
                        <th className="px-1.5 py-2 text-center">STS</th>
                        <th className="px-1.5 py-2 text-center">SAS</th>
                        <th className="px-2 py-2 text-center bg-[#C9DCF5]">Rapor</th>
                        <th className="px-2 py-2 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#BFD2EA]">
                      {PREVIEW_ROWS.map((r, i) => (
                        <tr key={r.nama} className={i % 2 === 1 ? 'bg-[#E9F0FA]' : 'bg-[#F2F6FC]'}>
                          <td className="px-2.5 py-2 font-medium text-[#0F2440] whitespace-nowrap">{r.nama}</td>
                          <td className="px-1.5 py-1.5 text-center">
                            <span
                              className={
                                r.tp1 < 75
                                  ? 'inline-block w-9 rounded border border-[#E6A29E] bg-[#FCE8E6] py-0.5 font-mono font-semibold text-[#8B1E1E]'
                                  : 'inline-block w-9 rounded border border-[#8EAAD0] bg-[#EBF2FB] py-0.5 font-mono font-semibold text-[#0F2440]'
                              }
                            >
                              {r.tp1}
                            </span>
                          </td>
                          <td className="px-1.5 py-1.5 text-center">
                            <span
                              className={
                                r.tp2 < 75
                                  ? 'inline-block w-9 rounded border border-[#E6A29E] bg-[#FCE8E6] py-0.5 font-mono font-semibold text-[#8B1E1E]'
                                  : 'inline-block w-9 rounded border border-[#8EAAD0] bg-[#EBF2FB] py-0.5 font-mono font-semibold text-[#0F2440]'
                              }
                            >
                              {r.tp2}
                            </span>
                          </td>
                          <td className="px-1.5 py-1.5 text-center font-mono text-[#243D5C]">{r.sts}</td>
                          <td className="px-1.5 py-1.5 text-center font-mono text-[#243D5C]">{r.sas}</td>
                          <td className="px-2 py-2 text-center font-mono font-bold text-[#0F2440] bg-[#D5E5FA]/70">
                            {r.rapor}
                          </td>
                          <td className="px-2 py-2 text-center">
                            <span
                              className={
                                r.tone === 'blue'
                                  ? 'inline-block rounded border border-[#93B8EA] bg-[#D5E5FA] px-1.5 py-0.5 text-[10px] font-semibold text-[#1E40AF]'
                                  : r.tone === 'emerald'
                                  ? 'inline-block rounded border border-[#86D9B1] bg-[#D1F2E1] px-1.5 py-0.5 text-[10px] font-semibold text-[#0E5A36]'
                                  : 'inline-block rounded border border-[#F2CA7E] bg-[#FDECC8] px-1.5 py-0.5 text-[10px] font-semibold text-[#8A4B08]'
                              }
                            >
                              {r.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between text-[11px] text-[#B4CAE6]">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[#FDE68A]" />
                  Deskripsi rapor bebas angka nilai mentah
                </span>
                <span className="font-mono text-[#86D9B1]">Siap Cetak · PDF/XLSX</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Supported Curriculum Strip */}
      <section className="border-y border-[#B2C8E4] bg-[#D6E4F7]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8 text-xs font-semibold text-[#243D5C]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="text-[#4F6A8C] uppercase tracking-wide text-[10px]">Lintas Jenjang:</span>
            <span>PAUD</span>
            <span className="text-[#7D9BC2]">·</span>
            <span>SD/MI</span>
            <span className="text-[#7D9BC2]">·</span>
            <span>SMP/MTs</span>
            <span className="text-[#7D9BC2]">·</span>
            <span>SMA/MA</span>
            <span className="text-[#7D9BC2]">·</span>
            <span>SMK/MAK</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="text-[#4F6A8C] uppercase tracking-wide text-[10px]">Preset Kurikulum:</span>
            <span className="text-[#1E40AF]">Kurikulum Merdeka</span>
            <span className="text-[#7D9BC2]">·</span>
            <span className="text-[#1E40AF]">K-13</span>
            <span className="text-[#7D9BC2]">·</span>
            <span className="text-[#1E40AF]">Kemenag (Madrasah)</span>
          </div>
        </div>
      </section>

      {/* 3 Problems -> Solutions */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-8">
          <p className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8]">Mengapa CatatAjar</p>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F2440] mt-1">
            Dibuat khusus untuk alur kerja nyata guru mata pelajaran.
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {[
            {
              tag: 'Dari file terpencar',
              title: 'Semua terhubung dalam satu alur',
              desc: 'Daftar siswa, CP/TP, presensi, jurnal, hingga nilai langsung mengalir ke leger dan laporan tanpa ketik ulang.',
            },
            {
              tag: 'Tanpa pusing rumus Excel',
              title: 'Bobot & rapor terhitung otomatis',
              desc: 'Mendukung pembobotan Sumatif TP, STS, dan SAS sesuai kurikulum serta narasi rapor berbasis kompetensi tanpa angka mentah.',
            },
            {
              tag: 'Supervisi tanpa panik',
              title: 'Bundel dokumen siap cetak',
              desc: 'Ekspor PDF, Word (.docx), dan Excel (.xlsx) lengkap dengan kop surat sekolah dan blok tanda tangan Kepala Sekolah.',
            },
          ].map((item) => (
            <Card key={item.title} className="p-6 space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#8A4B08]">{item.tag}</p>
              <h3 className="text-base font-bold text-[#0F2440]">{item.title}</h3>
              <p className="text-sm leading-relaxed text-[#334E6F]">{item.desc}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* 6 Core Modules */}
      <section id="fitur" className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-8">
          <p className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8]">Modul Lengkap</p>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F2440] mt-1">
            Seluruh kebutuhan administrasi dari awal semester hingga cetak rapor.
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <Card key={f.title} className="p-5 flex flex-col gap-3 hover:border-[#60A5FA] transition-colors">
                <div className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border ${f.iconCls}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-[#0F2440]">{f.title}</h3>
                  <p className="text-xs leading-relaxed text-[#334E6F]">{f.desc}</p>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      {/* 3-Step Workflow */}
      <section id="alur" className="border-y border-[#BFD2EA] bg-[#DCE7F5]">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-8">
            <p className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8]">Alur Mulai</p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F2440] mt-1">
              Siap dipakai mengajar dalam tiga langkah singkat.
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {[
              {
                step: '01',
                title: 'Masuk dengan Akun Google',
                desc: 'Satu klik tanpa formulir panjang. Akun Trial / Free langsung aktif tanpa kartu kredit.',
                icon: GoogleMark,
              },
              {
                step: '02',
                title: 'Atur Sekolah, Kelas & Kurikulum',
                desc: 'Pilih jenjang, preset Kurikulum Merdeka / K-13 / Kemenag, bobot nilai, lalu impor daftar siswa.',
                icon: Settings2,
              },
              {
                step: '03',
                title: 'Catat Harian & Cetak Kapan Saja',
                desc: 'Presensi, jurnal, nilai, dan laporan supervisi siap diunduh setiap saat dari laptop maupun ponsel.',
                icon: Printer,
              },
            ].map((s) => {
              const Icon = s.icon;
              return (
                <Card key={s.step} className="p-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-2xl font-bold text-[#1D4ED8]">{s.step}</span>
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#D5E5FA] text-[#1E40AF] border border-[#93B8EA]">
                      <Icon className="h-4 w-4" />
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#0F2440]">{s.title}</h3>
                  <p className="text-sm leading-relaxed text-[#334E6F]">{s.desc}</p>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Security & Privacy Band (Deep Navy) */}
      <section id="keamanan" className="bg-[#0F294A] text-[#F0F6FF]">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
            <div className="space-y-3 lg:col-span-5">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#FDE68A]">
                <ShieldCheck className="h-4 w-4" />
                Keamanan &amp; Kepemilikan Data
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight leading-snug">
                Privasi guru dan peserta didik tetap menjadi prioritas utama.
              </h2>
              <p className="text-sm leading-relaxed text-[#B4CAE6]">
                CatatAjar meminta izin Google seminimal mungkin dan menjaga agar data sekolah Anda tetap aman,
                terisolasi, serta mudah dicadangkan kapan saja.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
              {[
                {
                  icon: Lock,
                  title: 'Izin Minimal drive.file',
                  desc: 'Hanya mengelola folder CatatAjar Data. Tidak pernah membaca file pribadi lain di Google Drive Anda.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Data Terisolasi & Terenkripsi',
                  desc: 'Setiap akun guru terpisah penuh, token akses dienkripsi AES-256-GCM, dan API key AI disimpan lokal.',
                },
                {
                  icon: Users,
                  title: 'Analisis AI Tanpa Nama Siswa',
                  desc: 'Fitur analisis kelas dan saran remedial tidak mengirimkan nama atau NISN siswa ke penyedia AI.',
                },
                {
                  icon: Printer,
                  title: 'Bebas Ekspor Kapan Saja',
                  desc: 'Unduh seluruh catatan ke Excel, Word, PDF, atau cadangan JSON agar data selalu berada dalam kendali Anda.',
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.title}
                    className="rounded-xl border border-[#234878] bg-[#15355D] p-5 space-y-2"
                  >
                    <Icon className="h-4.5 w-4.5 text-[#FDE68A]" />
                    <h3 className="text-sm font-bold text-[#F0F6FF]">{card.title}</h3>
                    <p className="text-xs leading-relaxed text-[#B4CAE6]">{card.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section id="faq" className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8 space-y-6">
        <div className="text-center space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8]">Pertanyaan Umum</p>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F2440]">
            Hal yang sering ditanyakan guru
          </h2>
        </div>
        <div className="space-y-3">
          <Accordion title="Apakah CatatAjar bisa dipakai untuk K-13 atau Madrasah (Kemenag)?" defaultOpen>
            Ya. Anda dapat mengganti preset kurikulum kapan saja di menu Pengaturan antara <strong>Kurikulum Merdeka</strong>{' '}
            (CP/TP/ATP/KKTP/STS/SAS), <strong>K-13</strong> (KI/KD/Silabus/KKM/PTS/PAS), dan{' '}
            <strong>Kemenag</strong> (Madrasah).
          </Accordion>
          <Accordion title="Bagaimana jika sinyal internet di sekolah sedang putus?">
            Data aktif dicache secara lokal di perangkat Anda sehingga Anda tetap dapat membuka daftar siswa, presensi,
            dan mengisi nilai. Perubahan otomatis disinkronkan saat koneksi kembali stabil.
          </Accordion>
          <Accordion title="Apakah aman memberikan izin Google saat login?">
            Sangat aman. CatatAjar hanya meminta profil dasar dan izin terbatas{' '}
            <code className="font-mono text-xs">drive.file</code> untuk menyimpan foto jurnal, logo sekolah, dan arsip
            cetak di folder khusus aplikasi—bukan akses ke seluruh Google Drive pribadi Anda.
          </Accordion>
          <Accordion title="Apakah saya wajib mengisi API key AI untuk memakai CatatAjar?">
            Tidak wajib. Seluruh fitur inti (kelas, perangkat ajar, Prota/Promes, presensi, jurnal, bank soal, buku
            nilai, dan cetak PDF/DOCX/XLSX) tetap bekerja penuh tanpa AI. API key hanya diperlukan bila Anda ingin
            memakai tombol bantuan AI otomatis.
          </Accordion>
          <Accordion title="Apa bedanya Masuk dengan Google dan Demo Lokal?">
            <strong>Demo Lokal</strong> langsung membuka contoh data di browser Anda tanpa login untuk mencoba seluruh
            fitur. <strong>Masuk dengan Google</strong> menghubungkan akun pribadi Anda agar data tersinkronisasi
            antar-perangkat dan media tersimpan di Google Drive Anda.
          </Accordion>
        </div>
      </section>

      {/* Final CTA Banner */}
      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-[#1E406E] bg-[#14355E] p-8 sm:p-10 text-center space-y-5 shadow-md">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F0F6FF]">
            Siap merapikan administrasi mengajar semester ini?
          </h2>
          <p className="mx-auto max-w-xl text-sm text-[#B4CAE6] leading-relaxed">
            Mulai gunakan CatatAjar gratis dengan akun Google Anda, atau coba langsung seluruh fiturnya lewat mode Demo
            Lokal sekarang juga.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleGoogleClick}
              className="inline-flex h-12 items-center justify-center gap-2.5 rounded-xl bg-[#D97706] px-7 text-sm font-bold text-[#FEFCE8] hover:bg-[#B45309] transition-colors cursor-pointer"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F2F6FC]">
                <GoogleMark className="h-3.5 w-3.5" />
              </span>
              Mulai Gratis dengan Google
            </button>
            <Button size="md" variant="secondary" onClick={onEnterDemo} className="h-12 px-7 rounded-xl font-semibold">
              Masuk Demo Lokal
            </Button>
          </div>
        </div>
      </section>

      {/* Official Footer (OAuth verification links!) */}
      <footer className="border-t border-[#B2C8E4] bg-[#D6E4F7]">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8 text-xs text-[#334E6F]">
          <div className="flex items-center gap-2.5 font-semibold text-[#0F2440]">
            <BrandLogo size="sm" />
            <span>CatatAjar</span>
            <span className="font-normal text-[#4F6A8C]">· Administrasi Guru Mata Pelajaran</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <button type="button" onClick={() => onOpenLegal('privacy')} className="hover:text-[#1D4ED8] font-medium">
              Kebijakan Privasi
            </button>
            <button type="button" onClick={() => onOpenLegal('terms')} className="hover:text-[#1D4ED8] font-medium">
              Ketentuan Layanan
            </button>
            <span className="text-[#4F6A8C]">© {new Date().getFullYear()} CatatAjar</span>
          </div>
        </div>
      </footer>

      {/* Modal ketika VITE_WORKER_URL belum dihubungkan */}
      {showSetupModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2440]/55 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl border border-[#94B2D8] bg-[#F2F6FC] p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#0F2440]">Login Google Belum Dihubungkan</h3>
                <p className="text-xs text-[#4F6A8C] mt-0.5">
                  Backend Cloudflare Workers (<code className="font-mono">VITE_WORKER_URL</code>) belum aktif.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSetupModal(false)}
                className="rounded-md p-1 text-[#4F6A8C] hover:bg-[#DCE7F5]"
                aria-label="Tutup dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-sm leading-relaxed text-[#243D5C]">
              Setelah Anda men-deploy <code className="font-mono text-xs">backend/worker.js</code> dan mengatur{' '}
              <code className="font-mono text-xs">VITE_WORKER_URL</code>, tombol ini akan langsung membuka halaman login
              Google OAuth resmi. Untuk saat ini, silakan gunakan <strong>Demo Lokal</strong> untuk mencoba seluruh
              fitur CatatAjar.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setShowSetupModal(false)}>
                Tutup
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setShowSetupModal(false);
                  onEnterDemo();
                }}
              >
                Masuk Demo Lokal
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
