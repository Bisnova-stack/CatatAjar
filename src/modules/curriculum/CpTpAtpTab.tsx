import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronDown,
  ChevronRight,
  GripVertical,
  Info,
  Layers,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AppDatabase,
  ClassRoom,
  CurriculumElement,
  LearningObjective,
  NavRoute,
} from '../../types/app';
import { deriveObjectivesFromCPAI } from '../../services/aiService';
import { uid } from '../../utils/grades';
import {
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

interface CpTpAtpTabProps {
  db: AppDatabase;
  filteredCapaian: CurriculumElement[];
  filteredObjectives: LearningObjective[];
  activeClass: ClassRoom | undefined;
  isK13: boolean;
  onUpsertCapaian: (payload: CurriculumElement) => void;
  onDeleteCapaian: (cpId: string) => void;
  onUpsert: (payload: LearningObjective) => void;
  onAddMany: (items: LearningObjective[]) => void;
  onDelete: (id: string) => void;
  onUpdateSemester: (id: string, sem: 'Ganjil' | 'Genap') => void;
  onReorder: (orderedIds: string[]) => void;
  notify: (title: string, tone?: 'success' | 'error' | 'info') => void;
  onNavigate: (route: NavRoute, options?: { tab?: string; classId?: string }) => void;
}

function defaultPhaseForJenjang(jenjang: AppDatabase['settings']['jenjang']): string {
  switch (jenjang) {
    case 'PAUD':
      return 'Fase Fondasi';
    case 'SD/MI':
      return 'Fase B / C';
    case 'SMP/MTs':
      return 'Fase D';
    default:
      return 'Fase E / F';
  }
}

export const CpTpAtpTab: React.FC<CpTpAtpTabProps> = ({
  db,
  filteredCapaian,
  filteredObjectives,
  activeClass,
  isK13,
  onUpsertCapaian,
  onDeleteCapaian,
  onUpsert,
  onAddMany,
  onDelete,
  onUpdateSemester,
  onReorder,
  notify,
  onNavigate,
}) => {
  const labels = db.settings.labels;
  const [stepMode, setStepMode] = useState<'susun' | 'alur'>('susun');
  const [semesterFilter, setSemesterFilter] = useState<'all' | 'Ganjil' | 'Genap'>('all');
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());

  // Drag-and-drop state for ATP view
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  // Drawer: Add/Edit CP / Elemen (KI)
  const [cpDrawerOpen, setCpDrawerOpen] = useState(false);
  const [editingCp, setEditingCp] = useState<CurriculumElement | null>(null);
  const [cpForm, setCpForm] = useState({
    classId: '',
    cpCode: '',
    elemen: '',
    phase: '',
    capaianText: '',
  });

  // Drawer: Add/Edit TP / KD under a specific CP / Elemen
  const [tpDrawerOpen, setTpDrawerOpen] = useState(false);
  const [targetCp, setTargetCp] = useState<CurriculumElement | null>(null);
  const [editingTp, setEditingTp] = useState<LearningObjective | null>(null);
  const [tpForm, setTpForm] = useState({
    kode: '',
    tujuanText: '',
    ipkText: '',
    alokasiJP: '4',
    kktp: String(db.settings.kktp),
    asesmen: 'Observasi & Tes Tertulis',
    semester: db.settings.profile.semester as 'Ganjil' | 'Genap',
  });

  // AI Derivation Modal bound directly to one chosen CP / Elemen card
  const [aiCp, setAiCp] = useState<CurriculumElement | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiForm, setAiForm] = useState({
    targetCount: '3',
    totalJP: '24',
  });

  // Inline Delete Confirmations
  const [pendingDeleteCp, setPendingDeleteCp] = useState<CurriculumElement | null>(null);
  const [pendingDeleteTp, setPendingDeleteTp] = useState<LearningObjective | null>(null);

  const objectivesByCp = useMemo(() => {
    const map = new Map<string, LearningObjective[]>();
    filteredObjectives.forEach((o) => {
      const key = o.cpId || '__unlinked__';
      const arr = map.get(key) || [];
      arr.push(o);
      map.set(key, arr);
    });
    return map;
  }, [filteredObjectives]);

  const unlinkedObjectives = useMemo(() => {
    const validIds = new Set(filteredCapaian.map((c) => c.id));
    return filteredObjectives.filter((o) => !o.cpId || !validIds.has(o.cpId));
  }, [filteredObjectives, filteredCapaian]);

  const atpObjectives = useMemo(() => {
    return filteredObjectives.filter((o) => semesterFilter === 'all' || o.semester === semesterFilter);
  }, [filteredObjectives, semesterFilter]);

  const totalGanjilJP = useMemo(
    () => filteredObjectives.filter((o) => o.semester === 'Ganjil').reduce((s, o) => s + o.alokasiJP, 0),
    [filteredObjectives],
  );
  const totalGenapJP = useMemo(
    () => filteredObjectives.filter((o) => o.semester === 'Genap').reduce((s, o) => s + o.alokasiJP, 0),
    [filteredObjectives],
  );

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // --- CP / Elemen Handlers ---
  const openNewCp = () => {
    const nextNum = filteredCapaian.length + 1;
    setEditingCp(null);
    setCpForm({
      classId: activeClass?.id || db.classes[0]?.id || '',
      cpCode: isK13 ? `KI-${nextNum + 2}` : `CP-${nextNum}`,
      elemen: '',
      phase: isK13 ? 'Pengetahuan / Keterampilan' : defaultPhaseForJenjang(db.settings.jenjang),
      capaianText: '',
    });
    setCpDrawerOpen(true);
  };

  const openEditCp = (cp: CurriculumElement) => {
    setEditingCp(cp);
    setCpForm({
      classId: cp.classId,
      cpCode: cp.cpCode,
      elemen: cp.elemen,
      phase: cp.phase,
      capaianText: cp.capaianText,
    });
    setCpDrawerOpen(true);
  };

  const saveCp = () => {
    if (!cpForm.classId) {
      notify('Tambahkan kelas terlebih dahulu di menu Kelas & Jadwal.', 'error');
      return;
    }
    if (!cpForm.elemen.trim() || !cpForm.capaianText.trim()) {
      notify(`Nama elemen dan teks ${labels.capaian} wajib diisi.`, 'error');
      return;
    }
    const payload: CurriculumElement = {
      id: editingCp?.id || uid('cp'),
      classId: cpForm.classId,
      cpCode: cpForm.cpCode.trim() || (isK13 ? 'KI' : 'CP'),
      elemen: cpForm.elemen.trim(),
      phase: cpForm.phase.trim() || defaultPhaseForJenjang(db.settings.jenjang),
      capaianText: cpForm.capaianText.trim(),
      orderIndex: editingCp?.orderIndex ?? filteredCapaian.length,
    };
    onUpsertCapaian(payload);
    setCpDrawerOpen(false);
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      next.delete(payload.id);
      return next;
    });
    notify(
      editingCp
        ? `${labels.capaian} diperbarui (seluruh ${labels.tujuan} terkait ikut tersinkron).`
        : `${labels.capaian} / Elemen baru ditambahkan. Silakan tambahkan ${labels.tujuan} di dalamnya.`,
      'success',
    );
  };

  // --- TP / KD Handlers ---
  const suggestNextTpCode = (cp: CurriculumElement, extraOffset = 0) => {
    const existingCount = (objectivesByCp.get(cp.id) || []).length + extraOffset;
    const cls = db.classes.find((c) => c.id === cp.classId);
    const gradeMatch = cls?.tingkat.match(/\d+/);
    const isKi4 = cp.cpCode.toUpperCase().includes('KI-4') || cp.elemen.toLowerCase().includes('keterampilan');
    const prefix = isK13 ? (isKi4 ? 'KD-4.' : 'KD-3.') : gradeMatch ? `TP-${gradeMatch[0]}.` : 'TP-';
    return `${prefix}${existingCount + 1}`;
  };

  const openNewTpForCp = (cp: CurriculumElement) => {
    const cls = db.classes.find((c) => c.id === cp.classId);
    setTargetCp(cp);
    setEditingTp(null);
    setTpForm({
      kode: suggestNextTpCode(cp),
      tujuanText: '',
      ipkText: '',
      alokasiJP: String(Math.max(2, cls?.jpPerMinggu || 4)),
      kktp: String(cls?.kktpOverride ?? db.settings.kktp),
      asesmen: 'Observasi & Tes Tertulis',
      semester: db.settings.profile.semester,
    });
    setTpDrawerOpen(true);
  };

  const openEditTp = (tp: LearningObjective, parentCp: CurriculumElement | null) => {
    setTargetCp(parentCp);
    setEditingTp(tp);
    setTpForm({
      kode: tp.kode,
      tujuanText: tp.tujuanText,
      ipkText: tp.ipkText || '',
      alokasiJP: String(tp.alokasiJP),
      kktp: String(tp.kktp ?? db.settings.kktp),
      asesmen: tp.asesmen,
      semester: tp.semester,
    });
    setTpDrawerOpen(true);
  };

  const saveTp = (keepOpenForAnother = false) => {
    if (!targetCp && !editingTp) return;
    if (!tpForm.kode.trim() || !tpForm.tujuanText.trim()) {
      notify(`Kode dan rumusan ${labels.tujuan} wajib diisi.`, 'error');
      return;
    }
    const parent = targetCp;
    const payload: LearningObjective = {
      id: editingTp?.id || uid('tp'),
      classId: parent?.classId || editingTp?.classId || activeClass?.id || '',
      cpId: parent?.id || editingTp?.cpId,
      cpCode: parent?.cpCode || editingTp?.cpCode || '',
      phase: parent?.phase || editingTp?.phase || '',
      elemen: parent?.elemen || editingTp?.elemen || 'Umum',
      capaianText: parent?.capaianText || editingTp?.capaianText || '',
      kode: tpForm.kode.trim(),
      tujuanText: tpForm.tujuanText.trim(),
      ipkText: isK13 ? tpForm.ipkText.trim() : editingTp?.ipkText,
      alokasiJP: Math.max(1, Number(tpForm.alokasiJP) || 2),
      kktp: Math.min(100, Math.max(0, Number(tpForm.kktp) || db.settings.kktp)),
      asesmen: tpForm.asesmen.trim(),
      semester: tpForm.semester,
      bulanRencana: editingTp?.bulanRencana || [],
      mingguEfektif: editingTp?.mingguEfektif || [],
      orderIndex: editingTp?.orderIndex ?? filteredObjectives.length,
    };
    onUpsert(payload);

    if (keepOpenForAnother && parent) {
      setEditingTp(null);
      setTpForm((prev) => ({
        ...prev,
        kode: suggestNextTpCode(parent, 1),
        tujuanText: '',
        ipkText: '',
      }));
      notify(`${payload.kode} disimpan! Lanjut ketik ${labels.tujuan} berikutnya.`, 'success');
    } else {
      setTpDrawerOpen(false);
      notify(editingTp ? `${labels.tujuan} diperbarui.` : `${labels.tujuan} ditambahkan ke ${parent?.elemen || ''}.`, 'success');
    }
  };

  // --- AI Derivation for Specific CP Card ---
  const openAiForCp = (cp: CurriculumElement) => {
    if (!db.settings.ai.apiKey.trim()) {
      notify('API key AI belum diatur. Silakan atur di Pengaturan → AI (BYOK).', 'error');
      onNavigate('pengaturan', { tab: 'ai' });
      return;
    }
    const cls = db.classes.find((c) => c.id === cp.classId);
    setAiCp(cp);
    setAiForm({
      targetCount: '3',
      totalJP: String(Math.max(8, (cls?.jpPerMinggu || 4) * 6)),
    });
    setAiLoading(false);
  };

  const runDeriveAI = async () => {
    if (!aiCp) return;
    const cls = db.classes.find((c) => c.id === aiCp.classId) || activeClass;
    setAiLoading(true);
    try {
      const derived = await deriveObjectivesFromCPAI(db.settings.ai, {
        jenjang: db.settings.jenjang,
        tingkat: cls?.tingkat || '-',
        mapel: cls?.mapel || '-',
        cpCode: aiCp.cpCode,
        cpText: aiCp.capaianText,
        targetCount: Math.max(1, Math.min(12, Number(aiForm.targetCount) || 3)),
        totalJP: Math.max(2, Number(aiForm.totalJP) || 24),
        isK13,
      });
      if (derived.length === 0) {
        notify('AI tidak mengembalikan butir yang valid. Coba ulangi.', 'error');
        return;
      }
      const baseCount = (objectivesByCp.get(aiCp.id) || []).length;
      const isKi4 = aiCp.cpCode.toUpperCase().includes('KI-4') || aiCp.elemen.toLowerCase().includes('keterampilan');
      const kdFallback = isKi4 ? 'KD-4.' : 'KD-3.';
      const mapped: LearningObjective[] = derived.map((item, idx) => ({
        id: uid('tp'),
        classId: aiCp.classId,
        cpId: aiCp.id,
        cpCode: aiCp.cpCode,
        phase: aiCp.phase,
        elemen: aiCp.elemen,
        capaianText: aiCp.capaianText,
        kode: item.kode || `${isK13 ? kdFallback : 'TP-'}${baseCount + idx + 1}`,
        tujuanText: item.tujuanText || '',
        ipkText: item.ipkText || '',
        alokasiJP: Math.max(1, Number(item.alokasiJP) || 4),
        kktp: cls?.kktpOverride ?? db.settings.kktp,
        asesmen: item.asesmen || 'Formatif & Observasi',
        semester: item.semester === 'Genap' ? 'Genap' : db.settings.profile.semester,
        bulanRencana: [],
        mingguEfektif: [],
      }));
      onAddMany(mapped);
      setAiCp(null);
      notify(`${mapped.length} ${labels.tujuan} berhasil dibuat di bawah elemen "${aiCp.elemen}".`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menurunkan via AI.', 'error');
    } finally {
      setAiLoading(false);
    }
  };

  // --- ATP Reorder Helpers ---
  const moveRow = (tpId: string, delta: -1 | 1) => {
    const fullIds = filteredObjectives.map((o) => o.id);
    const visIdx = atpObjectives.findIndex((o) => o.id === tpId);
    const neighbor = atpObjectives[visIdx + delta];
    if (visIdx < 0 || !neighbor) return;
    const fromIdx = fullIds.indexOf(tpId);
    const toIdx = fullIds.indexOf(neighbor.id);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = fullIds.splice(fromIdx, 1);
    fullIds.splice(toIdx, 0, moved);
    onReorder(fullIds);
  };

  const handleDrop = (targetId: string) => {
    if (!dragId || dragId === targetId) {
      setDragId(null);
      setDragOverId(null);
      return;
    }
    const ids = filteredObjectives.map((o) => o.id);
    const fromIdx = ids.indexOf(dragId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx >= 0 && toIdx >= 0) {
      const [moved] = ids.splice(fromIdx, 1);
      ids.splice(toIdx, 0, moved);
      onReorder(ids);
      notify(`Urutan ${isK13 ? 'Silabus / IPK' : 'ATP'} diperbarui.`, 'info');
    }
    setDragId(null);
    setDragOverId(null);
  };

  return (
    <div className="space-y-5">
      {/* 2-Step Switcher + Primary Action */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#DCE6F3] bg-white p-4 shadow-[0_2px_10px_rgba(15,41,74,0.04)] lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 rounded-xl border border-[#E2EBF6] bg-[#F2F6FC] p-1">
            {(
              [
                {
                  id: 'susun',
                  label: isK13 ? '1. Susun KI & KD' : `1. Susun ${labels.capaian} & ${labels.tujuan}`,
                  count: filteredCapaian.length,
                },
                {
                  id: 'alur',
                  label: isK13 ? '2. Urutkan Silabus' : `2. Urutkan ${labels.alur}`,
                  count: filteredObjectives.length,
                },
              ] as const
            ).map((step) => {
              const active = stepMode === step.id;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setStepMode(step.id)}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all',
                    active
                      ? 'bg-[#2563EB] text-white shadow-[0_3px_8px_rgba(37,99,235,0.24)]'
                      : 'text-[#3B5980] hover:bg-white hover:text-[#0F2440]',
                  )}
                >
                  <span>{step.label}</span>
                  <span
                    className={cn(
                      'inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums leading-none',
                      active ? 'bg-white/25 text-white' : 'bg-[#E2EEFF] text-[#1D4ED8]',
                    )}
                  >
                    {step.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="hidden xl:flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 text-xs font-semibold tabular-nums text-[#1D4ED8]">
              Ganjil: {totalGanjilJP} JP
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#DDD0FA] bg-[#F5F3FF] px-2.5 py-1 text-xs font-semibold tabular-nums text-[#5B21B6]">
              Genap: {totalGenapJP} JP
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {stepMode === 'susun' ? (
            <button
              type="button"
              onClick={openNewCp}
              disabled={db.classes.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-[0_4px_12px_rgba(37,99,235,0.24)] transition-all hover:bg-[#1D4ED8] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Plus className="h-4 w-4" />
              Tambah {isK13 ? 'KI Baru' : 'Elemen / CP'}
            </button>
          ) : (
            <div className="inline-flex items-center gap-1 rounded-xl border border-[#D4E3FA] bg-[#EFF6FF] p-1">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'Ganjil', label: 'Ganjil' },
                  { id: 'Genap', label: 'Genap' },
                ] as const
              ).map((sem) => (
                <button
                  key={sem.id}
                  type="button"
                  onClick={() => setSemesterFilter(sem.id)}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-xs font-semibold transition-all',
                    semesterFilter === sem.id
                      ? 'bg-white text-[#1D4ED8] shadow-xs'
                      : 'text-[#3B5980] hover:text-[#0F2440]',
                  )}
                >
                  {sem.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Delete confirmations */}
      {pendingDeleteCp ? (
        <ConfirmBar
          message={`Hapus ${labels.capaian} "${pendingDeleteCp.elemen}" beserta seluruh ${labels.tujuan} di dalamnya?`}
          onConfirm={() => {
            onDeleteCapaian(pendingDeleteCp.id);
            setPendingDeleteCp(null);
            notify(`${labels.capaian} dan ${labels.tujuan} terkait dihapus.`, 'info');
          }}
          onCancel={() => setPendingDeleteCp(null)}
        />
      ) : null}

      {pendingDeleteTp ? (
        <ConfirmBar
          message={`Hapus ${labels.tujuan} ${pendingDeleteTp.kode}? Pemetaan Promes terkait juga akan dihapus.`}
          onConfirm={() => {
            onDelete(pendingDeleteTp.id);
            setPendingDeleteTp(null);
            notify(`${labels.tujuan} dihapus.`, 'info');
          }}
          onCancel={() => setPendingDeleteTp(null)}
        />
      ) : null}

      {/* Concise Guide Strip */}
      <div className="flex items-start sm:items-center gap-3 rounded-2xl border border-[#D4E3FA] bg-[#F0F6FF] px-4 py-3 text-xs text-[#1E3A5F]">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#D6E7FF] text-[#2563EB]">
          <Info className="h-4 w-4" />
        </div>
        {stepMode === 'susun' ? (
          <p className="leading-relaxed">
            <strong className="text-[#0F2440]">Cara mudah:</strong> Buat satu kartu untuk setiap{' '}
            {isK13 ? 'KI (mis. KI-3, KI-4)' : 'Elemen CP (mis. Bilangan, Aljabar, Geometri)'}, lalu tambahkan{' '}
            <strong>banyak {labels.tujuan}</strong> di dalam masing-masing kartu tanpa mengetik ulang {labels.capaian}.
          </p>
        ) : (
          <p className="leading-relaxed">
            <strong className="text-[#0F2440]">Cara menyusun {isK13 ? 'Silabus' : 'ATP'}:</strong> Seret baris atau klik panah untuk mengurutkan{' '}
            {labels.tujuan} lintas elemen dari awal hingga akhir tahun, lalu sesuaikan semester langsung di tabel.
          </p>
        )}
      </div>

      {/* STEP 1: Multi-CP/Elemen Cards with Multiple TPs Inside */}
      {stepMode === 'susun' ? (
        filteredCapaian.length === 0 && unlinkedObjectives.length === 0 ? (
          <div className="rounded-2xl border border-[#DCE6F3] bg-white p-4 shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
            <EmptyState
              icon={<Layers className="h-5 w-5 text-[#2563EB]" />}
              title={`Belum ada ${isK13 ? 'KI' : 'Elemen / CP'}`}
              description={`Mulai dengan menambahkan satu ${isK13 ? 'KI' : 'Elemen CP'} dari dokumen pemerintah, lalu tambahkan beberapa ${labels.tujuan} di dalamnya.`}
              actionLabel={`Tambah ${isK13 ? 'KI Baru' : 'Elemen / CP'}`}
              onAction={openNewCp}
            />
          </div>
        ) : (
          <div className="space-y-4">
            {filteredCapaian.map((cp) => {
              const children = objectivesByCp.get(cp.id) || [];
              const cpJP = children.reduce((s, o) => s + o.alokasiJP, 0);
              const cls = db.classes.find((c) => c.id === cp.classId);
              const isCollapsed = collapsedIds.has(cp.id);

              return (
                <div
                  key={cp.id}
                  className="overflow-hidden rounded-2xl border border-[#DCE6F3] bg-white shadow-[0_2px_10px_rgba(15,41,74,0.04)]"
                >
                  {/* Card Header: Elemen / CP */}
                  <div className="border-b border-[#D7E6FA] bg-[#EDF4FF] px-5 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => toggleCollapse(cp.id)}
                        className="flex flex-1 items-start gap-3 text-left min-w-0"
                      >
                        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-[#2563EB] border border-[#D4E3FA]">
                          {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </span>
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center rounded-lg bg-[#2563EB] px-2.5 py-0.5 text-xs font-bold tabular-nums text-white">
                              {cp.cpCode}
                            </span>
                            <h3 className="text-sm sm:text-base font-bold text-[#0F2440]">{cp.elemen}</h3>
                            <span className="inline-flex items-center rounded-full border border-[#CBD5E1] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]">
                              {cp.phase}
                            </span>
                            {cls ? (
                              <span className="inline-flex items-center rounded-full border border-[#BFDBFE] bg-[#DBEAFE] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                                {cls.nama}
                              </span>
                            ) : null}
                            <span className="inline-flex items-center rounded-full border border-[#BBF7D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-[#166534]">
                              {children.length} {labels.tujuan} · {cpJP} JP
                            </span>
                          </div>
                          <p
                            className={cn(
                              'text-xs sm:text-[13px] leading-relaxed text-[#334E6F]',
                              isCollapsed && 'line-clamp-1',
                            )}
                          >
                            {cp.capaianText}
                          </p>
                        </div>
                      </button>

                      <ActionMenu
                        compact
                        items={[
                          { label: `Edit ${labels.capaian} / Elemen`, onClick: () => openEditCp(cp) },
                          { label: `Turunkan ${labels.tujuan} (AI)`, onClick: () => openAiForCp(cp) },
                          { label: `Hapus ${labels.capaian}`, danger: true, onClick: () => setPendingDeleteCp(cp) },
                        ]}
                      />
                    </div>
                  </div>

                  {/* Card Body: Multiple TPs under this CP */}
                  {!isCollapsed ? (
                    <div>
                      {children.length === 0 ? (
                        <div className="px-5 py-7 text-center text-xs sm:text-sm text-[#4F6A8C]">
                          Belum ada {labels.tujuan} di elemen <strong className="text-[#0F2440]">{cp.elemen}</strong>. Tambahkan manual atau gunakan AI di bawah ini.
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[680px] text-sm">
                            <thead>
                              <tr className="border-b border-[#E2EBF6] bg-[#F2F6FC] text-left text-xs font-semibold text-[#4F6A8C]">
                                <th className="px-5 py-2.5 w-28">Kode</th>
                                <th className="px-3 py-2.5">
                                  Rumusan {labels.tujuan} {isK13 ? '& IPK' : ''}
                                </th>
                                <th className="px-3 py-2.5 w-28 text-center">Semester</th>
                                <th className="px-3 py-2.5 w-20 text-right">JP</th>
                                <th className="px-3 py-2.5 w-20 text-right">{isK13 ? 'KKM' : labels.ketuntasan}</th>
                                <th className="px-3 py-2.5 w-40">Asesmen</th>
                                <th className="px-4 py-2.5 w-12" />
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#EDF2F8]">
                              {children.map((tp) => (
                                <tr key={tp.id} className="bg-white transition-colors hover:bg-[#F8FBFF]">
                                  <td className="px-5 py-3.5 whitespace-nowrap">
                                    <span className="inline-flex rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-xs font-bold tabular-nums text-[#1D4ED8]">
                                      {tp.kode}
                                    </span>
                                  </td>
                                  <td className="px-3 py-3.5">
                                    <p className="text-xs sm:text-sm font-medium leading-snug text-[#0F2440]">
                                      {tp.tujuanText}
                                    </p>
                                    {isK13 && tp.ipkText ? (
                                      <p className="mt-1 text-[11px] text-[#4F6A8C]">
                                        <strong className="text-[#334E6F]">IPK:</strong> {tp.ipkText}
                                      </p>
                                    ) : null}
                                  </td>
                                  <td className="px-3 py-3.5 text-center">
                                    <span
                                      className={cn(
                                        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                                        tp.semester === 'Ganjil'
                                          ? 'border-[#BFDBFE] bg-[#DBEAFE] text-[#1D4ED8]'
                                          : 'border-[#DDD0FA] bg-[#EDE5FF] text-[#5B21B6]',
                                      )}
                                    >
                                      {tp.semester}
                                    </span>
                                  </td>
                                  <td className="px-3 py-3.5 text-right text-xs sm:text-sm font-bold tabular-nums text-[#0F2440]">
                                    {tp.alokasiJP}
                                  </td>
                                  <td className="px-3 py-3.5 text-right text-xs sm:text-sm font-semibold tabular-nums text-[#4F6A8C]">
                                    {tp.kktp ?? cls?.kktpOverride ?? db.settings.kktp}
                                  </td>
                                  <td className="px-3 py-3.5 text-xs text-[#4F6A8C]">{tp.asesmen || '-'}</td>
                                  <td className="px-4 py-3.5 text-right">
                                    <ActionMenu
                                      compact
                                      items={[
                                        { label: `Edit ${labels.tujuan}`, onClick: () => openEditTp(tp, cp) },
                                        { label: 'Hapus', danger: true, onClick: () => setPendingDeleteTp(tp) },
                                      ]}
                                    />
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {/* Direct Card Action Footer */}
                      <div className="flex flex-wrap items-center gap-2.5 border-t border-[#E6EEF8] bg-[#F8FBFF] px-5 py-3">
                        <button
                          type="button"
                          onClick={() => openNewTpForCp(cp)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD8EA] bg-white px-3.5 py-2 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-[#EFF6FF]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Tambah {labels.tujuan} di Elemen Ini
                        </button>
                        <button
                          type="button"
                          onClick={() => openAiForCp(cp)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#F2C97D] bg-[#FFFBEB] px-3.5 py-2 text-xs font-semibold text-[#9A5B0B] transition-colors hover:bg-[#FEF3C7]"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-[#D97706]" />
                          Turunkan {labels.tujuan} (AI)
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}

            {/* Legacy unlinked fallback (only shown if needed) */}
            {unlinkedObjectives.length > 0 ? (
              <div className="space-y-3 rounded-2xl border border-[#F6D7A8] bg-[#FFF9EE] p-5 shadow-[0_2px_8px_rgba(217,119,6,0.06)]">
                <p className="text-xs font-bold text-[#9A5B0B]">
                  {labels.tujuan} Lainnya ({unlinkedObjectives.length})
                </p>
                <div className="divide-y divide-[#F6D7A8]/70">
                  {unlinkedObjectives.map((tp) => (
                    <div key={tp.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                      <div>
                        <span className="mr-2 inline-flex rounded-md border border-[#BFDBFE] bg-white px-2 py-0.5 font-bold tabular-nums text-[#1D4ED8]">
                          {tp.kode}
                        </span>
                        <span className="font-medium text-[#0F2440]">{tp.tujuanText}</span>
                      </div>
                      <ActionMenu
                        compact
                        items={[
                          { label: 'Edit', onClick: () => openEditTp(tp, null) },
                          { label: 'Hapus', danger: true, onClick: () => setPendingDeleteTp(tp) },
                        ]}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )
      ) : (
        /* STEP 2: Flat Sequential Cross-Element ATP / Silabus Ordering */
        atpObjectives.length === 0 ? (
          <div className="rounded-2xl border border-[#DCE6F3] bg-white p-4 shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
            <EmptyState
              icon={<BookOpen className="h-5 w-5 text-[#2563EB]" />}
              title={`Belum ada ${labels.tujuan} untuk diurutkan`}
              description={`Tambahkan ${labels.tujuan} pada tab 1 terlebih dahulu, lalu urutkan alur mengajarnya di sini.`}
              actionLabel="Kembali ke Langkah 1"
              onAction={() => setStepMode('susun')}
            />
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-[#DCE6F3] bg-white shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D7E6FA] bg-[#EDF4FF] px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2563EB] text-white">
                  <BookOpen className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#0F2440]">
                    Urutan {isK13 ? 'Silabus / IPK' : labels.alur}
                  </h3>
                  <p className="text-[11px] text-[#4F6A8C]">
                    Seret baris untuk mengatur urutan mengajar sepanjang tahun ajaran
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center rounded-full border border-[#BFDBFE] bg-white px-3 py-1 text-xs font-bold tabular-nums text-[#1D4ED8]">
                {atpObjectives.length} Butir
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-sm">
                <thead>
                  <tr className="border-b border-[#E2EBF6] bg-[#F2F6FC] text-left text-xs font-semibold text-[#4F6A8C]">
                    <th className="px-3 py-3 w-20 text-center">Urut</th>
                    <th className="px-3 py-3 w-28">Kode</th>
                    <th className="px-3 py-3 w-36">Elemen</th>
                    <th className="px-3 py-3">{labels.tujuan}</th>
                    <th className="px-3 py-3 w-32 text-center">Semester</th>
                    <th className="px-3 py-3 w-16 text-right">JP</th>
                    <th className="px-4 py-3 w-20 text-right">{isK13 ? 'KKM' : labels.ketuntasan}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF2F8]">
                  {atpObjectives.map((obj, idx) => (
                    <tr
                      key={obj.id}
                      draggable
                      onDragStart={() => setDragId(obj.id)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dragOverId !== obj.id) setDragOverId(obj.id);
                      }}
                      onDragLeave={() => {
                        if (dragOverId === obj.id) setDragOverId(null);
                      }}
                      onDrop={() => handleDrop(obj.id)}
                      onDragEnd={() => {
                        setDragId(null);
                        setDragOverId(null);
                      }}
                      className={cn(
                        'bg-white transition-colors hover:bg-[#F8FBFF]',
                        dragId === obj.id && 'opacity-50',
                        dragOverId === obj.id && 'bg-[#EFF6FF] border-t-2 border-t-[#2563EB]',
                      )}
                    >
                      <td className="px-2 py-3">
                        <div className="flex items-center justify-center gap-0.5 text-[#647E9E]">
                          <span
                            className="cursor-grab rounded-lg p-1 hover:bg-[#EFF6FF] hover:text-[#2563EB] active:cursor-grabbing"
                            title="Seret untuk mengurutkan"
                          >
                            <GripVertical className="h-4 w-4" />
                          </span>
                          <div className="flex flex-col">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveRow(obj.id, -1)}
                              aria-label="Naikkan urutan"
                              className="rounded p-0.5 hover:bg-[#DBEAFE] hover:text-[#1D4ED8] disabled:opacity-30"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === atpObjectives.length - 1}
                              onClick={() => moveRow(obj.id, 1)}
                              aria-label="Turunkan urutan"
                              className="rounded p-0.5 hover:bg-[#DBEAFE] hover:text-[#1D4ED8] disabled:opacity-30"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold tabular-nums text-[#647E9E]">{idx + 1}.</span>
                          <span className="inline-flex rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-xs font-bold tabular-nums text-[#1D4ED8]">
                            {obj.kode}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <span className="inline-flex rounded-full border border-[#E2E8F0] bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]">
                          {obj.elemen}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-xs sm:text-sm font-medium leading-snug text-[#0F2440]">
                        {obj.tujuanText}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <select
                          aria-label={`Semester ${obj.kode}`}
                          className="rounded-xl border border-[#D5E1F0] bg-[#F8FBFF] px-2.5 py-1.5 text-xs font-semibold text-[#0F2440] transition-colors hover:border-[#93B8EA] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                          value={obj.semester}
                          onChange={(e) => {
                            onUpdateSemester(obj.id, e.target.value as 'Ganjil' | 'Genap');
                            notify(`${obj.kode} dipindah ke Semester ${e.target.value}.`, 'info');
                          }}
                        >
                          <option value="Ganjil">Ganjil</option>
                          <option value="Genap">Genap</option>
                        </select>
                      </td>
                      <td className="px-3 py-3 text-right font-bold tabular-nums text-[#0F2440]">
                        {obj.alokasiJP}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#4F6A8C]">
                        {obj.kktp ?? db.settings.kktp}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-[#D4E3FA] bg-[#EDF4FF] text-xs font-bold text-[#1E3A5F]">
                    <td colSpan={5} className="px-4 py-3 text-right tabular-nums">
                      Total JP (Ganjil {totalGanjilJP} JP · Genap {totalGenapJP} JP)
                    </td>
                    <td className="px-3 py-3 text-right text-sm font-extrabold tabular-nums text-[#1D4ED8]">
                      {totalGanjilJP + totalGenapJP}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )
      )}

      {/* Drawer 1: Add/Edit CP / Elemen (KI) */}
      <Drawer
        open={cpDrawerOpen}
        onClose={() => setCpDrawerOpen(false)}
        title={editingCp ? `Edit ${isK13 ? 'KI' : 'Elemen / CP'}` : `Tambah ${isK13 ? 'KI Baru' : 'Elemen / CP Baru'}`}
        subtitle={`Salin teks resmi ${labels.capaian} per elemen satu kali saja`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCpDrawerOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" onClick={saveCp}>
              Simpan {isK13 ? 'KI' : 'Elemen / CP'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Kelas / Rombel Acuan" required>
            <Select
              value={cpForm.classId}
              onChange={(e) => setCpForm({ ...cpForm, classId: e.target.value })}
            >
              {db.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  Kelas {c.nama} ({c.tingkat}) — {c.mapel}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Kode ${labels.capaian}`}>
              <Input
                value={cpForm.cpCode}
                onChange={(e) => setCpForm({ ...cpForm, cpCode: e.target.value })}
                placeholder={isK13 ? 'KI-3' : 'CP-MAT-D.1'}
              />
            </Field>
            <Field label={isK13 ? 'Ranah / Aspek' : 'Fase'}>
              <Input
                value={cpForm.phase}
                onChange={(e) => setCpForm({ ...cpForm, phase: e.target.value })}
                placeholder={isK13 ? 'Pengetahuan' : 'Fase D'}
              />
            </Field>
          </div>
          <Field label="Nama Elemen / Lingkup Materi" required>
            <Input
              value={cpForm.elemen}
              onChange={(e) => setCpForm({ ...cpForm, elemen: e.target.value })}
              placeholder={isK13 ? 'Contoh: Pengetahuan' : 'Contoh: Bilangan / Aljabar / Geometri'}
            />
          </Field>
          <Field label={`Teks Resmi ${labels.capaian}`} required>
            <Textarea
              rows={5}
              value={cpForm.capaianText}
              onChange={(e) => setCpForm({ ...cpForm, capaianText: e.target.value })}
              placeholder={`Tempelkan narasi ${isK13 ? 'KI' : 'CP'} resmi dari pemerintah/BSKAP di sini...`}
            />
          </Field>
        </div>
      </Drawer>

      {/* Drawer 2: Add/Edit TP / KD (Fast, Pre-Linked to Selected CP Card) */}
      <Drawer
        open={tpDrawerOpen}
        onClose={() => setTpDrawerOpen(false)}
        title={editingTp ? `Edit ${labels.tujuan} ${editingTp.kode}` : `Tambah ${labels.tujuan}`}
        subtitle={targetCp ? `Elemen: ${targetCp.elemen} (${targetCp.cpCode})` : undefined}
        footer={
          <div className="flex flex-wrap items-center justify-end gap-2 w-full">
            <Button variant="secondary" onClick={() => setTpDrawerOpen(false)}>
              Tutup
            </Button>
            {!editingTp && targetCp ? (
              <Button variant="secondary" onClick={() => saveTp(true)}>
                Simpan &amp; Tambah Lagi
              </Button>
            ) : null}
            <Button variant="primary" onClick={() => saveTp(false)}>
              Simpan
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {targetCp ? (
            <div className="rounded-xl border border-[#D4E3FA] bg-[#F0F6FF] p-3.5 text-xs text-[#334E6F]">
              <p className="mb-0.5 font-bold text-[#0F2440]">
                {targetCp.cpCode} · {targetCp.elemen} ({targetCp.phase})
              </p>
              <p className="line-clamp-2">{targetCp.capaianText}</p>
            </div>
          ) : null}

          <Field label={`Kode ${labels.tujuan}`} required>
            <Input
              value={tpForm.kode}
              onChange={(e) => setTpForm({ ...tpForm, kode: e.target.value })}
              placeholder={isK13 ? 'KD-3.1' : 'TP-7.1'}
            />
          </Field>

          <Field
            label={`Rumusan ${labels.tujuan}`}
            hint="Memuat kompetensi + materi"
            required
          >
            <Textarea
              rows={3}
              value={tpForm.tujuanText}
              onChange={(e) => setTpForm({ ...tpForm, tujuanText: e.target.value })}
              placeholder="Contoh: Peserta didik mampu menghitung luas bangun datar gabungan dalam masalah sehari-hari."
            />
          </Field>

          {isK13 ? (
            <Field label="Indikator Pencapaian Kompetensi (IPK)">
              <Textarea
                rows={2}
                value={tpForm.ipkText}
                onChange={(e) => setTpForm({ ...tpForm, ipkText: e.target.value })}
              />
            </Field>
          ) : null}

          <div className="grid grid-cols-3 gap-3">
            <Field label="Semester">
              <Select
                value={tpForm.semester}
                onChange={(e) => setTpForm({ ...tpForm, semester: e.target.value as 'Ganjil' | 'Genap' })}
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </Select>
            </Field>
            <Field label="Alokasi (JP)">
              <Input
                type="number"
                min={1}
                value={tpForm.alokasiJP}
                onChange={(e) => setTpForm({ ...tpForm, alokasiJP: e.target.value })}
              />
            </Field>
            <Field label={isK13 ? 'KKM' : labels.ketuntasan}>
              <Input
                type="number"
                min={0}
                max={100}
                value={tpForm.kktp}
                onChange={(e) => setTpForm({ ...tpForm, kktp: e.target.value })}
              />
            </Field>
          </div>

          <Field label="Teknik Asesmen">
            <Input
              value={tpForm.asesmen}
              onChange={(e) => setTpForm({ ...tpForm, asesmen: e.target.value })}
              placeholder="Contoh: Observasi, LKPD, Tes Tertulis"
            />
          </Field>
        </div>
      </Drawer>

      {/* AI Modal Bound to Specific CP / Elemen */}
      {aiCp ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-[#0F2440]/40 backdrop-blur-[2px]" onClick={() => !aiLoading && setAiCp(null)} />
          <div className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-[#DCE6F3] bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#F3DEB8] bg-[#FFF8EB] px-5 py-4">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDE4B8] text-[#D97706]">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#0F2440]">
                    Turunkan {labels.tujuan} Otomatis (AI)
                  </h3>
                  <p className="mt-0.5 text-xs text-[#9A5B0B]">
                    Elemen: <strong>{aiCp.elemen}</strong> ({aiCp.cpCode})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !aiLoading && setAiCp(null)}
                className="rounded-lg p-1 text-[#9A5B0B] hover:bg-[#FEF3C7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="max-h-28 overflow-y-auto rounded-xl border border-[#D4E3FA] bg-[#F8FBFF] p-3 text-xs leading-relaxed text-[#334E6F]">
                {aiCp.capaianText}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label={`Jumlah ${labels.tujuan}`}>
                  <Input
                    type="number"
                    min={1}
                    max={12}
                    value={aiForm.targetCount}
                    onChange={(e) => setAiForm({ ...aiForm, targetCount: e.target.value })}
                  />
                </Field>
                <Field label="Target Total JP">
                  <Input
                    type="number"
                    min={2}
                    value={aiForm.totalJP}
                    onChange={(e) => setAiForm({ ...aiForm, totalJP: e.target.value })}
                  />
                </Field>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-[#E6EEF8] bg-[#F8FBFF] px-5 py-3.5">
              <button
                type="button"
                onClick={() => setAiCp(null)}
                disabled={aiLoading}
                className="rounded-xl border border-[#CBD8EA] bg-white px-4 py-2 text-xs font-semibold text-[#334E6F] transition-colors hover:bg-[#EFF6FF] disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={runDeriveAI}
                disabled={aiLoading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(37,99,235,0.24)] transition-all hover:bg-[#1D4ED8] disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {aiLoading ? 'Menyusun...' : `Buat ${aiForm.targetCount} ${labels.tujuan}`}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
