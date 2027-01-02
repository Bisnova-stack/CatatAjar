import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  ImagePlus,
  KeyRound,
  Loader2,
  LogOut,
  UserCheck,
} from 'lucide-react';
import { AppDatabase, Jenjang } from '../types/app';
import { testAIConnection } from '../services/aiService';
import { compressImageToDataUrl, getDefaultDurationJP } from '../utils/grades';
import { BrandLogo } from '../components/ui/BrandLogo';
import { Button, Card, Field, Input, Select, cn } from '../components/ui/primitives';

interface OnboardingPageProps {
  db: AppDatabase;
  googleEmail?: string;
  googleName?: string;
  onComplete: (nextSettings: AppDatabase['settings']) => void;
  onLogout: () => void;
  notify: (title: string, tone?: 'success' | 'error' | 'info') => void;
}

const JENJANG_OPTIONS: Jenjang[] = ['PAUD', 'SD/MI', 'SMP/MTs', 'SMA/MA', 'SMK/MAK'];
const GEMINI_KEY_URL = 'https://aistudio.google.com/apikey';
const DEFAULT_GEMINI_MODEL = 'gemini-helium';

const GEMINI_STEPS = [
  'Klik tombol "Buka Google AI Studio"',
  'Masuk dengan akun Google Anda',
  'Klik "Create API Key"',
  'Klik "Create key"',
  'Salin API Key yang muncul',
  'Tempel di kolom "Masukkan API Key" di bawah',
];

export const OnboardingPage: React.FC<OnboardingPageProps> = ({
  db,
  googleEmail,
  googleName,
  onComplete,
  onLogout,
  notify,
}) => {
  const initialProfile = db.settings.profile;
  const cleanInitialGuru =
    initialProfile.namaGuru && initialProfile.namaGuru !== 'Guru Mata Pelajaran'
      ? initialProfile.namaGuru
      : googleName || '';
  const cleanInitialSekolah =
    initialProfile.namaSekolah && initialProfile.namaSekolah !== 'Sekolah Anda'
      ? initialProfile.namaSekolah
      : '';

  // Identitas Guru
  const [namaGuru, setNamaGuru] = useState(cleanInitialGuru);
  const [nipGuru, setNipGuru] = useState(initialProfile.nipGuru || '');
  const [pangkatGuru, setPangkatGuru] = useState(initialProfile.pangkatGuru || '');
  const [emailGuru, setEmailGuru] = useState(initialProfile.emailGuru || googleEmail || '');

  // Identitas Sekolah
  const [namaSekolah, setNamaSekolah] = useState(cleanInitialSekolah);
  const [npsn, setNpsn] = useState(initialProfile.npsn || '');
  const [jenjang, setJenjang] = useState<Jenjang>(db.settings.jenjang || 'SMP/MTs');
  const [alamatSekolah, setAlamatSekolah] = useState(initialProfile.alamatSekolah || '');
  const [kota, setKota] = useState(initialProfile.kota === 'Jakarta' && !cleanInitialSekolah ? '' : initialProfile.kota || '');
  const [tahunAjaran, setTahunAjaran] = useState(initialProfile.tahunAjaran || '2026/2027');
  const [semester, setSemester] = useState<'Ganjil' | 'Genap'>(initialProfile.semester || 'Ganjil');
  const [namaKepalaSekolah, setNamaKepalaSekolah] = useState(initialProfile.namaKepalaSekolah || '');
  const [nipKepalaSekolah, setNipKepalaSekolah] = useState(initialProfile.nipKepalaSekolah || '');
  const [logoDataUrl, setLogoDataUrl] = useState(initialProfile.logoDataUrl || '');

  // Pemasangan API Key Gemini
  const [apiKey, setApiKey] = useState(db.settings.ai.provider === 'gemini' ? db.settings.ai.apiKey || '' : '');
  const [showKey, setShowKey] = useState(false);
  const [testingAI, setTestingAI] = useState(false);
  const [testStatus, setTestStatus] = useState<'idle' | 'ok' | 'error'>(
    db.settings.ai.provider === 'gemini' && db.settings.ai.apiKey.trim() ? db.settings.ai.lastTestStatus : 'idle',
  );
  const [testDetail, setTestDetail] = useState(
    db.settings.ai.provider === 'gemini' && db.settings.ai.apiKey.trim() ? db.settings.ai.lastTestMessage : '',
  );
  const [testedAt, setTestedAt] = useState<string | null>(db.settings.ai.lastTestedAt || null);

  // Form validation
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 320, 0.82);
      setLogoDataUrl(dataUrl);
      notify('Logo sekolah berhasil dimuat.', 'success');
    } catch {
      notify('Gagal memproses gambar logo sekolah.', 'error');
    }
  };

  const handleConnectGemini = async () => {
    const trimmed = apiKey.trim();
    if (!trimmed) {
      setTestStatus('error');
      setTestDetail('Silakan tempel API Key Gemini terlebih dahulu.');
      return;
    }

    setTestingAI(true);
    setTestStatus('idle');
    setTestDetail('');
    const result = await testAIConnection({
      provider: 'gemini',
      model: DEFAULT_GEMINI_MODEL,
      apiKey: trimmed,
      lastTestedAt: null,
      lastTestStatus: 'idle',
      lastTestMessage: '',
    });
    setTestingAI(false);
    setTestedAt(new Date().toISOString());

    if (result.ok) {
      setTestStatus('ok');
      setTestDetail(result.message);
      setFormError(null);
      notify('Berhasil terhubung!', 'success');
    } else {
      setTestStatus('error');
      setTestDetail(result.message);
      notify('Koneksi API Key Gemini belum berhasil.', 'error');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanGuru = namaGuru.trim();
    const cleanSekolah = namaSekolah.trim();

    if (!cleanGuru) {
      setFormError('Nama lengkap guru wajib diisi.');
      return;
    }
    if (!cleanSekolah) {
      setFormError('Nama sekolah / madrasah wajib diisi.');
      return;
    }

    const trimmedKey = apiKey.trim();
    if (trimmedKey && testStatus !== 'ok') {
      setFormError('Klik tombol "Hubungkan" untuk memverifikasi API Key, atau kosongkan kolom jika ingin mengatur Asisten AI nanti.');
      const inputEl = document.getElementById('onboarding-gemini-key');
      inputEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      inputEl?.focus();
      return;
    }

    setFormError(null);
    setSubmitting(true);
    const nextSettings: AppDatabase['settings'] = {
      ...db.settings,
      jenjang,
      profile: {
        ...db.settings.profile,
        namaGuru: cleanGuru,
        nipGuru: nipGuru.trim(),
        pangkatGuru: pangkatGuru.trim(),
        emailGuru: emailGuru.trim() || googleEmail || '',
        namaSekolah: cleanSekolah,
        npsn: npsn.trim(),
        alamatSekolah: alamatSekolah.trim(),
        kota: kota.trim() || 'Kota',
        tahunAjaran: tahunAjaran.trim() || '2026/2027',
        semester,
        namaKepalaSekolah: namaKepalaSekolah.trim(),
        nipKepalaSekolah: nipKepalaSekolah.trim(),
        durasiJP: db.settings.profile.durasiJP || getDefaultDurationJP(jenjang),
        logoDataUrl,
      },
      ai: {
        provider: 'gemini',
        model: DEFAULT_GEMINI_MODEL,
        apiKey: trimmedKey,
        lastTestedAt: testedAt,
        lastTestStatus: trimmedKey ? testStatus : 'idle',
        lastTestMessage: trimmedKey ? testDetail : '',
      },
      onboardingCompleted: true,
      lastSyncedAt: new Date().toISOString(),
    };

    onComplete(nextSettings);
  };

  return (
    <div className="min-h-screen bg-[#CFDCEF] text-[#0F2440] flex flex-col">
      {/* Clean Header */}
      <header className="sticky top-0 z-30 border-b border-[#B2C8E4] bg-[#D6E4F7]/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5 text-[17px] font-bold tracking-tight text-[#0F2440]">
            <BrandLogo size="md" />
            <span>CatatAjar</span>
          </div>
          <div className="flex items-center gap-3 min-w-0">
            {googleEmail ? (
              <span className="hidden sm:inline text-xs font-medium text-[#334E6F] truncate max-w-[220px]">
                {googleEmail}
              </span>
            ) : null}
            <Button size="sm" variant="secondary" onClick={onLogout}>
              <LogOut className="h-3.5 w-3.5" />
              Keluar
            </Button>
          </div>
        </div>
      </header>

      {/* Main Onboarding Form */}
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Welcome Intro */}
          <div className="rounded-2xl border border-[#1E406E] bg-[#0F294A] px-6 py-6 sm:px-8 text-[#F0F6FF] shadow-md">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#FDE68A]">
              Pendaftaran Akun Baru · Langkah Awal
            </p>
            <h1 className="mt-1.5 text-2xl sm:text-[28px] font-bold tracking-tight">
              Lengkapi Identitas Guru &amp; Sekolah
            </h1>
            <p className="mt-1.5 text-sm text-[#B4CAE6] max-w-2xl leading-relaxed">
              Isi identitas guru dan sekolah untuk kop dokumen resmi. Pengaturan Asisten AI bersifat opsional dan dapat
              Anda aktifkan kapan saja dari menu Pengaturan.
            </p>
          </div>

          {formError ? (
            <div
              role="alert"
              className="flex items-center gap-2.5 rounded-xl border border-[#EEA4A0] bg-[#FADAD8] px-4 py-3 text-sm font-medium text-[#8B1E1E]"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          ) : null}

          {/* Bagian 1: Identitas Guru */}
          <Card className="p-5 sm:p-6 space-y-5">
            <div className="flex items-start gap-3 border-b border-[#D3E1F4] pb-3.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#D5E5FA] text-[#1D4ED8] border border-[#93B8EA]">
                <UserCheck className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#0F2440]">1. Identitas Guru</h2>
                <p className="text-xs text-[#4F6A8C]">Digunakan pada profil akun dan blok tanda tangan dokumen cetak.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Nama Lengkap Guru" required>
                <Input
                  value={namaGuru}
                  onChange={(e) => {
                    setNamaGuru(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="Contoh: Budi Santoso, S.Pd."
                  required
                />
              </Field>
              <Field label="NIP / NUPTK" hint="Opsional">
                <Input
                  value={nipGuru}
                  onChange={(e) => setNipGuru(e.target.value)}
                  placeholder="19850101 201001 1 001"
                />
              </Field>
              <Field label="Pangkat / Golongan" hint="Opsional">
                <Input
                  value={pangkatGuru}
                  onChange={(e) => setPangkatGuru(e.target.value)}
                  placeholder="Contoh: Penata Muda / III.a"
                />
              </Field>
              <Field label="Email Akun Google">
                <Input
                  type="email"
                  value={emailGuru}
                  onChange={(e) => setEmailGuru(e.target.value)}
                  placeholder="nama@gmail.com"
                />
              </Field>
            </div>
          </Card>

          {/* Bagian 2: Identitas Sekolah */}
          <Card className="p-5 sm:p-6 space-y-5">
            <div className="flex items-start gap-3 border-b border-[#D3E1F4] pb-3.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#D5E5FA] text-[#1D4ED8] border border-[#93B8EA]">
                <Building2 className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#0F2440]">2. Identitas Sekolah</h2>
                <p className="text-xs text-[#4F6A8C]">Digunakan untuk kop surat, titimangsa, dan pengaturan jenjang awal.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Nama Sekolah / Madrasah" required className="sm:col-span-2">
                <Input
                  value={namaSekolah}
                  onChange={(e) => {
                    setNamaSekolah(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="Contoh: SD Negeri 1 Sukoreno"
                  required
                />
              </Field>
              <Field label="Jenjang Pendidikan">
                <Select value={jenjang} onChange={(e) => setJenjang(e.target.value as Jenjang)}>
                  {JENJANG_OPTIONS.map((j) => (
                    <option key={j} value={j}>
                      {j}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="NPSN" hint="Opsional">
                <Input
                  value={npsn}
                  onChange={(e) => setNpsn(e.target.value)}
                  placeholder="20512345"
                />
              </Field>
              <Field label="Alamat Sekolah" hint="Opsional" className="sm:col-span-2">
                <Input
                  value={alamatSekolah}
                  onChange={(e) => setAlamatSekolah(e.target.value)}
                  placeholder="Jl. Pendidikan No. 10, Kecamatan..."
                />
              </Field>
              <Field label="Kota / Kabupaten (Titimangsa)" hint="Opsional">
                <Input
                  value={kota}
                  onChange={(e) => setKota(e.target.value)}
                  placeholder="Contoh: Jember"
                />
              </Field>
              <Field label="Tahun Ajaran & Semester">
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    value={tahunAjaran}
                    onChange={(e) => setTahunAjaran(e.target.value)}
                    placeholder="2026/2027"
                  />
                  <Select value={semester} onChange={(e) => setSemester(e.target.value as 'Ganjil' | 'Genap')}>
                    <option value="Ganjil">Ganjil</option>
                    <option value="Genap">Genap</option>
                  </Select>
                </div>
              </Field>
              <Field label="Nama Kepala Sekolah" hint="Opsional">
                <Input
                  value={namaKepalaSekolah}
                  onChange={(e) => setNamaKepalaSekolah(e.target.value)}
                  placeholder="Contoh: Drs. H. Ahmad Fauzi, M.Pd."
                />
              </Field>
              <Field label="NIP Kepala Sekolah" hint="Opsional">
                <Input
                  value={nipKepalaSekolah}
                  onChange={(e) => setNipKepalaSekolah(e.target.value)}
                  placeholder="19680821 199512 1 001"
                />
              </Field>
            </div>

            <div className="pt-1 space-y-2">
              <span className="block text-xs font-medium text-[#243D5C]">Logo Sekolah (Opsional)</span>
              <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
              <div className="flex flex-wrap items-center gap-3">
                {logoDataUrl ? (
                  <img
                    src={logoDataUrl}
                    alt="Pratinjau logo sekolah"
                    className="h-11 w-11 rounded-lg border border-[#94B2D8] bg-[#EBF2FB] object-contain p-1"
                  />
                ) : null}
                <Button size="sm" variant="secondary" onClick={() => logoInputRef.current?.click()}>
                  <ImagePlus className="h-3.5 w-3.5" />
                  {logoDataUrl ? 'Ganti Logo' : 'Unggah Logo'}
                </Button>
                {logoDataUrl ? (
                  <Button size="sm" variant="ghost" onClick={() => setLogoDataUrl('')}>
                    Hapus
                  </Button>
                ) : null}
              </div>
            </div>
          </Card>

          {/* Bagian 3: Pemasangan API Key Gemini */}
          <Card className="p-5 sm:p-6 space-y-5">
            <div className="flex items-start gap-3 border-b border-[#D3E1F4] pb-3.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FDECC8] text-[#8A4B08] border border-[#F2CA7E]">
                <KeyRound className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[#0F2440]">3. Hubungkan Asisten AI (Google Gemini)</h2>
                  <span className="rounded-md border border-[#93B8EA] bg-[#D5E5FA] px-2 py-0.5 text-[11px] font-semibold text-[#133C8A]">
                    Opsional · Bisa diatur nanti
                  </span>
                </div>
                <p className="text-xs text-[#4F6A8C] mt-0.5">
                  Seluruh fitur inti tetap berjalan penuh tanpa AI. Isi hanya jika Anda ingin memakai bantuan penyusunan draf otomatis. Kunci disimpan aman di perangkat Anda sendiri.
                </p>
              </div>
            </div>

            {/* Step-by-step Guide Box */}
            <div className="rounded-xl border border-[#93B8EA] bg-[#DCE7F5]/80 p-4 sm:p-5 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-[#133C8A]">
                    Cara Mendapatkan API Key Gemini
                  </p>
                  <p className="text-xs text-[#334E6F] mt-0.5">
                    Ikuti langkah singkat berikut (kurang dari 1 menit):
                  </p>
                </div>
                <a
                  href={GEMINI_KEY_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-[#F0F6FF] shadow-xs hover:bg-[#1E40AF] transition-colors shrink-0"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Buka Google AI Studio
                </a>
              </div>

              <ol className="flex flex-wrap items-center gap-x-2 gap-y-2 text-xs text-[#0F2440]">
                {GEMINI_STEPS.map((step, idx) => (
                  <React.Fragment key={step}>
                    <li className="inline-flex items-center gap-1.5 rounded-lg border border-[#B2C8E4] bg-[#F2F6FC] px-2.5 py-1.5 font-medium">
                      <span className="inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] text-[10px] font-bold text-[#F0F6FF]">
                        {idx + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                    {idx < GEMINI_STEPS.length - 1 ? (
                      <span aria-hidden="true" className="text-[#4F6A8C] font-bold select-none">
                        ➜
                      </span>
                    ) : null}
                  </React.Fragment>
                ))}
              </ol>
            </div>

            {/* Input API Key + Button Hubungkan */}
            <div className="space-y-2">
              <label htmlFor="onboarding-gemini-key" className="block text-xs font-semibold text-[#243D5C]">
                Masukkan API Key <span className="font-normal text-[#4F6A8C]">(Opsional)</span>
              </label>
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <div className="relative flex-1 min-w-0">
                  <Input
                    id="onboarding-gemini-key"
                    type={showKey ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(e) => {
                      setApiKey(e.target.value);
                      if (testStatus !== 'idle') {
                        setTestStatus('idle');
                        setTestDetail('');
                      }
                      if (formError) setFormError(null);
                    }}
                    placeholder="Kosongkan jika ingin diatur nanti (AIza...)"
                    autoComplete="off"
                    className="pr-10 font-mono text-xs sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((prev) => !prev)}
                    aria-label={showKey ? 'Sembunyikan API Key' : 'Tampilkan API Key'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#4F6A8C] hover:bg-[#DCE7F5] hover:text-[#0F2440]"
                  >
                    {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                <Button
                  type="button"
                  variant="primary"
                  onClick={handleConnectGemini}
                  disabled={testingAI || !apiKey.trim()}
                  className="sm:w-auto w-full min-h-[40px] px-5 font-semibold"
                >
                  {testingAI ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Menghubungkan...
                    </>
                  ) : (
                    'Hubungkan'
                  )}
                </Button>
              </div>

              {/* Connection Test Feedback */}
              {testStatus === 'ok' ? (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-lg border border-[#86D9B1] bg-[#D1F2E1] px-3.5 py-2.5 text-sm text-[#0E5A36]"
                >
                  <CheckCircle2 className="h-4.5 w-4.5 shrink-0 mt-0.5 text-[#0E8A55]" />
                  <div>
                    <p className="font-bold">Berhasil terhubung!</p>
                    {testDetail ? <p className="text-xs text-[#0E5A36]/85 mt-0.5">{testDetail}</p> : null}
                  </div>
                </div>
              ) : testStatus === 'error' ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-[#EEA4A0] bg-[#FADAD8] px-3.5 py-2.5 text-sm text-[#8B1E1E]"
                >
                  <AlertCircle className="h-4.5 w-4.5 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Gagal terhubung</p>
                    <p className="text-xs mt-0.5 break-words">{testDetail}</p>
                  </div>
                </div>
              ) : apiKey.trim() ? (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-[#8A4B08]">
                  <span>
                    Klik tombol <strong>Hubungkan</strong> hingga muncul keterangan <strong>&quot;Berhasil terhubung!&quot;</strong>, atau kosongkan untuk melewati.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setApiKey('');
                      setTestStatus('idle');
                      setTestDetail('');
                      setFormError(null);
                    }}
                    className="font-semibold text-[#1D4ED8] hover:underline"
                  >
                    Kosongkan &amp; atur nanti
                  </button>
                </div>
              ) : (
                <p className="text-[11px] text-[#4F6A8C]">
                  Anda dapat langsung masuk ke Dashboard tanpa mengisi API Key, lalu menghubungkannya kapan saja di menu <strong>Pengaturan → Asisten AI</strong>.
                </p>
              )}
            </div>
          </Card>

          {/* Bottom Submit Bar */}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-[#BFD2EA] bg-[#DCE7F5] px-5 py-4">
            <p className="text-xs text-[#334E6F]">
              {testStatus === 'ok' && apiKey.trim()
                ? 'Asisten AI sudah terhubung. Seluruh data dapat diubah kapan saja di menu Pengaturan.'
                : 'Cukup lengkapi nama guru dan nama sekolah untuk mulai menggunakan CatatAjar.'}
            </p>
            <button
              type="submit"
              disabled={submitting}
              className={cn(
                'inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#D97706] px-6 text-sm font-bold text-[#FEFCE8] shadow-sm hover:bg-[#B45309] transition-colors shrink-0 disabled:opacity-60',
              )}
            >
              <span>Simpan &amp; Masuk ke Dashboard</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>
      </main>
    </div>
  );
};
