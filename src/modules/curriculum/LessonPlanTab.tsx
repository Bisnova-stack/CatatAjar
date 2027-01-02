import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock3,
  Eye,
  FileDown,
  FileText,
  GraduationCap,
  Plus,
  Printer,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AppDatabase,
  ClassRoom,
  GlossaryEntry,
  LearningObjective,
  LessonPlan,
  LessonPlanStatus,
  LessonPlanType,
  NavRoute,
  RubricRow,
} from '../../types/app';
import { LessonSectionTarget, generateLessonSectionAI } from '../../services/aiService';
import { exportLessonPlanDocx, exportLessonPlanPdf } from '../../services/exportService';
import { formatTanggalID, getTodayISO, uid } from '../../utils/grades';
import {
  Accordion,
  ActionMenu,
  Button,
  ConfirmBar,
  Drawer,
  EmptyState,
  Field,
  Input,
  Select,
  Textarea,
  cn,
} from '../../components/ui/primitives';

interface LessonPlanTabProps {
  db: AppDatabase;
  filteredPlans: LessonPlan[];
  filteredObjectives: LearningObjective[];
  activeClass: ClassRoom | undefined;
  statusFilter: string;
  onUpsert: (payload: LessonPlan) => void;
  onDuplicate: (plan: LessonPlan, targetClassId?: string) => LessonPlan;
  onUpdateStatus: (id: string, status: LessonPlanStatus) => void;
  onDelete: (id: string) => void;
  notify: (title: string, tone?: 'success' | 'error' | 'info') => void;
  onNavigate: (route: NavRoute, options?: { tab?: string; classId?: string }) => void;
}

const LEARNING_MODELS = [
  'Problem Based Learning (PBL)',
  'Project Based Learning (PjBL)',
  'Discovery Learning',
  'Inquiry Learning',
  'Cooperative Learning',
  'Pembelajaran Berdiferensiasi',
];

const STATUS_BADGE_CLS: Record<LessonPlanStatus, string> = {
  Draf: 'border-[#F2C97D] bg-[#FEF3C7] text-[#9A5B0B]',
  'Siap Pakai': 'border-[#BBF7D0] bg-[#DCFCE7] text-[#166534]',
  'Dipakai di Kelas': 'border-[#BFDBFE] bg-[#DBEAFE] text-[#1D4ED8]',
  Arsip: 'border-[#E2E8F0] bg-[#F1F5F9] text-[#475569]',
};

function createBlankPlan(activeClass: ClassRoom | undefined, tp: LearningObjective | undefined): LessonPlan {
  return {
    id: uid('lp'),
    classId: activeClass?.id || '',
    objectiveId: tp?.id || '',
    judul: tp ? `${tp.elemen}: ${tp.tujuanText.slice(0, 50)}` : '',
    pertemuanKe: '1',
    durasiJP: tp?.alokasiJP ? Math.min(tp.alokasiJP, activeClass?.jpPerMinggu || 4) : 2,
    tujuan: tp?.tujuanText || '',
    pemantik: '',
    pendahuluan: '',
    kegiatanInti: '',
    penutup: '',
    mediaSumber: '',
    asesmen: tp?.asesmen || 'Formatif & Observasi',
    rubrik: '',
    refleksi: '',
    updatedAt: new Date().toISOString().slice(0, 10),
    type: 'intrakurikuler',
    status: 'Draf',
    classIds: activeClass ? [activeClass.id] : [],
    learningModel: LEARNING_MODELS[0],
    saranaPrasarana: 'Papan tulis, proyektor, LKPD cetak/digital',
    profilDimensi: 'Bernalar Kritis, Mandiri, Gotong Royong',
    pemahamanBermakna: '',
    diferensiasi: { konten: '', proses: '', produk: '', pengayaan: '', remedial: '' },
    lkpd: { judul: '', petunjuk: '', langkah: '' },
    rubrikItems: [
      { tahap: 'Diagnostik', aspek: 'Kesiapan Awal', kriteria: 'Mampu menjawab pertanyaan pemantik' },
      { tahap: 'Formatif', aspek: 'Proses Diskusi', kriteria: 'Aktif berkolaborasi dan menyelesaikan LKPD' },
      { tahap: 'Sumatif', aspek: 'Penguasaan Konsep', kriteria: 'Menyelesaikan evaluasi sesuai batas tuntas' },
    ],
    glosarium: [],
    daftarPustaka: '',
  };
}

export const LessonPlanTab: React.FC<LessonPlanTabProps> = ({
  db,
  filteredPlans,
  filteredObjectives,
  activeClass,
  statusFilter,
  onUpsert,
  onDuplicate,
  onUpdateStatus,
  onDelete,
  notify,
  onNavigate,
}) => {
  const labels = db.settings.labels;
  const [categoryFilter, setCategoryFilter] = useState<'all' | LessonPlanType>('all');
  const [query, setQuery] = useState('');
  const [includeCover, setIncludeCover] = useState(true);
  const [editingPlan, setEditingPlan] = useState<LessonPlan | null>(null);
  const [previewPlan, setPreviewPlan] = useState<LessonPlan | null>(null);
  const [editorStep, setEditorStep] = useState<1 | 2 | 3>(1);
  const [aiBusySection, setAiBusySection] = useState<LessonSectionTarget | null>(null);
  const [pendingDelete, setPendingDelete] = useState<LessonPlan | null>(null);

  const visiblePlans = useMemo(() => {
    const q = query.trim().toLowerCase();
    return filteredPlans.filter((p) => {
      if (categoryFilter !== 'all' && (p.type || 'intrakurikuler') !== categoryFilter) return false;
      if (statusFilter !== 'all' && (p.status || 'Draf') !== statusFilter) return false;
      if (q && !`${p.judul} ${p.tujuan} ${p.learningModel || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [filteredPlans, categoryFilter, statusFilter, query]);

  const openEditor = (plan?: LessonPlan) => {
    setEditorStep(1);
    if (plan) {
      setEditingPlan({
        ...createBlankPlan(
          db.classes.find((c) => c.id === plan.classId) || activeClass,
          db.objectives.find((o) => o.id === plan.objectiveId),
        ),
        ...plan,
        diferensiasi: {
          konten: plan.diferensiasi?.konten || '',
          proses: plan.diferensiasi?.proses || '',
          produk: plan.diferensiasi?.produk || '',
          pengayaan: plan.diferensiasi?.pengayaan || '',
          remedial: plan.diferensiasi?.remedial || '',
        },
        lkpd: {
          judul: plan.lkpd?.judul || '',
          petunjuk: plan.lkpd?.petunjuk || '',
          langkah: plan.lkpd?.langkah || '',
        },
        rubrikItems: plan.rubrikItems || [],
        glosarium: plan.glosarium || [],
      });
    } else {
      setEditingPlan(createBlankPlan(activeClass, filteredObjectives[0]));
    }
  };

  const patchPlan = (patch: Partial<LessonPlan>) => {
    setEditingPlan((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const saveEditor = () => {
    if (!editingPlan) return;
    if (!editingPlan.judul.trim()) {
      notify(`Judul ${labels.modulAjar} wajib diisi.`, 'error');
      return;
    }
    const finalPlan: LessonPlan = {
      ...editingPlan,
      judul: editingPlan.judul.trim(),
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    onUpsert(finalPlan);
    setEditingPlan(finalPlan);
    notify(`${labels.modulAjar} berhasil disimpan.`, 'success');
  };

  const runSectionAI = async (section: LessonSectionTarget) => {
    if (!editingPlan) return;
    if (!db.settings.ai.apiKey.trim()) {
      notify('API key AI belum diatur. Silakan atur di Pengaturan → AI (BYOK).', 'error');
      onNavigate('pengaturan', { tab: 'ai' });
      return;
    }
    const cls = db.classes.find((c) => c.id === editingPlan.classId) || activeClass;
    setAiBusySection(section);
    try {
      const res = await generateLessonSectionAI(db.settings.ai, {
        section,
        jenjang: db.settings.jenjang,
        tingkat: cls?.tingkat || '-',
        mapel: cls?.mapel || '-',
        tujuan: editingPlan.tujuan || editingPlan.judul,
        learningModel: editingPlan.learningModel || LEARNING_MODELS[0],
        durasiJP: editingPlan.durasiJP || 2,
      });

      if (section === 'pemantik') {
        patchPlan({
          pemahamanBermakna: String(res.pemahamanBermakna || editingPlan.pemahamanBermakna || ''),
          pemantik: String(res.pemantik || editingPlan.pemantik || ''),
        });
        notify('Pemahaman bermakna & pertanyaan pemantik disusun oleh AI.', 'success');
      } else if (section === 'skenario') {
        const diff = (res.diferensiasi as Record<string, string>) || {};
        patchPlan({
          pendahuluan: String(res.pendahuluan || editingPlan.pendahuluan || ''),
          kegiatanInti: String(res.kegiatanInti || editingPlan.kegiatanInti || ''),
          penutup: String(res.penutup || editingPlan.penutup || ''),
          diferensiasi: {
            konten: diff.konten || editingPlan.diferensiasi?.konten || '',
            proses: diff.proses || editingPlan.diferensiasi?.proses || '',
            produk: diff.produk || editingPlan.diferensiasi?.produk || '',
            pengayaan: diff.pengayaan || editingPlan.diferensiasi?.pengayaan || '',
            remedial: diff.remedial || editingPlan.diferensiasi?.remedial || '',
          },
        });
        notify('Langkah pembelajaran & diferensiasi disusun oleh AI.', 'success');
      } else {
        const lkpd = (res.lkpd as Record<string, string>) || {};
        const rubrikItems = Array.isArray(res.rubrikItems) ? (res.rubrikItems as RubricRow[]) : editingPlan.rubrikItems;
        const glosarium = Array.isArray(res.glosarium) ? (res.glosarium as GlossaryEntry[]) : editingPlan.glosarium;
        patchPlan({
          lkpd: {
            judul: lkpd.judul || editingPlan.lkpd?.judul || '',
            petunjuk: lkpd.petunjuk || editingPlan.lkpd?.petunjuk || '',
            langkah: lkpd.langkah || editingPlan.lkpd?.langkah || '',
          },
          rubrikItems,
          glosarium,
        });
        notify('LKPD, rubrik asesmen & glosarium disusun oleh AI.', 'success');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyusun bagian dengan AI.', 'error');
    } finally {
      setAiBusySection(null);
    }
  };

  // --- 2-Panel Anti-Tumpuk Editor View ---
  if (editingPlan) {
    const planClass = db.classes.find((c) => c.id === editingPlan.classId) || activeClass;
    const planTp = db.objectives.find((o) => o.id === editingPlan.objectiveId);
    const stepChecks = [
      { step: 1 as const, label: '1. Informasi Umum', done: Boolean(editingPlan.judul && editingPlan.learningModel) },
      { step: 2 as const, label: '2. Komponen Inti & Skenario', done: Boolean(editingPlan.kegiatanInti && editingPlan.pemantik) },
      { step: 3 as const, label: '3. Lampiran & Asesmen', done: Boolean(editingPlan.lkpd?.judul || (editingPlan.rubrikItems?.length || 0) > 0) },
    ];

    return (
      <div className="space-y-5">
        {/* Top Editor Action Bar */}
        <div className="flex flex-col gap-3 rounded-2xl border border-[#DCE6F3] bg-white p-4 shadow-[0_2px_10px_rgba(15,41,74,0.04)] sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={() => setEditingPlan(null)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#CBD8EA] bg-[#F8FBFF] px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#1E3A5F] transition-colors hover:bg-[#EFF6FF] hover:text-[#1D4ED8] w-fit"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Daftar {labels.modulAjar}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <label className="mr-1 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E2EBF6] bg-[#F8FBFF] px-2.5 py-1.5 text-xs font-medium text-[#334E6F]">
              <input
                type="checkbox"
                checked={includeCover}
                onChange={(e) => setIncludeCover(e.target.checked)}
                className="rounded border-[#93B8EA] text-[#2563EB] focus:ring-[#2563EB]"
              />
              Sertakan Sampul
            </label>
            <button
              type="button"
              onClick={() => setPreviewPlan(editingPlan)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD8EA] bg-white px-3 py-2 text-xs font-semibold text-[#334E6F] transition-colors hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
            >
              <Eye className="h-3.5 w-3.5" />
              Pratinjau
            </button>
            <button
              type="button"
              onClick={() => exportLessonPlanPdf(editingPlan, planClass, planTp, db.settings, includeCover)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5C2C0] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2]"
            >
              <Printer className="h-3.5 w-3.5" />
              PDF
            </button>
            <button
              type="button"
              onClick={() => exportLessonPlanDocx(editingPlan, planClass, planTp, db.settings, includeCover)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD8EA] bg-white px-3 py-2 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-[#EFF6FF]"
            >
              <FileDown className="h-3.5 w-3.5" />
              Word
            </button>
            <button
              type="button"
              onClick={saveEditor}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(37,99,235,0.24)] transition-all hover:bg-[#1D4ED8]"
            >
              Simpan {labels.modulAjar}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Panel: Stepper Navigation */}
          <div className="h-fit space-y-4 rounded-2xl border border-[#DCE6F3] bg-white p-5 shadow-[0_2px_10px_rgba(15,41,74,0.04)] lg:col-span-4 xl:col-span-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#647E9E]">Status Dokumen</p>
              <select
                className="mt-1.5 w-full rounded-xl border border-[#D5E1F0] bg-[#F8FBFF] px-3 py-2 text-sm font-semibold text-[#0F2440] transition-colors hover:border-[#93B8EA] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                value={editingPlan.status || 'Draf'}
                onChange={(e) => patchPlan({ status: e.target.value as LessonPlanStatus })}
              >
                <option value="Draf">Draf</option>
                <option value="Siap Pakai">Siap Pakai</option>
                <option value="Dipakai di Kelas">Dipakai di Kelas</option>
                <option value="Arsip">Arsip</option>
              </select>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#647E9E]">Langkah Penyusunan</p>
              {stepChecks.map((s) => {
                const active = editorStep === s.step;
                return (
                  <button
                    key={s.step}
                    type="button"
                    onClick={() => setEditorStep(s.step)}
                    className={cn(
                      'flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition-all',
                      active
                        ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_8px_rgba(37,99,235,0.1)]'
                        : 'border-[#E6EEF8] bg-[#F8FBFF] text-[#334E6F] hover:border-[#CBD8EA] hover:bg-white',
                    )}
                  >
                    <span>{s.label}</span>
                    {s.done ? (
                      <CheckCircle2 className={cn('h-4 w-4 shrink-0', active ? 'text-[#2563EB]' : 'text-[#16A34A]')} />
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div className="space-y-2 rounded-xl border border-[#E6EEF8] bg-[#F8FBFF] p-3.5 text-xs text-[#4F6A8C]">
              <p className="flex justify-between gap-2">
                <span>Kategori</span>
                <strong className="text-[#0F2440]">
                  {editingPlan.type === 'kokurikuler' ? 'Kokurikuler' : 'Intrakurikuler'}
                </strong>
              </p>
              <p className="flex justify-between gap-2">
                <span>Kelas</span>
                <strong className="text-right text-[#0F2440]">
                  {planClass?.nama || '-'} ({planClass?.mapel || '-'})
                </strong>
              </p>
              <p className="flex justify-between gap-2">
                <span>Durasi</span>
                <strong className="tabular-nums text-[#0F2440]">
                  {editingPlan.durasiJP} JP (Pert. {editingPlan.pertemuanKe})
                </strong>
              </p>
            </div>
          </div>

          {/* Right Panel: Spacious Active Step Form */}
          <div className="space-y-5 rounded-2xl border border-[#DCE6F3] bg-white p-6 shadow-[0_2px_10px_rgba(15,41,74,0.04)] lg:col-span-8 xl:col-span-9">
            {editorStep === 1 ? (
              <div className="space-y-4">
                <div className="border-b border-[#E6EEF8] pb-3.5">
                  <h2 className="text-base font-bold text-[#0F2440]">1. Informasi Umum</h2>
                  <p className="mt-0.5 text-xs text-[#4F6A8C]">
                    Pilih rujukan {labels.tujuan} agar fase, kelas, mapel, dan alokasi JP terisi otomatis.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="Kategori Pembelajaran">
                    <Select
                      value={editingPlan.type || 'intrakurikuler'}
                      onChange={(e) => patchPlan({ type: e.target.value as LessonPlanType })}
                    >
                      <option value="intrakurikuler">Intrakurikuler</option>
                      <option value="kokurikuler">Kokurikuler / Projek (8 Dimensi / Lintas Mapel)</option>
                    </Select>
                  </Field>
                  <Field label={`Rujukan ${labels.tujuan}`}>
                    <Select
                      value={editingPlan.objectiveId}
                      onChange={(e) => {
                        const tp = db.objectives.find((o) => o.id === e.target.value);
                        patchPlan({
                          objectiveId: e.target.value,
                          tujuan: tp ? tp.tujuanText : editingPlan.tujuan,
                          classId: tp?.classId || editingPlan.classId,
                          asesmen: tp?.asesmen || editingPlan.asesmen,
                          judul: tp && !editingPlan.judul ? `${tp.elemen}: ${tp.tujuanText.slice(0, 50)}` : editingPlan.judul,
                        });
                      }}
                    >
                      <option value="">— Pilih {labels.tujuan} —</option>
                      {filteredObjectives.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.kode} — {o.tujuanText.slice(0, 60)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>

                <Field label={`Judul ${labels.modulAjar}`} required>
                  <Input
                    value={editingPlan.judul}
                    onChange={(e) => patchPlan({ judul: e.target.value })}
                    placeholder="Contoh: Operasi Bilangan Bulat dalam Kehidupan Sehari-hari"
                  />
                </Field>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <Field label="Kelas Utama">
                    <Select
                      value={editingPlan.classId}
                      onChange={(e) => patchPlan({ classId: e.target.value })}
                    >
                      {db.classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nama} — {c.mapel}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Pertemuan Ke-">
                    <Input
                      value={editingPlan.pertemuanKe}
                      onChange={(e) => patchPlan({ pertemuanKe: e.target.value })}
                    />
                  </Field>
                  <Field label="Alokasi Waktu (JP)">
                    <Input
                      type="number"
                      min={1}
                      value={editingPlan.durasiJP}
                      onChange={(e) => patchPlan({ durasiJP: Math.max(1, Number(e.target.value) || 1) })}
                    />
                  </Field>
                </div>

                {db.classes.length > 1 ? (
                  <div className="space-y-2">
                    <span className="block text-xs font-semibold text-[#183153]">
                      Berlaku Juga untuk Kelas Paralel (Opsional)
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {db.classes.map((c) => {
                        const selectedSet = new Set([editingPlan.classId, ...(editingPlan.classIds || [])]);
                        const checked = selectedSet.has(c.id);
                        const isPrimary = c.id === editingPlan.classId;
                        return (
                          <label
                            key={c.id}
                            className={cn(
                              'inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors',
                              checked
                                ? 'border-[#93B8EA] bg-[#EFF6FF] text-[#1D4ED8]'
                                : 'border-[#D5E1F0] bg-[#F8FBFF] text-[#4F6A8C] hover:bg-white',
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={isPrimary}
                              onChange={(e) => {
                                const current = new Set(editingPlan.classIds || [editingPlan.classId]);
                                if (e.target.checked) current.add(c.id);
                                else current.delete(c.id);
                                current.add(editingPlan.classId);
                                patchPlan({ classIds: Array.from(current) });
                              }}
                              className="rounded border-[#93B8EA] text-[#2563EB] focus:ring-[#2563EB]"
                            />
                            <span>{c.nama}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                <Field label="Model Pembelajaran">
                  <Select
                    value={editingPlan.learningModel || LEARNING_MODELS[0]}
                    onChange={(e) => patchPlan({ learningModel: e.target.value })}
                  >
                    {LEARNING_MODELS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </Select>
                </Field>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="Sarana & Prasarana">
                    <Input
                      value={editingPlan.saranaPrasarana || ''}
                      onChange={(e) => patchPlan({ saranaPrasarana: e.target.value })}
                    />
                  </Field>
                  <Field label="8 Dimensi Profil Lulusan (Kokurikuler)">
                    <Input
                      value={editingPlan.profilDimensi || ''}
                      onChange={(e) => patchPlan({ profilDimensi: e.target.value })}
                    />
                  </Field>
                </div>

                <div className="flex justify-end border-t border-[#E6EEF8] pt-4">
                  <Button variant="primary" size="sm" onClick={() => setEditorStep(2)}>
                    Lanjut ke Komponen Inti →
                  </Button>
                </div>
              </div>
            ) : editorStep === 2 ? (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6EEF8] pb-3.5">
                  <div>
                    <h2 className="text-base font-bold text-[#0F2440]">2. Komponen Inti &amp; Skenario Pembelajaran</h2>
                    <p className="mt-0.5 text-xs text-[#4F6A8C]">
                      Gunakan tombol AI kontekstual pada setiap bagian untuk menyusun draf sesuai model belajar.
                    </p>
                  </div>
                </div>

                <Field label={`Uraian ${labels.tujuan}`}>
                  <Textarea
                    rows={2}
                    value={editingPlan.tujuan}
                    onChange={(e) => patchPlan({ tujuan: e.target.value })}
                  />
                </Field>

                <div className="space-y-3 rounded-2xl border border-[#D4E3FA] bg-[#F0F6FF] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0F2440]">
                      Pemahaman Bermakna &amp; Pertanyaan Pemantik
                    </span>
                    <button
                      type="button"
                      disabled={aiBusySection !== null}
                      onClick={() => runSectionAI('pemantik')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#F2C97D] bg-[#FFFBEB] px-3 py-1.5 text-xs font-semibold text-[#9A5B0B] transition-colors hover:bg-[#FEF3C7] disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#D97706]" />
                      {aiBusySection === 'pemantik' ? 'Menyusun...' : 'Bantu Susun dengan AI'}
                    </button>
                  </div>
                  <Field label="Pemahaman Bermakna">
                    <Textarea
                      rows={2}
                      value={editingPlan.pemahamanBermakna || ''}
                      onChange={(e) => patchPlan({ pemahamanBermakna: e.target.value })}
                    />
                  </Field>
                  <Field label="Pertanyaan Pemantik">
                    <Textarea
                      rows={2}
                      value={editingPlan.pemantik}
                      onChange={(e) => patchPlan({ pemantik: e.target.value })}
                    />
                  </Field>
                </div>

                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0F2440]">
                      Langkah Pembelajaran ({editingPlan.learningModel || 'Model Umum'})
                    </span>
                    <button
                      type="button"
                      disabled={aiBusySection !== null}
                      onClick={() => runSectionAI('skenario')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#F2C97D] bg-[#FFFBEB] px-3 py-1.5 text-xs font-semibold text-[#9A5B0B] transition-colors hover:bg-[#FEF3C7] disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#D97706]" />
                      {aiBusySection === 'skenario' ? 'Menyusun...' : 'Bantu Susun dengan AI'}
                    </button>
                  </div>
                  <Field label="Kegiatan Pendahuluan">
                    <Textarea
                      rows={2}
                      value={editingPlan.pendahuluan}
                      onChange={(e) => patchPlan({ pendahuluan: e.target.value })}
                    />
                  </Field>
                  <Field label="Kegiatan Inti">
                    <Textarea
                      rows={5}
                      value={editingPlan.kegiatanInti}
                      onChange={(e) => patchPlan({ kegiatanInti: e.target.value })}
                    />
                  </Field>
                  <Field label="Kegiatan Penutup">
                    <Textarea
                      rows={2}
                      value={editingPlan.penutup}
                      onChange={(e) => patchPlan({ penutup: e.target.value })}
                    />
                  </Field>
                </div>

                <Accordion title="Diferensiasi, Pengayaan & Remedial" subtitle="Opsional" defaultOpen>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <Field label="Diferensiasi Konten">
                      <Textarea
                        rows={2}
                        value={editingPlan.diferensiasi?.konten || ''}
                        onChange={(e) =>
                          patchPlan({ diferensiasi: { ...editingPlan.diferensiasi!, konten: e.target.value } })
                        }
                      />
                    </Field>
                    <Field label="Diferensiasi Proses">
                      <Textarea
                        rows={2}
                        value={editingPlan.diferensiasi?.proses || ''}
                        onChange={(e) =>
                          patchPlan({ diferensiasi: { ...editingPlan.diferensiasi!, proses: e.target.value } })
                        }
                      />
                    </Field>
                    <Field label="Diferensiasi Produk">
                      <Textarea
                        rows={2}
                        value={editingPlan.diferensiasi?.produk || ''}
                        onChange={(e) =>
                          patchPlan({ diferensiasi: { ...editingPlan.diferensiasi!, produk: e.target.value } })
                        }
                      />
                    </Field>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label="Program Pengayaan">
                      <Textarea
                        rows={2}
                        value={editingPlan.diferensiasi?.pengayaan || ''}
                        onChange={(e) =>
                          patchPlan({ diferensiasi: { ...editingPlan.diferensiasi!, pengayaan: e.target.value } })
                        }
                      />
                    </Field>
                    <Field label="Program Remedial">
                      <Textarea
                        rows={2}
                        value={editingPlan.diferensiasi?.remedial || ''}
                        onChange={(e) =>
                          patchPlan({ diferensiasi: { ...editingPlan.diferensiasi!, remedial: e.target.value } })
                        }
                      />
                    </Field>
                  </div>
                </Accordion>

                <div className="flex justify-between border-t border-[#E6EEF8] pt-4">
                  <Button variant="secondary" size="sm" onClick={() => setEditorStep(1)}>
                    ← Informasi Umum
                  </Button>
                  <Button variant="primary" size="sm" onClick={() => setEditorStep(3)}>
                    Lanjut ke Lampiran →
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6EEF8] pb-3.5">
                  <div>
                    <h2 className="text-base font-bold text-[#0F2440]">3. Lampiran, LKPD &amp; Rubrik Asesmen</h2>
                    <p className="mt-0.5 text-xs text-[#4F6A8C]">
                      Lengkapi lembar kerja peserta didik, rubrik penilaian, glosarium, dan daftar pustaka.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={aiBusySection !== null}
                    onClick={() => runSectionAI('lkpd_rubrik')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#F2C97D] bg-[#FFFBEB] px-3 py-2 text-xs font-semibold text-[#9A5B0B] transition-colors hover:bg-[#FEF3C7] disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#D97706]" />
                    {aiBusySection === 'lkpd_rubrik' ? 'Menyusun...' : 'Bantu Susun LKPD & Rubrik (AI)'}
                  </button>
                </div>

                <div className="space-y-3 rounded-2xl border border-[#D4E3FA] bg-[#F0F6FF] p-4">
                  <p className="text-xs font-bold text-[#0F2440]">Editor LKPD</p>
                  <Field label="Judul LKPD">
                    <Input
                      value={editingPlan.lkpd?.judul || ''}
                      onChange={(e) => patchPlan({ lkpd: { ...editingPlan.lkpd!, judul: e.target.value } })}
                    />
                  </Field>
                  <Field label="Petunjuk Kerja Siswa">
                    <Textarea
                      rows={2}
                      value={editingPlan.lkpd?.petunjuk || ''}
                      onChange={(e) => patchPlan({ lkpd: { ...editingPlan.lkpd!, petunjuk: e.target.value } })}
                    />
                  </Field>
                  <Field label="Langkah Tugas / Aktivitas">
                    <Textarea
                      rows={3}
                      value={editingPlan.lkpd?.langkah || ''}
                      onChange={(e) => patchPlan({ lkpd: { ...editingPlan.lkpd!, langkah: e.target.value } })}
                    />
                  </Field>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#0F2440]">Rubrik Asesmen &amp; Ceklis Observasi</span>
                    <button
                      type="button"
                      onClick={() =>
                        patchPlan({
                          rubrikItems: [
                            ...(editingPlan.rubrikItems || []),
                            { tahap: 'Formatif', aspek: '', kriteria: '' },
                          ],
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-[#CBD8EA] bg-white px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-[#EFF6FF]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Baris Rubrik
                    </button>
                  </div>
                  <div className="overflow-x-auto rounded-xl border border-[#DCE6F3]">
                    <table className="w-full min-w-[540px] text-xs">
                      <thead>
                        <tr className="border-b border-[#E2EBF6] bg-[#F2F6FC] text-left font-semibold text-[#4F6A8C]">
                          <th className="px-3 py-2.5 w-32">Tahap</th>
                          <th className="px-3 py-2.5 w-44">Aspek Penilaian</th>
                          <th className="px-3 py-2.5">Kriteria Ketuntasan</th>
                          <th className="px-2 py-2.5 w-10" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EDF2F8] bg-white">
                        {(editingPlan.rubrikItems || []).map((row, idx) => (
                          <tr key={idx}>
                            <td className="p-2">
                              <Select
                                className="min-h-[34px] py-1 text-xs"
                                value={row.tahap}
                                onChange={(e) => {
                                  const next = [...(editingPlan.rubrikItems || [])];
                                  next[idx] = { ...row, tahap: e.target.value as RubricRow['tahap'] };
                                  patchPlan({ rubrikItems: next });
                                }}
                              >
                                <option value="Diagnostik">Diagnostik</option>
                                <option value="Formatif">Formatif</option>
                                <option value="Sumatif">Sumatif</option>
                              </Select>
                            </td>
                            <td className="p-2">
                              <Input
                                className="min-h-[34px] py-1 text-xs"
                                value={row.aspek}
                                onChange={(e) => {
                                  const next = [...(editingPlan.rubrikItems || [])];
                                  next[idx] = { ...row, aspek: e.target.value };
                                  patchPlan({ rubrikItems: next });
                                }}
                              />
                            </td>
                            <td className="p-2">
                              <Input
                                className="min-h-[34px] py-1 text-xs"
                                value={row.kriteria}
                                onChange={(e) => {
                                  const next = [...(editingPlan.rubrikItems || [])];
                                  next[idx] = { ...row, kriteria: e.target.value };
                                  patchPlan({ rubrikItems: next });
                                }}
                              />
                            </td>
                            <td className="p-2 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  patchPlan({
                                    rubrikItems: (editingPlan.rubrikItems || []).filter((_, i) => i !== idx),
                                  })
                                }
                                className="rounded-lg p-1 text-[#647E9E] transition-colors hover:bg-[#FEE2E2] hover:text-[#B91C1C]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <Accordion title="Glosarium, Refleksi & Daftar Pustaka" defaultOpen>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#183153]">Istilah Glosarium</span>
                      <button
                        type="button"
                        onClick={() =>
                          patchPlan({
                            glosarium: [...(editingPlan.glosarium || []), { istilah: '', definisi: '' }],
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-[#1D4ED8] hover:bg-[#EFF6FF]"
                      >
                        <Plus className="h-3 w-3" /> Tambah Istilah
                      </button>
                    </div>
                    {(editingPlan.glosarium || []).map((g, i) => (
                      <div key={i} className="grid grid-cols-12 items-center gap-2">
                        <Input
                          className="col-span-4 min-h-[34px] py-1 text-xs"
                          placeholder="Istilah"
                          value={g.istilah}
                          onChange={(e) => {
                            const next = [...(editingPlan.glosarium || [])];
                            next[i] = { ...g, istilah: e.target.value };
                            patchPlan({ glosarium: next });
                          }}
                        />
                        <Input
                          className="col-span-7 min-h-[34px] py-1 text-xs"
                          placeholder="Definisi singkat"
                          value={g.definisi}
                          onChange={(e) => {
                            const next = [...(editingPlan.glosarium || [])];
                            next[i] = { ...g, definisi: e.target.value };
                            patchPlan({ glosarium: next });
                          }}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            patchPlan({ glosarium: (editingPlan.glosarium || []).filter((_, idx) => idx !== i) })
                          }
                          className="col-span-1 flex justify-center rounded-lg p-1 text-[#647E9E] hover:bg-[#FEE2E2] hover:text-[#B91C1C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                    <Field label="Daftar Pustaka">
                      <Textarea
                        rows={2}
                        value={editingPlan.daftarPustaka || ''}
                        onChange={(e) => patchPlan({ daftarPustaka: e.target.value })}
                      />
                    </Field>
                    <Field label="Refleksi Guru Pasca Mengajar">
                      <Textarea
                        rows={2}
                        value={editingPlan.refleksi || ''}
                        onChange={(e) => patchPlan({ refleksi: e.target.value })}
                      />
                    </Field>
                  </div>
                </Accordion>

                <div className="flex justify-between border-t border-[#E6EEF8] pt-4">
                  <Button variant="secondary" size="sm" onClick={() => setEditorStep(2)}>
                    ← Komponen Inti
                  </Button>
                  <Button variant="primary" size="sm" onClick={saveEditor}>
                    Simpan {labels.modulAjar}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>

        <Drawer
          open={Boolean(previewPlan)}
          onClose={() => setPreviewPlan(null)}
          title={`Pratinjau Dokumen Resmi — ${labels.modulAjar}`}
          subtitle="Menggunakan tipografi Times New Roman / Liberation Serif standar administrasi pendidikan."
          widthClass="max-w-3xl"
          footer={
            <>
              <Button size="sm" variant="secondary" onClick={() => setPreviewPlan(null)}>
                Tutup
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  previewPlan && exportLessonPlanDocx(previewPlan, planClass, planTp, db.settings, includeCover)
                }
              >
                <FileDown className="h-3.5 w-3.5" />
                Unduh Word
              </Button>
              <Button
                size="sm"
                variant="primary"
                onClick={() =>
                  previewPlan && exportLessonPlanPdf(previewPlan, planClass, planTp, db.settings, includeCover)
                }
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak PDF
              </Button>
            </>
          }
        >
          {previewPlan ? (
            <div className="rounded-2xl border border-[#DCE6F3] bg-[#E6EEF8] p-4 sm:p-5">
              <article className="font-document space-y-5 rounded-lg border border-[#CBD8EA] bg-[#FDFDFB] p-8 text-[13px] leading-relaxed text-[#0F2440] shadow-sm">
                <header className="border-b-2 border-[#0F2440] pb-3 text-center">
                  <p className="text-base font-bold uppercase tracking-wide">
                    {db.settings.profile.namaSekolah || 'Nama Satuan Pendidikan'}
                  </p>
                  <p className="mt-0.5 text-xs text-[#243D5C]">
                    {db.settings.profile.alamatSekolah || 'Alamat Sekolah'} · TA {db.settings.profile.tahunAjaran} · Semester {db.settings.profile.semester}
                  </p>
                </header>
                <div className="space-y-0.5 text-center">
                  <h3 className="text-[15px] font-bold uppercase">{labels.modulAjar}</h3>
                  <p className="text-[13px] font-semibold">{previewPlan.judul}</p>
                </div>
                <table className="w-full border-collapse text-[12px]">
                  <tbody>
                    <tr>
                      <td className="w-40 border border-[#647E9E] bg-[#EEF4FC] px-2.5 py-1.5 font-bold">Penyusun</td>
                      <td className="border border-[#647E9E] px-2.5 py-1.5">{db.settings.profile.namaGuru || '-'}</td>
                      <td className="w-32 border border-[#647E9E] bg-[#EEF4FC] px-2.5 py-1.5 font-bold">Kelas / Mapel</td>
                      <td className="border border-[#647E9E] px-2.5 py-1.5">
                        {planClass?.nama || '-'} / {planClass?.mapel || '-'}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-[#647E9E] bg-[#EEF4FC] px-2.5 py-1.5 font-bold">Model Belajar</td>
                      <td className="border border-[#647E9E] px-2.5 py-1.5">{previewPlan.learningModel || '-'}</td>
                      <td className="border border-[#647E9E] bg-[#EEF4FC] px-2.5 py-1.5 font-bold">Alokasi Waktu</td>
                      <td className="border border-[#647E9E] px-2.5 py-1.5 tabular-nums">
                        {previewPlan.durasiJP} JP (Pert. {previewPlan.pertemuanKe})
                      </td>
                    </tr>
                  </tbody>
                </table>
                <section className="space-y-2">
                  <h4 className="text-[13px] font-bold">I. Informasi &amp; Tujuan Pembelajaran</h4>
                  <p className="whitespace-pre-line">{previewPlan.tujuan || '-'}</p>
                  {previewPlan.profilDimensi ? (
                    <p><strong>8 Dimensi Profil Lulusan:</strong> {previewPlan.profilDimensi}</p>
                  ) : null}
                  {previewPlan.saranaPrasarana ? (
                    <p><strong>Sarana &amp; Prasarana:</strong> {previewPlan.saranaPrasarana}</p>
                  ) : null}
                </section>
                {previewPlan.pemahamanBermakna || previewPlan.pemantik ? (
                  <section className="space-y-2">
                    <h4 className="text-[13px] font-bold">II. Pemahaman Bermakna &amp; Pertanyaan Pemantik</h4>
                    {previewPlan.pemahamanBermakna ? (
                      <p className="whitespace-pre-line"><strong>Pemahaman Bermakna:</strong> {previewPlan.pemahamanBermakna}</p>
                    ) : null}
                    {previewPlan.pemantik ? (
                      <p className="whitespace-pre-line"><strong>Pertanyaan Pemantik:</strong> {previewPlan.pemantik}</p>
                    ) : null}
                  </section>
                ) : null}
                <section className="space-y-2">
                  <h4 className="text-[13px] font-bold">III. Kegiatan Pembelajaran</h4>
                  <p className="whitespace-pre-line"><strong>Pendahuluan:</strong> {previewPlan.pendahuluan || '-'}</p>
                  <p className="whitespace-pre-line"><strong>Kegiatan Inti:</strong> {previewPlan.kegiatanInti || '-'}</p>
                  <p className="whitespace-pre-line"><strong>Penutup:</strong> {previewPlan.penutup || '-'}</p>
                </section>
                {previewPlan.diferensiasi &&
                (previewPlan.diferensiasi.konten ||
                  previewPlan.diferensiasi.proses ||
                  previewPlan.diferensiasi.produk ||
                  previewPlan.diferensiasi.pengayaan ||
                  previewPlan.diferensiasi.remedial) ? (
                  <section className="space-y-1.5">
                    <h4 className="text-[13px] font-bold">IV. Diferensiasi, Pengayaan &amp; Remedial</h4>
                    {previewPlan.diferensiasi.konten ? <p className="whitespace-pre-line"><strong>Konten:</strong> {previewPlan.diferensiasi.konten}</p> : null}
                    {previewPlan.diferensiasi.proses ? <p className="whitespace-pre-line"><strong>Proses:</strong> {previewPlan.diferensiasi.proses}</p> : null}
                    {previewPlan.diferensiasi.produk ? <p className="whitespace-pre-line"><strong>Produk:</strong> {previewPlan.diferensiasi.produk}</p> : null}
                    {previewPlan.diferensiasi.pengayaan ? <p className="whitespace-pre-line"><strong>Pengayaan:</strong> {previewPlan.diferensiasi.pengayaan}</p> : null}
                    {previewPlan.diferensiasi.remedial ? <p className="whitespace-pre-line"><strong>Remedial:</strong> {previewPlan.diferensiasi.remedial}</p> : null}
                  </section>
                ) : null}
                <section className="space-y-2">
                  <h4 className="text-[13px] font-bold">V. Asesmen &amp; Rubrik Penilaian</h4>
                  <p className="whitespace-pre-line">{previewPlan.asesmen || '-'}</p>
                  {(previewPlan.rubrikItems || []).length > 0 ? (
                    <table className="mt-1 w-full border-collapse text-[12px]">
                      <thead>
                        <tr className="bg-[#EEF4FC]">
                          <th className="w-28 border border-[#647E9E] px-2 py-1 text-left">Tahap</th>
                          <th className="w-40 border border-[#647E9E] px-2 py-1 text-left">Aspek</th>
                          <th className="border border-[#647E9E] px-2 py-1 text-left">Kriteria</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(previewPlan.rubrikItems || []).map((r, i) => (
                          <tr key={i}>
                            <td className="border border-[#647E9E] px-2 py-1 font-semibold">{r.tahap}</td>
                            <td className="border border-[#647E9E] px-2 py-1">{r.aspek || '-'}</td>
                            <td className="border border-[#647E9E] px-2 py-1">{r.kriteria || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : null}
                </section>
                {previewPlan.lkpd && (previewPlan.lkpd.judul || previewPlan.lkpd.petunjuk || previewPlan.lkpd.langkah) ? (
                  <section className="space-y-1.5 rounded border border-[#94B2D8] bg-[#F2F6FC] p-3">
                    <h4 className="text-[13px] font-bold">VI. Lampiran LKPD{previewPlan.lkpd.judul ? ` — ${previewPlan.lkpd.judul}` : ''}</h4>
                    {previewPlan.lkpd.petunjuk ? <p className="whitespace-pre-line"><strong>Petunjuk:</strong> {previewPlan.lkpd.petunjuk}</p> : null}
                    {previewPlan.lkpd.langkah ? <p className="whitespace-pre-line"><strong>Langkah Kerja:</strong> {previewPlan.lkpd.langkah}</p> : null}
                  </section>
                ) : null}
                {(previewPlan.glosarium || []).length > 0 ? (
                  <section className="space-y-1">
                    <h4 className="text-[13px] font-bold">VII. Glosarium</h4>
                    <ul className="list-disc space-y-0.5 pl-5 text-[12px]">
                      {(previewPlan.glosarium || []).map((g, i) => (
                        <li key={i}><strong>{g.istilah}:</strong> {g.definisi}</li>
                      ))}
                    </ul>
                  </section>
                ) : null}
                {previewPlan.daftarPustaka || previewPlan.refleksi ? (
                  <section className="space-y-1.5">
                    {previewPlan.daftarPustaka ? (
                      <>
                        <h4 className="text-[13px] font-bold">Daftar Pustaka</h4>
                        <p className="whitespace-pre-line text-[12px]">{previewPlan.daftarPustaka}</p>
                      </>
                    ) : null}
                    {previewPlan.refleksi ? (
                      <>
                        <h4 className="pt-1 text-[13px] font-bold">Refleksi Guru</h4>
                        <p className="whitespace-pre-line text-[12px]">{previewPlan.refleksi}</p>
                      </>
                    ) : null}
                  </section>
                ) : null}
                <footer className="grid grid-cols-2 gap-8 border-t border-[#CBD8EA] pt-6 text-[12px]">
                  <div>
                    <p>Mengetahui,</p>
                    <p>Kepala Sekolah</p>
                    <div className="h-14" />
                    <p className="font-bold underline">{db.settings.profile.namaKepalaSekolah || '........................'}</p>
                    {db.settings.profile.pangkatKepalaSekolah ? (
                      <p className="text-[11px]">{db.settings.profile.pangkatKepalaSekolah}</p>
                    ) : null}
                    <p className="tabular-nums">NIP. {db.settings.profile.nipKepalaSekolah || '-'}</p>
                  </div>
                  <div>
                    <p>{db.settings.profile.kota || 'Kota'}, {formatTanggalID(getTodayISO())}</p>
                    <p>Guru Mata Pelajaran</p>
                    <div className="h-14" />
                    <p className="font-bold underline">{db.settings.profile.namaGuru || '........................'}</p>
                    {db.settings.profile.pangkatGuru ? (
                      <p className="text-[11px]">{db.settings.profile.pangkatGuru}</p>
                    ) : null}
                    <p className="tabular-nums">NIP. {db.settings.profile.nipGuru || '-'}</p>
                  </div>
                </footer>
              </article>
            </div>
          ) : null}
        </Drawer>
      </div>
    );
  }

  // --- List View ---
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-[#DCE6F3] bg-white p-4 shadow-[0_2px_10px_rgba(15,41,74,0.04)] xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 rounded-xl border border-[#E2EBF6] bg-[#F2F6FC] p-1">
            {(
              [
                { id: 'all', label: 'Semua', count: filteredPlans.length },
                { id: 'intrakurikuler', label: 'Intrakurikuler' },
                { id: 'kokurikuler', label: 'Kokurikuler / Projek' },
              ] as const
            ).map((cat) => {
              const active = categoryFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all',
                    active
                      ? 'bg-[#2563EB] text-white shadow-[0_3px_8px_rgba(37,99,235,0.24)]'
                      : 'text-[#3B5980] hover:bg-white hover:text-[#0F2440]',
                  )}
                >
                  <span>{cat.label}</span>
                  {'count' in cat && typeof cat.count === 'number' ? (
                    <span
                      className={cn(
                        'inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums leading-none',
                        active ? 'bg-white/25 text-white' : 'bg-[#E2EEFF] text-[#1D4ED8]',
                      )}
                    >
                      {cat.count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-60">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647E9E]" />
            <input
              type="text"
              className="w-full rounded-xl border border-[#D5E1F0] bg-[#F8FBFF] py-2 pl-9 pr-3 text-xs sm:text-sm font-medium text-[#0F2440] placeholder:text-[#7E96B5] transition-colors hover:border-[#93B8EA] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
              placeholder={`Cari ${labels.modulAjar}...`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E2EBF6] bg-[#F8FBFF] px-3 py-1.5 text-xs font-medium text-[#334E6F]">
            <input
              type="checkbox"
              checked={includeCover}
              onChange={(e) => setIncludeCover(e.target.checked)}
              className="rounded border-[#93B8EA] text-[#2563EB] focus:ring-[#2563EB]"
            />
            Halaman Sampul
          </label>
          <button
            type="button"
            onClick={() => openEditor()}
            disabled={!activeClass}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-[0_4px_12px_rgba(37,99,235,0.24)] transition-all hover:bg-[#1D4ED8] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus className="h-4 w-4" />
            Buat {labels.modulAjar}
          </button>
        </div>
      </div>

      {pendingDelete ? (
        <ConfirmBar
          message={`Hapus ${labels.modulAjar} "${pendingDelete.judul}"?`}
          onConfirm={() => {
            onDelete(pendingDelete.id);
            setPendingDelete(null);
            notify(`${labels.modulAjar} dihapus.`, 'info');
          }}
          onCancel={() => setPendingDelete(null)}
        />
      ) : null}

      {visiblePlans.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE6F3] bg-white p-4 shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
          <EmptyState
            icon={<FileText className="h-5 w-5 text-[#2563EB]" />}
            title={`Belum ada ${labels.modulAjar}`}
            description="Buat dokumen baru dengan editor bertahap yang dilengkapi bantuan AI per bagian."
            actionLabel={`Buat ${labels.modulAjar}`}
            onAction={() => openEditor()}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visiblePlans.map((plan) => {
            const cls = db.classes.find((c) => c.id === plan.classId);
            const tp = db.objectives.find((o) => o.id === plan.objectiveId);
            const st: LessonPlanStatus = plan.status || 'Draf';
            return (
              <div
                key={plan.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 md:border-[#DCE6F3] bg-white p-4 md:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-[0_2px_10px_rgba(15,41,74,0.04)] transition-all hover:border-slate-300 md:hover:border-[#BBD4F7] md:hover:shadow-[0_6px_18px_rgba(15,41,74,0.07)]"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn(
                          'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold',
                          STATUS_BADGE_CLS[st],
                        )}
                      >
                        {st}
                      </span>
                      <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 md:border-[#E2E8F0] md:bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 md:text-[#475569]">
                        {plan.type === 'kokurikuler' ? 'Kokurikuler' : 'Intrakurikuler'}
                      </span>
                      {tp ? (
                        <span className="inline-flex items-center rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-[#1D4ED8]">
                          {tp.kode}
                        </span>
                      ) : null}
                    </div>
                    <ActionMenu
                      compact
                      items={[
                        { label: 'Edit / Buka Editor', onClick: () => openEditor(plan) },
                        {
                          label: 'Duplikasi / Adaptasi',
                          onClick: () => {
                            const copy = onDuplicate(plan);
                            notify(`"${copy.judul}" dibuat sebagai salinan draf.`, 'success');
                          },
                        },
                        {
                          label: 'Tandai Siap Pakai',
                          onClick: () => {
                            onUpdateStatus(plan.id, 'Siap Pakai');
                            notify('Status diubah ke Siap Pakai.', 'success');
                          },
                        },
                        {
                          label: 'Tandai Dipakai di Kelas',
                          onClick: () => {
                            onUpdateStatus(plan.id, 'Dipakai di Kelas');
                            notify('Status diubah ke Dipakai di Kelas.', 'success');
                          },
                        },
                        {
                          label: 'Pratinjau / Cetak PDF',
                          onClick: () => exportLessonPlanPdf(plan, cls, tp, db.settings, includeCover),
                        },
                        {
                          label: 'Ekspor Word (.docx)',
                          onClick: () => exportLessonPlanDocx(plan, cls, tp, db.settings, includeCover),
                        },
                        { label: 'Hapus', danger: true, onClick: () => setPendingDelete(plan) },
                      ]}
                    />
                  </div>
                  <div>
                    <h3 className="text-base md:text-[15px] font-bold leading-snug text-slate-900 md:text-[#0F2440]">
                      {plan.judul}
                    </h3>
                    <p className="mt-1.5 line-clamp-3 md:line-clamp-2 text-sm md:text-xs leading-relaxed text-slate-600 md:text-[#4F6A8C]">
                      {plan.tujuan || '-'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 md:border-[#EDF2F8] pt-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-500 md:text-[#4F6A8C]">
                    <span className="inline-flex items-center gap-1">
                      <GraduationCap className="h-3.5 w-3.5 text-slate-500 md:text-[#2563EB]" />
                      Kelas {cls?.nama || '-'}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums font-semibold text-slate-900 md:text-[#0F2440]">
                      <Clock3 className="h-3.5 w-3.5 text-slate-400 md:text-[#D97706]" />
                      {plan.durasiJP} JP
                    </span>
                    {plan.learningModel ? (
                      <span className="hidden sm:inline text-[#647E9E]">
                        {plan.learningModel.split(' (')[0]}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                    <button
                      type="button"
                      title="Ekspor Word"
                      onClick={() => exportLessonPlanDocx(plan, cls, tp, db.settings, includeCover)}
                      className="inline-flex min-h-[40px] min-w-[40px] md:min-h-0 md:min-w-0 items-center justify-center gap-1.5 rounded-xl md:rounded-lg border border-slate-200 md:border-[#CBD8EA] bg-white px-2.5 md:p-1.5 text-xs font-semibold text-slate-700 md:text-[#1D4ED8] transition-colors hover:bg-slate-50 md:hover:bg-[#EFF6FF]"
                    >
                      <FileDown className="h-4 w-4 md:h-3.5 md:w-3.5" />
                      <span className="md:hidden">Word</span>
                    </button>
                    <button
                      type="button"
                      title="Cetak PDF"
                      onClick={() => exportLessonPlanPdf(plan, cls, tp, db.settings, includeCover)}
                      className="inline-flex min-h-[40px] min-w-[40px] md:min-h-0 md:min-w-0 items-center justify-center gap-1.5 rounded-xl md:rounded-lg border border-slate-200 md:border-[#F5C2C0] bg-white md:bg-[#FEF2F2] px-2.5 md:p-1.5 text-xs font-semibold text-rose-700 md:text-[#B91C1C] transition-colors hover:bg-rose-50 md:hover:bg-[#FEE2E2]"
                    >
                      <Printer className="h-4 w-4 md:h-3.5 md:w-3.5" />
                      <span className="md:hidden">PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditor(plan)}
                      className="inline-flex flex-1 sm:flex-none min-h-[40px] md:min-h-0 items-center justify-center gap-1.5 rounded-xl bg-slate-900 md:bg-[#EFF6FF] px-3.5 md:px-3 py-1.5 text-xs font-semibold text-white md:text-[#1D4ED8] transition-colors hover:bg-slate-800 md:hover:bg-[#DBEAFE]"
                    >
                      Buka Editor
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
