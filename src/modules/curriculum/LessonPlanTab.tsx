import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  FileDown,
  FileText,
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
  BadgeTone,
  Button,
  Card,
  ConfirmBar,
  Drawer,
  EmptyState,
  Field,
  Input,
  SegmentedTabs,
  Select,
  StatusBadge,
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

const STATUS_TONE: Record<LessonPlanStatus, BadgeTone> = {
  Draf: 'amber',
  'Siap Pakai': 'emerald',
  'Dipakai di Kelas': 'blue',
  Arsip: 'slate',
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
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={() => setEditingPlan(null)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#334E6F] hover:text-[#0F2440]"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Daftar {labels.modulAjar}
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-[#334E6F] mr-1 cursor-pointer">
              <input
                type="checkbox"
                checked={includeCover}
                onChange={(e) => setIncludeCover(e.target.checked)}
                className="rounded border-[#94B2D8] text-[#1D4ED8] focus:ring-[#1D4ED8]"
              />
              Sertakan Sampul
            </label>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setPreviewPlan(editingPlan)}
            >
              <Eye className="h-3.5 w-3.5" />
              Pratinjau
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => exportLessonPlanPdf(editingPlan, planClass, planTp, db.settings, includeCover)}
            >
              <Printer className="h-3.5 w-3.5" />
              PDF
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => exportLessonPlanDocx(editingPlan, planClass, planTp, db.settings, includeCover)}
            >
              <FileDown className="h-3.5 w-3.5" />
              Word
            </Button>
            <Button size="sm" variant="primary" onClick={saveEditor}>
              Simpan {labels.modulAjar}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Panel: Stepper Navigation */}
          <Card className="p-4 lg:col-span-4 xl:col-span-3 h-fit space-y-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#4F6A8C]">Status Dokumen</p>
              <Select
                className="mt-1.5"
                value={editingPlan.status || 'Draf'}
                onChange={(e) => patchPlan({ status: e.target.value as LessonPlanStatus })}
              >
                <option value="Draf">Draf</option>
                <option value="Siap Pakai">Siap Pakai</option>
                <option value="Dipakai di Kelas">Dipakai di Kelas</option>
                <option value="Arsip">Arsip</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#4F6A8C]">Langkah Penyusunan</p>
              {stepChecks.map((s) => {
                const active = editorStep === s.step;
                return (
                  <button
                    key={s.step}
                    type="button"
                    onClick={() => setEditorStep(s.step)}
                    className={cn(
                      'flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium border transition-colors',
                      active
                        ? 'bg-[#D5E5FA] text-[#1E40AF] border-[#93B8EA]'
                        : 'bg-[#F2F6FC] text-[#243D5C] border-transparent hover:bg-[#DCE7F5]',
                    )}
                  >
                    <span>{s.label}</span>
                    {s.done ? <CheckCircle2 className="h-3.5 w-3.5 text-[#1D4ED8] shrink-0" /> : null}
                  </button>
                );
              })}
            </div>

            <div className="border-t border-[#BFD2EA] pt-3 text-xs text-[#4F6A8C] space-y-1">
              <p>
                <strong className="text-[#243D5C]">Kategori:</strong>{' '}
                {editingPlan.type === 'kokurikuler' ? 'Kokurikuler / Projek' : 'Intrakurikuler'}
              </p>
              <p>
                <strong className="text-[#243D5C]">Kelas:</strong> {planClass?.nama || '-'} ({planClass?.mapel || '-'})
              </p>
              <p>
                <strong className="text-[#243D5C]">Durasi:</strong> {editingPlan.durasiJP} JP (Pertemuan {editingPlan.pertemuanKe})
              </p>
            </div>
          </Card>

          {/* Right Panel: Spacious Active Step Form */}
          <Card className="p-6 lg:col-span-8 xl:col-span-9 space-y-5">
            {editorStep === 1 ? (
              <div className="space-y-4">
                <div className="border-b border-[#BFD2EA]/80 pb-3">
                  <h2 className="text-base font-semibold text-[#0F2440]">1. Informasi Umum</h2>
                  <p className="text-xs text-[#4F6A8C] mt-0.5">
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
                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-[#243D5C]">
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
                              'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs cursor-pointer',
                              checked
                                ? 'border-[#93B8EA] bg-[#D5E5FA] text-[#1E40AF]'
                                : 'border-[#BFD2EA] bg-[#F2F6FC] text-[#334E6F] hover:bg-[#DCE7F5]',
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
                              className="rounded border-[#94B2D8] text-[#1D4ED8] focus:ring-[#1D4ED8]"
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

                <div className="flex justify-end pt-3 border-t border-[#BFD2EA]">
                  <Button variant="primary" size="sm" onClick={() => setEditorStep(2)}>
                    Lanjut ke Komponen Inti →
                  </Button>
                </div>
              </div>
            ) : editorStep === 2 ? (
              <div className="space-y-5">
                <div className="border-b border-[#BFD2EA]/80 pb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-[#0F2440]">2. Komponen Inti &amp; Skenario Pembelajaran</h2>
                    <p className="text-xs text-[#4F6A8C] mt-0.5">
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

                <div className="rounded-xl border border-[#BFD2EA]/80 bg-[#DCE7F5]/50 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#183153]">Pemahaman Bermakna &amp; Pertanyaan Pemantik</span>
                    <Button
                      size="sm"
                      variant="ai"
                      disabled={aiBusySection !== null}
                      onClick={() => runSectionAI('pemantik')}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {aiBusySection === 'pemantik' ? 'Menyusun...' : 'Bantu Susun dengan AI'}
                    </Button>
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
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#183153]">
                      Langkah Pembelajaran ({editingPlan.learningModel || 'Model Umum'})
                    </span>
                    <Button
                      size="sm"
                      variant="ai"
                      disabled={aiBusySection !== null}
                      onClick={() => runSectionAI('skenario')}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {aiBusySection === 'skenario' ? 'Menyusun...' : 'Bantu Susun dengan AI'}
                    </Button>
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
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 mt-3">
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

                <div className="flex justify-between pt-3 border-t border-[#BFD2EA]">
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
                <div className="border-b border-[#BFD2EA]/80 pb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-[#0F2440]">3. Lampiran, LKPD &amp; Rubrik Asesmen</h2>
                    <p className="text-xs text-[#4F6A8C] mt-0.5">
                      Lengkapi lembar kerja peserta didik, rubrik penilaian, glosarium, dan daftar pustaka.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="ai"
                    disabled={aiBusySection !== null}
                    onClick={() => runSectionAI('lkpd_rubrik')}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {aiBusySection === 'lkpd_rubrik' ? 'Menyusun...' : 'Bantu Susun LKPD & Rubrik (AI)'}
                  </Button>
                </div>

                <div className="space-y-3 rounded-xl border border-[#BFD2EA]/80 bg-[#DCE7F5]/50 p-4">
                  <p className="text-xs font-semibold text-[#183153]">Editor LKPD</p>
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
                    <span className="text-xs font-semibold text-[#183153]">Rubrik Asesmen &amp; Ceklis Observasi</span>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        patchPlan({
                          rubrikItems: [
                            ...(editingPlan.rubrikItems || []),
                            { tahap: 'Formatif', aspek: '', kriteria: '' },
                          ],
                        })
                      }
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Baris Rubrik
                    </Button>
                  </div>
                  <div className="rounded-lg border border-[#BFD2EA] overflow-x-auto">
                    <table className="w-full min-w-[540px] text-xs">
                      <thead>
                        <tr className="bg-[#DCE7F5] border-b border-[#BFD2EA] text-left text-[#4F6A8C]">
                          <th className="px-3 py-2 w-32">Tahap</th>
                          <th className="px-3 py-2 w-44">Aspek Penilaian</th>
                          <th className="px-3 py-2">Kriteria Ketuntasan</th>
                          <th className="px-2 py-2 w-10" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#BFD2EA]/80">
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
                                className="p-1 text-[#647E9E] hover:text-[#8B1E1E]"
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
                      <span className="text-xs font-medium text-[#243D5C]">Istilah Glosarium</span>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          patchPlan({
                            glosarium: [...(editingPlan.glosarium || []), { istilah: '', definisi: '' }],
                          })
                        }
                      >
                        <Plus className="h-3 w-3" /> Tambah Istilah
                      </Button>
                    </div>
                    {(editingPlan.glosarium || []).map((g, i) => (
                      <div key={i} className="grid grid-cols-12 gap-2 items-center">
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
                          className="col-span-1 flex justify-center text-[#647E9E] hover:text-[#8B1E1E]"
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

                <div className="flex justify-between pt-3 border-t border-[#BFD2EA]">
                  <Button variant="secondary" size="sm" onClick={() => setEditorStep(2)}>
                    ← Komponen Inti
                  </Button>
                  <Button variant="primary" size="sm" onClick={saveEditor}>
                    Simpan {labels.modulAjar}
                  </Button>
                </div>
              </div>
            )}
          </Card>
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
            <div className="rounded-xl bg-[#C5D6EB] p-4 sm:p-5 border border-[#94B2D8]">
            <article className="font-document bg-[#FDFDFB] border border-[#94B2D8] rounded-md shadow-sm p-8 text-[13px] leading-relaxed text-[#0F2440] space-y-5">
              <header className="border-b-2 border-[#0F2440] pb-3 text-center">
                <p className="text-base font-bold uppercase tracking-wide">
                  {db.settings.profile.namaSekolah || 'Nama Satuan Pendidikan'}
                </p>
                <p className="text-xs text-[#243D5C] mt-0.5">
                  {db.settings.profile.alamatSekolah || 'Alamat Sekolah'} · TA {db.settings.profile.tahunAjaran} · Semester {db.settings.profile.semester}
                </p>
              </header>
              <div className="text-center space-y-0.5">
                <h3 className="text-[15px] font-bold uppercase">{labels.modulAjar}</h3>
                <p className="text-[13px] font-semibold">{previewPlan.judul}</p>
              </div>
              <table className="w-full border-collapse text-[12px]">
                <tbody>
                  <tr>
                    <td className="border border-[#647E9E] px-2.5 py-1.5 w-40 font-bold bg-[#D3E1F4]">Penyusun</td>
                    <td className="border border-[#647E9E] px-2.5 py-1.5">{db.settings.profile.namaGuru || '-'}</td>
                    <td className="border border-[#647E9E] px-2.5 py-1.5 w-32 font-bold bg-[#D3E1F4]">Kelas / Mapel</td>
                    <td className="border border-[#647E9E] px-2.5 py-1.5">
                      {planClass?.nama || '-'} / {planClass?.mapel || '-'}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-[#647E9E] px-2.5 py-1.5 font-bold bg-[#D3E1F4]">Model Belajar</td>
                    <td className="border border-[#647E9E] px-2.5 py-1.5">{previewPlan.learningModel || '-'}</td>
                    <td className="border border-[#647E9E] px-2.5 py-1.5 font-bold bg-[#D3E1F4]">Alokasi Waktu</td>
                    <td className="border border-[#647E9E] px-2.5 py-1.5 tabular-nums">
                      {previewPlan.durasiJP} JP (Pert. {previewPlan.pertemuanKe})
                    </td>
                  </tr>
                </tbody>
              </table>
              <section className="space-y-2">
                <h4 className="font-bold text-[13px]">I. Informasi &amp; Tujuan Pembelajaran</h4>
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
                  <h4 className="font-bold text-[13px]">II. Pemahaman Bermakna &amp; Pertanyaan Pemantik</h4>
                  {previewPlan.pemahamanBermakna ? (
                    <p className="whitespace-pre-line"><strong>Pemahaman Bermakna:</strong> {previewPlan.pemahamanBermakna}</p>
                  ) : null}
                  {previewPlan.pemantik ? (
                    <p className="whitespace-pre-line"><strong>Pertanyaan Pemantik:</strong> {previewPlan.pemantik}</p>
                  ) : null}
                </section>
              ) : null}
              <section className="space-y-2">
                <h4 className="font-bold text-[13px]">III. Kegiatan Pembelajaran</h4>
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
                  <h4 className="font-bold text-[13px]">IV. Diferensiasi, Pengayaan &amp; Remedial</h4>
                  {previewPlan.diferensiasi.konten ? <p className="whitespace-pre-line"><strong>Konten:</strong> {previewPlan.diferensiasi.konten}</p> : null}
                  {previewPlan.diferensiasi.proses ? <p className="whitespace-pre-line"><strong>Proses:</strong> {previewPlan.diferensiasi.proses}</p> : null}
                  {previewPlan.diferensiasi.produk ? <p className="whitespace-pre-line"><strong>Produk:</strong> {previewPlan.diferensiasi.produk}</p> : null}
                  {previewPlan.diferensiasi.pengayaan ? <p className="whitespace-pre-line"><strong>Pengayaan:</strong> {previewPlan.diferensiasi.pengayaan}</p> : null}
                  {previewPlan.diferensiasi.remedial ? <p className="whitespace-pre-line"><strong>Remedial:</strong> {previewPlan.diferensiasi.remedial}</p> : null}
                </section>
              ) : null}
              <section className="space-y-2">
                <h4 className="font-bold text-[13px]">V. Asesmen &amp; Rubrik Penilaian</h4>
                <p className="whitespace-pre-line">{previewPlan.asesmen || '-'}</p>
                {(previewPlan.rubrikItems || []).length > 0 ? (
                  <table className="w-full border-collapse text-[12px] mt-1">
                    <thead>
                      <tr className="bg-[#D3E1F4]">
                        <th className="border border-[#647E9E] px-2 py-1 text-left w-28">Tahap</th>
                        <th className="border border-[#647E9E] px-2 py-1 text-left w-40">Aspek</th>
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
                <section className="space-y-1.5 border border-[#94B2D8] rounded p-3 bg-[#E9F0FA]">
                  <h4 className="font-bold text-[13px]">VI. Lampiran LKPD{previewPlan.lkpd.judul ? ` — ${previewPlan.lkpd.judul}` : ''}</h4>
                  {previewPlan.lkpd.petunjuk ? <p className="whitespace-pre-line"><strong>Petunjuk:</strong> {previewPlan.lkpd.petunjuk}</p> : null}
                  {previewPlan.lkpd.langkah ? <p className="whitespace-pre-line"><strong>Langkah Kerja:</strong> {previewPlan.lkpd.langkah}</p> : null}
                </section>
              ) : null}
              {(previewPlan.glosarium || []).length > 0 ? (
                <section className="space-y-1">
                  <h4 className="font-bold text-[13px]">VII. Glosarium</h4>
                  <ul className="list-disc pl-5 space-y-0.5 text-[12px]">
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
                      <h4 className="font-bold text-[13px]">Daftar Pustaka</h4>
                      <p className="whitespace-pre-line text-[12px]">{previewPlan.daftarPustaka}</p>
                    </>
                  ) : null}
                  {previewPlan.refleksi ? (
                    <>
                      <h4 className="font-bold text-[13px] pt-1">Refleksi Guru</h4>
                      <p className="whitespace-pre-line text-[12px]">{previewPlan.refleksi}</p>
                    </>
                  ) : null}
                </section>
              ) : null}
              <footer className="grid grid-cols-2 gap-8 pt-6 text-[12px] border-t border-[#BFD2EA]">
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
      <Card className="p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedTabs
            tabs={[
              { id: 'all', label: 'Semua', count: filteredPlans.length },
              { id: 'intrakurikuler', label: 'Intrakurikuler' },
              { id: 'kokurikuler', label: 'Kokurikuler / Projek' },
            ]}
            active={categoryFilter}
            onChange={(v) => setCategoryFilter(v as 'all' | LessonPlanType)}
          />
          <div className="relative w-56">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#647E9E]" />
            <Input
              className="pl-8 min-h-[36px] py-1.5 text-xs"
              placeholder={`Cari ${labels.modulAjar}...`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <label className="inline-flex items-center gap-1.5 text-xs text-[#334E6F] cursor-pointer">
            <input
              type="checkbox"
              checked={includeCover}
              onChange={(e) => setIncludeCover(e.target.checked)}
              className="rounded border-[#94B2D8] text-[#1D4ED8] focus:ring-[#1D4ED8]"
            />
            Halaman Sampul
          </label>
          <Button variant="primary" size="sm" onClick={() => openEditor()} disabled={!activeClass}>
            <Plus className="h-3.5 w-3.5" />
            Buat {labels.modulAjar}
          </Button>
        </div>
      </Card>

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
        <EmptyState
          icon={<FileText className="h-5 w-5" />}
          title={`Belum ada ${labels.modulAjar}`}
          description="Buat dokumen baru dengan editor bertahap yang dilengkapi bantuan AI per bagian."
          actionLabel={`Buat ${labels.modulAjar}`}
          onAction={() => openEditor()}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visiblePlans.map((plan) => {
            const cls = db.classes.find((c) => c.id === plan.classId);
            const tp = db.objectives.find((o) => o.id === plan.objectiveId);
            const st: LessonPlanStatus = plan.status || 'Draf';
            return (
              <Card key={plan.id} className="p-5 flex flex-col justify-between gap-4 hover:border-[#94B2D8] transition-colors">
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge tone={STATUS_TONE[st]}>{st}</StatusBadge>
                      <StatusBadge tone="slate">
                        {plan.type === 'kokurikuler' ? 'Kokurikuler' : 'Intrakurikuler'}
                      </StatusBadge>
                      {tp ? <StatusBadge tone="emerald">{tp.kode}</StatusBadge> : null}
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
                    <h3 className="text-sm font-semibold text-[#0F2440] leading-snug">{plan.judul}</h3>
                    <p className="text-xs text-[#4F6A8C] mt-1 line-clamp-2">{plan.tujuan || '-'}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-[#BFD2EA]/80 pt-3">
                  <div className="text-xs text-[#4F6A8C] space-x-2">
                    <span>Kelas {cls?.nama || '-'}</span>
                    <span>·</span>
                    <span className="font-mono">{plan.durasiJP} JP</span>
                    {plan.learningModel ? (
                      <>
                        <span>·</span>
                        <span className="hidden sm:inline">{plan.learningModel.split(' (')[0]}</span>
                      </>
                    ) : null}
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => openEditor(plan)}>
                    Buka Editor
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
