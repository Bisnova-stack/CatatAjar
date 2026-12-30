import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpenCheck,
  CheckCircle2,
  Cloud,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  RotateCcw,
  Sparkles,
  Upload,
  UserCheck,
} from 'lucide-react';
import {
  AIProviderId,
  AI_PROVIDER_MODELS,
  AppDatabase,
  CURRICULUM_PRESETS,
  CurriculumLabels,
  CurriculumPresetId,
  GradeScaleMode,
  Jenjang,
} from '../types/app';
import { testAIConnection } from '../services/aiService';
import {
  exportDatabaseJson,
  getByteSizeLabel,
  importDatabaseJson,
} from '../services/storageService';
import { createEmptyDatabase, createSampleDatabase } from '../services/seedData';
import { compressImageToDataUrl, formatTanggalID, getDefaultDurationJP, getMerdekaWeights } from '../utils/grades';
import {
  Accordion,
  Button,
  Card,
  ConfirmBar,
  Field,
  Input,
  Select,
  StatusBadge,
  cn,
} from '../components/ui/primitives';

export interface CloudStorageStatus {
  connected: boolean;
  email?: string;
  plan?: string;
  mediaFolderReady?: boolean;
}

interface SettingsViewProps {
  db: AppDatabase;
  initialTab?: string;
  cloudStatus?: CloudStorageStatus;
  onUpdate: (updater: (prev: AppDatabase) => AppDatabase) => void;
  onReplaceDb: (next: AppDatabase) => void;
  notify: (title: string, tone?: 'success' | 'error' | 'info') => void;
}

const JENJANG_OPTIONS: Jenjang[] = ['PAUD', 'SD/MI', 'SMP/MTs', 'SMA/MA', 'SMK/MAK'];

const VERTICAL_TABS: Array<{ id: string; label: string; desc: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'identitas', label: 'Profil & Sekolah', desc: 'Identitas guru, kop & tanda tangan', icon: UserCheck },
  { id: 'kurikulum', label: 'Kurikulum & Penilaian', desc: 'Preset istilah, KKTP & bobot', icon: BookOpenCheck },
  { id: 'ai', label: 'Integrasi AI (BYOK)', desc: 'Provider, model & API key', icon: Sparkles },
  { id: 'penyimpanan', label: 'Penyimpanan & Cloud', desc: 'Turso, Google Drive & cadangan', icon: Cloud },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  db,
  initialTab,
  cloudStatus,
  onUpdate,
  onReplaceDb,
  notify,
}) => {
  const [tab, setTab] = useState<string>(initialTab === 'byos' ? 'penyimpanan' : initialTab || 'identitas');
  const [showKey, setShowKey] = useState(false);
  const [testingAI, setTestingAI] = useState(false);
  const [confirmReset, setConfirmReset] = useState<'empty' | 'sample' | null>(null);
  const [confirmDeleteLogo, setConfirmDeleteLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialTab) setTab(initialTab === 'byos' ? 'penyimpanan' : initialTab);
  }, [initialTab]);

  const s = db.settings;
  const isMerdeka = s.curriculumPreset === 'merdeka' || s.curriculumPreset === 'kemenag';
  const merdekaWeights = getMerdekaWeights(s.weights);
  const weightSum = isMerdeka
    ? merdekaWeights.total
    : s.weights.tugas + s.weights.praktik + s.weights.formatif + s.weights.sumatif;
  const providerMeta = AI_PROVIDER_MODELS[s.ai.provider];
  const aiConnected = s.ai.lastTestStatus === 'ok' && Boolean(s.ai.apiKey.trim());
  const cloudConnected = Boolean(cloudStatus?.connected);

  const applyPreset = (preset: Exclude<CurriculumPresetId, 'custom'>) => {
    const isNextMerdeka = preset === 'merdeka' || preset === 'kemenag';
    onUpdate((prev) => {
      const currentWeights = prev.settings.weights;
      const mw = getMerdekaWeights(currentWeights);
      const nextWeights = isNextMerdeka
        ? {
            ...currentWeights,
            formatif: 0,
            sumatifTp: mw.sumatifTp,
            sts: mw.sts,
            sas: mw.sas,
          }
        : currentWeights;
      return {
        ...prev,
        settings: {
          ...prev.settings,
          curriculumPreset: preset,
          labels: { ...CURRICULUM_PRESETS[preset].labels },
          weights: nextWeights,
        },
      };
    });
    notify(`Istilah dan pembobotan disesuaikan ke ${CURRICULUM_PRESETS[preset].name}.`, 'success');
  };

  const updateLabel = (key: keyof CurriculumLabels, value: string) => {
    onUpdate((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        curriculumPreset: 'custom',
        labels: { ...prev.settings.labels, [key]: value },
      },
    }));
  };

  const updateWeight = (
    key: 'tugas' | 'praktik' | 'formatif' | 'sumatif' | 'sumatifTp' | 'sts' | 'sas',
    raw: string,
  ) => {
    const val = Math.max(0, Math.min(100, Number(raw) || 0));
    onUpdate((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        weights: { ...prev.settings.weights, [key]: val },
      },
    }));
  };

  const updateProfile = (patch: Partial<AppDatabase['settings']['profile']>) => {
    onUpdate((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        profile: { ...prev.settings.profile, ...patch },
      },
    }));
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 320, 0.82);
      updateProfile({ logoDataUrl: dataUrl });
      notify('Logo sekolah diperbarui.', 'success');
    } catch {
      notify('Gagal memproses gambar logo.', 'error');
    }
  };

  const handleTestAI = async () => {
    setTestingAI(true);
    const res = await testAIConnection(s.ai);
    setTestingAI(false);
    onUpdate((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ai: {
          ...prev.settings.ai,
          lastTestedAt: new Date().toISOString(),
          lastTestStatus: res.ok ? 'ok' : 'error',
          lastTestMessage: res.message,
        },
      },
    }));
    notify(res.message, res.ok ? 'success' : 'error');
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const next = await importDatabaseJson(file);
      onReplaceDb(next);
      notify('Data cadangan JSON berhasil dipulihkan.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal membaca berkas cadangan.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#0F2440]">Pengaturan</h1>
        <p className="mt-1 text-sm text-[#4F6A8C]">
          Kelola identitas sekolah, preset kurikulum, integrasi AI (BYOK), serta penyimpanan cloud dan cadangan data.
        </p>
      </div>

      {/* Vertical left tab nav + right max-w-2xl form panel */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <nav aria-label="Kategori pengaturan" className="lg:col-span-4 xl:col-span-3 space-y-1">
          {VERTICAL_TABS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  'flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left',
                  active
                    ? 'bg-[#F2F6FC] border-[#93B8EA] shadow-2xs text-[#1E40AF]'
                    : 'bg-transparent border-transparent text-[#334E6F] hover:bg-[#F2F6FC]/80 hover:border-[#BFD2EA]/80 hover:text-[#0F2440]',
                )}
              >
                <div
                  className={cn(
                    'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                    active ? 'bg-[#D5E5FA] text-[#1D4ED8]' : 'bg-[#D3E1F4] text-[#4F6A8C]',
                  )}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className={cn('text-sm font-semibold truncate', active ? 'text-[#1E40AF]' : 'text-[#183153]')}>
                    {item.label}
                  </p>
                  <p className="text-[11px] text-[#4F6A8C] mt-0.5 truncate">{item.desc}</p>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="lg:col-span-8 xl:col-span-9 max-w-2xl space-y-5">
          {/* Tab 1: Profil & Sekolah */}
          {tab === 'identitas' ? (
            <>
              <Card className="p-6 space-y-4">
                <h2 className="text-sm font-semibold text-[#0F2440] border-b border-[#D3E1F4] pb-3">
                  Profil Guru &amp; Data Sekolah
                </h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="Nama Guru">
                    <Input value={s.profile.namaGuru} onChange={(e) => updateProfile({ namaGuru: e.target.value })} />
                  </Field>
                  <Field label="NIP / NUPTK">
                    <Input value={s.profile.nipGuru} onChange={(e) => updateProfile({ nipGuru: e.target.value })} />
                  </Field>
                  <Field label="Pangkat / Golongan Guru (Opsional)">
                    <Input
                      value={s.profile.pangkatGuru || ''}
                      onChange={(e) => updateProfile({ pangkatGuru: e.target.value })}
                      placeholder="Misal: Penata Muda Tk. I / III.b"
                    />
                  </Field>
                  <Field label="Email Guru">
                    <Input value={s.profile.emailGuru} onChange={(e) => updateProfile({ emailGuru: e.target.value })} />
                  </Field>
                  <Field label="Nama Sekolah / Madrasah">
                    <Input value={s.profile.namaSekolah} onChange={(e) => updateProfile({ namaSekolah: e.target.value })} />
                  </Field>
                  <Field label="NPSN">
                    <Input value={s.profile.npsn} onChange={(e) => updateProfile({ npsn: e.target.value })} />
                  </Field>
                  <Field label="Alamat Sekolah" className="sm:col-span-2">
                    <Input value={s.profile.alamatSekolah} onChange={(e) => updateProfile({ alamatSekolah: e.target.value })} />
                  </Field>
                  <Field label="Kota / Kabupaten (titimangsa)" className="sm:col-span-2">
                    <Input value={s.profile.kota} onChange={(e) => updateProfile({ kota: e.target.value })} />
                  </Field>
                  <Field label="Nama Kepala Sekolah">
                    <Input value={s.profile.namaKepalaSekolah} onChange={(e) => updateProfile({ namaKepalaSekolah: e.target.value })} />
                  </Field>
                  <Field label="NIP Kepala Sekolah">
                    <Input value={s.profile.nipKepalaSekolah} onChange={(e) => updateProfile({ nipKepalaSekolah: e.target.value })} />
                  </Field>
                  <Field label="Pangkat / Golongan Kepsek (Opsional)" className="sm:col-span-2">
                    <Input
                      value={s.profile.pangkatKepalaSekolah || ''}
                      onChange={(e) => updateProfile({ pangkatKepalaSekolah: e.target.value })}
                      placeholder="Misal: Pembina / IV.a"
                    />
                  </Field>
                </div>

                <div className="pt-2 space-y-2">
                  <span className="block text-xs font-medium text-[#243D5C]">Logo Sekolah / Instansi</span>
                  <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
                  <div className="flex items-center gap-3">
                    <Button size="sm" variant="secondary" onClick={() => logoInputRef.current?.click()}>
                      <ImagePlus className="h-3.5 w-3.5" />
                      {s.profile.logoDataUrl ? 'Ganti Logo' : 'Unggah Logo'}
                    </Button>
                    {s.profile.logoDataUrl ? (
                      <Button size="sm" variant="ghost" onClick={() => setConfirmDeleteLogo(true)}>
                        Hapus
                      </Button>
                    ) : null}
                  </div>
                  {confirmDeleteLogo ? (
                    <ConfirmBar
                      title="Hapus Logo Sekolah"
                      message="Hapus logo sekolah dari kop dokumen resmi?"
                      onCancel={() => setConfirmDeleteLogo(false)}
                      onConfirm={() => {
                        updateProfile({ logoDataUrl: '' });
                        setConfirmDeleteLogo(false);
                        notify('Logo sekolah dihapus.', 'info');
                      }}
                    />
                  ) : null}
                </div>
              </Card>

              <Card className="p-6 space-y-3">
                <h2 className="text-xs font-semibold text-[#4F6A8C]">Pratinjau Kop &amp; Lembar Pengesahan Cetak</h2>
                <div className="rounded-lg border border-[#94B2D8] p-4 bg-[#C5D6EB]">
                <div className="rounded-md border border-[#94B2D8] p-4 text-[#0F2440] space-y-5 bg-[#FDFDFB] shadow-2xs">
                  <div className="flex items-center gap-3 border-b-2 border-[#0F2440] pb-3">
                    {s.profile.logoDataUrl ? (
                      <img src={s.profile.logoDataUrl} alt="Logo sekolah" className="h-12 w-12 object-contain shrink-0" />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded border border-[#94B2D8] bg-[#F2F6FC] text-[10px] text-[#647E9E]">
                        LOGO
                      </div>
                    )}
                    <div className="flex-1 text-center min-w-0">
                      <p className="text-sm font-bold uppercase tracking-wide truncate">
                        {s.profile.namaSekolah || 'NAMA SEKOLAH'}
                      </p>
                      <p className="text-[11px] text-[#334E6F] truncate">
                        {s.profile.alamatSekolah || 'Alamat sekolah'}
                        {s.profile.kota ? `, ${s.profile.kota}` : ''}
                      </p>
                      <p className="text-[10px] text-[#4F6A8C]">
                        TA {s.profile.tahunAjaran} · Semester {s.profile.semester}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4 text-[11px] pt-2">
                    <div>
                      <p>Mengetahui,</p>
                      <p>Kepala Sekolah</p>
                      <div className="h-9" />
                      <p className="font-semibold">{s.profile.namaKepalaSekolah || '________________'}</p>
                      <p className="text-[#4F6A8C] font-mono text-[10px]">NIP. {s.profile.nipKepalaSekolah || '-'}</p>
                    </div>
                    <div>
                      <p>
                        {s.profile.kota || 'Kota'}, {formatTanggalID(new Date().toISOString().slice(0, 10))}
                      </p>
                      <p>Guru Mata Pelajaran</p>
                      <div className="h-9" />
                      <p className="font-semibold">{s.profile.namaGuru || '________________'}</p>
                      <p className="text-[#4F6A8C] font-mono text-[10px]">NIP. {s.profile.nipGuru || '-'}</p>
                    </div>
                  </div>
                </div>
                </div>
              </Card>
            </>
          ) : null}

          {/* Tab 2: Kurikulum & Penilaian */}
          {tab === 'kurikulum' ? (
            <Card className="p-6 space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Jenjang Pendidikan">
                  <Select
                    value={s.jenjang}
                    onChange={(e) =>
                      onUpdate((prev) => ({
                        ...prev,
                        settings: { ...prev.settings, jenjang: e.target.value as Jenjang },
                      }))
                    }
                  >
                    {JENJANG_OPTIONS.map((j) => (
                      <option key={j} value={j}>
                        {j}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Durasi 1 JP (Menit)" hint={`Standar ${s.jenjang}: ${getDefaultDurationJP(s.jenjang)} menit`}>
                  <Input
                    type="number"
                    min={20}
                    max={90}
                    value={s.profile.durasiJP ?? getDefaultDurationJP(s.jenjang)}
                    onChange={(e) =>
                      updateProfile({ durasiJP: Math.max(20, Math.min(90, Number(e.target.value) || getDefaultDurationJP(s.jenjang))) })
                    }
                  />
                </Field>
                <Field label="Tahun Ajaran & Semester Aktif" className="sm:col-span-2">
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      value={s.profile.tahunAjaran}
                      onChange={(e) => updateProfile({ tahunAjaran: e.target.value })}
                      placeholder="2026/2027"
                    />
                    <Select
                      value={s.profile.semester}
                      onChange={(e) => updateProfile({ semester: e.target.value as 'Ganjil' | 'Genap' })}
                    >
                      <option value="Ganjil">Ganjil</option>
                      <option value="Genap">Genap</option>
                    </Select>
                  </div>
                </Field>
              </div>

              <div className="space-y-2.5">
                <span className="block text-xs font-medium text-[#243D5C]">Preset Kurikulum</span>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {(['merdeka', 'k13', 'kemenag'] as const).map((presetId) => {
                    const p = CURRICULUM_PRESETS[presetId];
                    const active = s.curriculumPreset === presetId;
                    return (
                      <button
                        key={presetId}
                        type="button"
                        onClick={() => applyPreset(presetId)}
                        className={cn(
                          'rounded-lg border p-3.5 text-left',
                          active
                            ? 'border-[#1D4ED8] bg-[#D5E5FA]/70'
                            : 'border-[#BFD2EA] bg-[#F2F6FC] hover:bg-[#DCE7F5]',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#0F2440]">{p.name}</span>
                          {active ? <CheckCircle2 className="h-4 w-4 text-[#1D4ED8] shrink-0" /> : null}
                        </div>
                        <p className="mt-1 text-[11px] text-[#4F6A8C] leading-snug">{p.description}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-[#BFD2EA] pt-5 space-y-4">
                <h2 className="text-sm font-semibold text-[#0F2440]">Standar Ketuntasan &amp; Bobot Nilai</h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label={`Nilai ${s.labels.ketuntasan} Default`}>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      value={s.kktp}
                      onChange={(e) =>
                        onUpdate((prev) => ({
                          ...prev,
                          settings: { ...prev.settings, kktp: Math.max(0, Math.min(100, Number(e.target.value) || 0)) },
                        }))
                      }
                    />
                  </Field>
                  <Field label="Skala Tampilan Nilai Akhir">
                    <Select
                      value={s.scaleMode}
                      onChange={(e) =>
                        onUpdate((prev) => ({
                          ...prev,
                          settings: { ...prev.settings, scaleMode: e.target.value as GradeScaleMode },
                        }))
                      }
                    >
                      {s.curriculumPreset === 'k13' ? (
                        <>
                          <option value="keduanya">Angka &amp; Predikat (mis. 85 (B))</option>
                          <option value="angka">Angka 0–100</option>
                          <option value="predikat">Predikat huruf (A / B / C / D)</option>
                        </>
                      ) : (
                        <>
                          <option value="keduanya">Angka &amp; Kategori Capaian (mis. 85 (Baik))</option>
                          <option value="angka">Angka 0–100</option>
                          <option value="predikat">Kategori Capaian (Sangat Baik / Baik / Cukup / Perlu Bimbingan)</option>
                        </>
                      )}
                    </Select>
                  </Field>
                </div>

                {isMerdeka ? (
                  <>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <Field label={`Sumatif ${s.labels.tujuan} (%)`}>
                        <Input
                          type="number"
                          min={0}
                          max={100}
                          value={merdekaWeights.sumatifTp}
                          onChange={(e) => updateWeight('sumatifTp', e.target.value)}
                        />
                      </Field>
                      <Field label={`${s.labels.ujianTengah} (%)`}>
                        <Input
                          type="number"
                          min={0}
                          max={100}
                          value={merdekaWeights.sts}
                          onChange={(e) => updateWeight('sts', e.target.value)}
                        />
                      </Field>
                      <Field label={`${s.labels.ujianAkhir} (%)`}>
                        <Input
                          type="number"
                          min={0}
                          max={100}
                          value={merdekaWeights.sas}
                          onChange={(e) => updateWeight('sas', e.target.value)}
                        />
                      </Field>
                      <Field label={`${s.labels.ulanganHarian} (%)`} hint="Umpan balik">
                        <Input type="number" value={0} disabled className="bg-[#D3E1F4] text-[#4F6A8C] cursor-not-allowed" />
                      </Field>
                    </div>
                    <p className="text-xs text-[#4F6A8C]">
                      Sesuai Kurikulum Merdeka, Nilai Rapor dihitung dari bobot rata-rata Sumatif {s.labels.tujuan},{' '}
                      {s.labels.ujianTengah}, dan {s.labels.ujianAkhir}. {s.labels.ulanganHarian} khusus umpan balik
                      sehingga tidak dicampur ke angka nilai rapor.
                    </p>
                  </>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <Field label="Tugas (%)">
                      <Input type="number" min={0} max={100} value={s.weights.tugas} onChange={(e) => updateWeight('tugas', e.target.value)} />
                    </Field>
                    <Field label="Praktik (%)">
                      <Input type="number" min={0} max={100} value={s.weights.praktik} onChange={(e) => updateWeight('praktik', e.target.value)} />
                    </Field>
                    <Field label={`${s.labels.ulanganHarian} (%)`}>
                      <Input type="number" min={0} max={100} value={s.weights.formatif} onChange={(e) => updateWeight('formatif', e.target.value)} />
                    </Field>
                    <Field label="Sumatif (%)">
                      <Input type="number" min={0} max={100} value={s.weights.sumatif} onChange={(e) => updateWeight('sumatif', e.target.value)} />
                    </Field>
                  </div>
                )}
                <StatusBadge tone={weightSum === 100 ? 'emerald' : 'rose'}>
                  Total bobot: {weightSum}% {weightSum === 100 ? '· Valid' : '· Harus 100%'}
                </StatusBadge>
              </div>

              <Accordion title="Kustomisasi istilah dokumen" subtitle="Pengaturan lanjutan">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {(
                    [
                      ['capaian', 'Capaian (CP/KI)'],
                      ['tujuan', 'Tujuan (TP/KD)'],
                      ['alur', 'Alur (ATP/Silabus)'],
                      ['ketuntasan', 'Ketuntasan (KKTP/KKM)'],
                      ['modulAjar', 'Rencana (Modul/RPP)'],
                      ['prota', 'Program Tahunan'],
                      ['promes', 'Program Semester'],
                      ['ujianTengah', 'Ujian Tengah'],
                      ['ujianAkhir', 'Ujian Akhir'],
                      ['ulanganHarian', 'Harian / Formatif'],
                    ] as Array<[keyof CurriculumLabels, string]>
                  ).map(([key, label]) => (
                    <Field key={key} label={label}>
                      <Input value={s.labels[key]} onChange={(e) => updateLabel(key, e.target.value)} />
                    </Field>
                  ))}
                </div>
              </Accordion>
            </Card>
          ) : null}

          {/* Tab 3: Integrasi AI (BYOK) */}
          {tab === 'ai' ? (
            <>
              {/* Connection Status Card */}
              <Card className="p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={cn(
                      'h-2.5 w-2.5 rounded-full shrink-0',
                      aiConnected ? 'bg-[#1D4ED8]' : 'bg-[#94B2D8]',
                    )}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F2440]">
                      Status API Key AI: {aiConnected ? 'Terhubung' : s.ai.apiKey.trim() ? 'Belum Diuji' : 'Belum Diatur'}
                    </p>
                    <p className="text-xs text-[#4F6A8C] truncate">
                      {s.ai.lastTestMessage || `${providerMeta.label} · ${s.ai.model}`}
                    </p>
                  </div>
                </div>
                <Button size="sm" variant="secondary" onClick={handleTestAI} disabled={testingAI || !s.ai.apiKey.trim()}>
                  {testingAI ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  Test Koneksi
                </Button>
              </Card>

              <Card className="p-6 space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="Provider AI">
                    <Select
                      value={s.ai.provider}
                      onChange={(e) => {
                        const provider = e.target.value as AIProviderId;
                        onUpdate((prev) => ({
                          ...prev,
                          settings: {
                            ...prev.settings,
                            ai: {
                              ...prev.settings.ai,
                              provider,
                              model: AI_PROVIDER_MODELS[provider].models[0],
                              lastTestStatus: 'idle',
                              lastTestMessage: '',
                            },
                          },
                        }));
                      }}
                    >
                      {(['gemini', 'openai', 'openrouter'] as AIProviderId[]).map((pid) => (
                        <option key={pid} value={pid}>
                          {AI_PROVIDER_MODELS[pid].label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Model">
                    <Input
                      list="ai-model-options"
                      value={s.ai.model}
                      onChange={(e) =>
                        onUpdate((prev) => ({
                          ...prev,
                          settings: { ...prev.settings, ai: { ...prev.settings.ai, model: e.target.value } },
                        }))
                      }
                    />
                    <datalist id="ai-model-options">
                      {providerMeta.models.map((m) => (
                        <option key={m} value={m} />
                      ))}
                    </datalist>
                  </Field>
                </div>

                <Field label={`API Key ${providerMeta.label}`} hint="Tersimpan lokal di perangkat">
                  <div className="relative">
                    <Input
                      type={showKey ? 'text' : 'password'}
                      value={s.ai.apiKey}
                      onChange={(e) =>
                        onUpdate((prev) => ({
                          ...prev,
                          settings: {
                            ...prev.settings,
                            ai: { ...prev.settings.ai, apiKey: e.target.value, lastTestStatus: 'idle' },
                          },
                        }))
                      }
                      placeholder="Tempel API key di sini..."
                      className="pr-10 font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      aria-label={showKey ? 'Sembunyikan API key' : 'Tampilkan API key'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#4F6A8C] hover:text-[#0F2440]"
                    >
                      {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </Field>

                <Accordion title={`Cara mendapatkan API key ${providerMeta.label}`} defaultOpen>
                  <div className="space-y-2 text-xs text-[#334E6F] leading-relaxed">
                    <p>{providerMeta.guide}</p>
                    <a
                      href={providerMeta.keyUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#1E40AF] hover:underline"
                    >
                      Buka portal {providerMeta.label}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </Accordion>
              </Card>
            </>
          ) : null}

          {/* Tab 4: Penyimpanan & Cloud (Turso + Google Drive) */}
          {tab === 'penyimpanan' ? (
            <>
              <Card className="p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={cn(
                      'h-2.5 w-2.5 rounded-full shrink-0',
                      cloudConnected ? 'bg-[#0E8A55]' : 'bg-[#94B2D8]',
                    )}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F2440]">
                      {cloudConnected ? 'Cloud Aktif (Turso + Google Drive)' : 'Mode Penyimpanan Lokal'}
                    </p>
                    <p className="text-xs text-[#4F6A8C]">
                      {cloudConnected
                        ? `${cloudStatus?.email || 'Akun Google'} · Paket ${(cloudStatus?.plan || 'free').toUpperCase()} · Cache lokal ${getByteSizeLabel(db)}`
                        : `Ukuran data lokal saat ini: ${getByteSizeLabel(db)} · Tersimpan aman di browser ini`}
                    </p>
                  </div>
                </div>
                <StatusBadge tone={cloudConnected ? 'emerald' : 'slate'}>
                  {cloudConnected ? 'Terhubung' : 'Lokal'}
                </StatusBadge>
              </Card>

              <Card className="p-6 space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#BFD2EA] bg-[#EBF2FB] p-4 space-y-1">
                    <p className="text-xs font-semibold text-[#1E40AF]">Database Aplikasi (Turso)</p>
                    <p className="text-xs leading-relaxed text-[#334E6F]">
                      {cloudConnected
                        ? 'Data kelas, siswa, perangkat ajar, presensi, jurnal, soal, nilai, dan remedial disinkronkan otomatis antar-perangkat.'
                        : 'Masuk dengan akun Google pada halaman awal untuk mengaktifkan sinkronisasi cloud otomatis antar-perangkat.'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#BFD2EA] bg-[#EBF2FB] p-4 space-y-1">
                    <p className="text-xs font-semibold text-[#1E40AF]">Media Google Drive (drive.file)</p>
                    <p className="text-xs leading-relaxed text-[#334E6F]">
                      {cloudConnected && cloudStatus?.mediaFolderReady
                        ? 'Folder CatatAjar Data/Media siap digunakan untuk menyimpan foto jurnal, logo sekolah, dan arsip cetak.'
                        : 'Hanya digunakan untuk foto jurnal, logo sekolah, dan arsip cetak di folder khusus CatatAjar Data milik Anda.'}
                    </p>
                  </div>
                </div>

                {s.lastSyncedAt ? (
                  <p className="text-xs text-[#4F6A8C]">
                    Pembaruan lokal terakhir: <span className="font-mono text-[#0F2440]">{formatTanggalID(s.lastSyncedAt.slice(0, 10))}</span>
                  </p>
                ) : null}

                <div className="flex items-center gap-2 flex-wrap border-t border-[#D3E1F4] pt-4">
                  <Button variant="secondary" size="sm" onClick={() => exportDatabaseJson(db)}>
                    <Download className="h-3.5 w-3.5" />
                    Ekspor JSON
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => backupInputRef.current?.click()}>
                    <Upload className="h-3.5 w-3.5" />
                    Impor JSON
                  </Button>
                  <input ref={backupInputRef} type="file" accept=".json" className="hidden" onChange={handleImportBackup} />
                  <Button variant="ghost" size="sm" onClick={() => setConfirmReset('sample')}>
                    <RotateCcw className="h-3.5 w-3.5" />
                    Data Contoh
                  </Button>
                  <Button variant="danger" size="sm" onClick={() => setConfirmReset('empty')}>
                    Kosongkan Data
                  </Button>
                </div>

                {confirmReset ? (
                  <ConfirmBar
                    title={confirmReset === 'empty' ? 'Kosongkan Seluruh Data' : 'Muat Data Contoh'}
                    message={
                      confirmReset === 'empty'
                        ? 'Kosongkan seluruh kelas, siswa, jadwal, jurnal, dan nilai? Tindakan ini tidak bisa dibatalkan.'
                        : 'Ganti seluruh data saat ini dengan data contoh awal?'
                    }
                    confirmLabel={confirmReset === 'empty' ? 'Kosongkan' : 'Muat Contoh'}
                    onCancel={() => setConfirmReset(null)}
                    onConfirm={() => {
                      onReplaceDb(confirmReset === 'empty' ? createEmptyDatabase() : createSampleDatabase());
                      setConfirmReset(null);
                      notify(confirmReset === 'empty' ? 'Ruang kerja dikosongkan.' : 'Data contoh dimuat.', 'info');
                    }}
                  />
                ) : null}
              </Card>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
