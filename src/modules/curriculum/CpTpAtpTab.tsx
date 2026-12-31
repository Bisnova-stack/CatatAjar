import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronDown,
  ChevronRight,
  GripVertical,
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
    // Ensure newly added CP starts expanded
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
      {/* Simple 2-Step Switcher + Primary Action */}
      <Card className="p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedTabs
            tabs={[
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
            ]}
            active={stepMode}
            onChange={(v) => setStepMode(v as 'susun' | 'alur')}
          />
          <div className="hidden xl:flex items-center gap-1.5 text-xs text-[#4F6A8C]">
            <span>Ganjil: <strong className="font-mono text-[#183153]">{totalGanjilJP} JP</strong></span>
            <span>·</span>
            <span>Genap: <strong className="font-mono text-[#183153]">{totalGenapJP} JP</strong></span>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {stepMode === 'susun' ? (
            <Button variant="primary" size="sm" onClick={openNewCp} disabled={db.classes.length === 0}>
              <Plus className="h-3.5 w-3.5" />
              Tambah {isK13 ? 'KI Baru' : 'Elemen / CP'}
            </Button>
          ) : (
            <SegmentedTabs
              tabs={[
                { id: 'all', label: 'Semua' },
                { id: 'Ganjil', label: 'Ganjil' },
                { id: 'Genap', label: 'Genap' },
              ]}
              active={semesterFilter}
              onChange={(v) => setSemesterFilter(v as 'all' | 'Ganjil' | 'Genap')}
            />
          )}
        </div>
      </Card>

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
      <div className="rounded-lg border border-[#93B8EA]/70 bg-[#D5E5FA]/50 px-4 py-2.5 text-xs text-[#1E40AF]">
        {stepMode === 'susun' ? (
          <span>
            <strong>Cara mudah:</strong> Buat satu kartu untuk setiap{' '}
            {isK13 ? 'KI (mis. KI-3, KI-4)' : 'Elemen CP (mis. Bilangan, Aljabar, Geometri)'}, lalu tambahkan{' '}
            <strong>banyak {labels.tujuan}</strong> di dalam masing-masing kartu tanpa mengetik ulang {labels.capaian}.
          </span>
        ) : (
          <span>
            <strong>Cara menyusun {isK13 ? 'Silabus' : 'ATP'}:</strong> Seret baris atau klik panah untuk mengurutkan{' '}
            {labels.tujuan} lintas elemen dari awal hingga akhir tahun, lalu sesuaikan semester langsung di tabel.
          </span>
        )}
      </div>

      {/* STEP 1: Multi-CP/Elemen Cards with Multiple TPs Inside */}
      {stepMode === 'susun' ? (
        filteredCapaian.length === 0 && unlinkedObjectives.length === 0 ? (
          <EmptyState
            icon={<Layers className="h-5 w-5" />}
            title={`Belum ada ${isK13 ? 'KI' : 'Elemen / CP'}`}
            description={`Mulai dengan menambahkan satu ${isK13 ? 'KI' : 'Elemen CP'} dari dokumen pemerintah, lalu tambahkan beberapa ${labels.tujuan} di dalamnya.`}
            actionLabel={`Tambah ${isK13 ? 'KI Baru' : 'Elemen / CP'}`}
            onAction={openNewCp}
          />
        ) : (
          <div className="space-y-4">
            {filteredCapaian.map((cp) => {
              const children = objectivesByCp.get(cp.id) || [];
              const cpJP = children.reduce((s, o) => s + o.alokasiJP, 0);
              const cls = db.classes.find((c) => c.id === cp.classId);
              const isCollapsed = collapsedIds.has(cp.id);

              return (
                <Card key={cp.id} className="overflow-hidden">
                  {/* Card Header: Elemen / CP */}
                  <div className="bg-[#DCE7F5]/70 border-b border-[#BFD2EA]/80 px-5 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => toggleCollapse(cp.id)}
                        className="flex items-start gap-2.5 text-left min-w-0 flex-1"
                      >
                        <span className="mt-0.5 text-[#647E9E] shrink-0">
                          {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </span>
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-[#1E40AF] bg-[#D5E5FA] border border-[#93B8EA] rounded px-2 py-0.5">
                              {cp.cpCode}
                            </span>
                            <h3 className="text-sm font-semibold text-[#0F2440]">{cp.elemen}</h3>
                            <StatusBadge tone="slate">{cp.phase}</StatusBadge>
                            {cls ? <StatusBadge tone="blue">{cls.nama}</StatusBadge> : null}
                            <span className="text-xs text-[#4F6A8C] font-mono">
                              {children.length} {labels.tujuan} · {cpJP} JP
                            </span>
                          </div>
                          <p className={cn('text-xs text-[#334E6F] leading-relaxed', isCollapsed && 'line-clamp-1')}>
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
                        <div className="px-5 py-6 text-center text-xs text-[#4F6A8C]">
                          Belum ada {labels.tujuan} di elemen <strong>{cp.elemen}</strong>. Tambahkan manual atau gunakan AI di bawah ini.
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[680px] text-sm">
                            <thead>
                              <tr className="border-b border-[#BFD2EA]/70 bg-[#F2F6FC] text-left text-[11px] font-medium text-[#4F6A8C]">
                                <th className="px-5 py-2.5 w-24">Kode</th>
                                <th className="px-3 py-2.5">
                                  Rumusan {labels.tujuan} {isK13 ? '& IPK' : ''}
                                </th>
                                <th className="px-3 py-2.5 w-24 text-center">Semester</th>
                                <th className="px-3 py-2.5 w-16 text-right">JP</th>
                                <th className="px-3 py-2.5 w-16 text-right">{isK13 ? 'KKM' : labels.ketuntasan}</th>
                                <th className="px-3 py-2.5 w-36">Asesmen</th>
                                <th className="px-4 py-2.5 w-12" />
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#BFD2EA]/70">
                              {children.map((tp) => (
                                <tr key={tp.id} className="hover:bg-[#DCE7F5]/80">
                                  <td className="px-5 py-3 font-mono text-xs font-semibold text-[#1E40AF] whitespace-nowrap">
                                    {tp.kode}
                                  </td>
                                  <td className="px-3 py-3">
                                    <p className="text-[#0F2440] leading-snug text-xs sm:text-sm">{tp.tujuanText}</p>
                                    {isK13 && tp.ipkText ? (
                                      <p className="text-[11px] text-[#4F6A8C] mt-1">
                                        <strong>IPK:</strong> {tp.ipkText}
                                      </p>
                                    ) : null}
                                  </td>
                                  <td className="px-3 py-3 text-center">
                                    <StatusBadge tone={tp.semester === 'Ganjil' ? 'blue' : 'slate'}>
                                      {tp.semester}
                                    </StatusBadge>
                                  </td>
                                  <td className="px-3 py-3 text-right font-mono tabular-nums text-xs font-medium text-[#0F2440]">
                                    {tp.alokasiJP}
                                  </td>
                                  <td className="px-3 py-3 text-right font-mono tabular-nums text-xs text-[#334E6F]">
                                    {tp.kktp ?? cls?.kktpOverride ?? db.settings.kktp}
                                  </td>
                                  <td className="px-3 py-3 text-xs text-[#4F6A8C]">{tp.asesmen || '-'}</td>
                                  <td className="px-4 py-3 text-right">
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
                      <div className="flex flex-wrap items-center gap-2 border-t border-[#BFD2EA]/80 bg-[#DCE7F5]/40 px-5 py-3">
                        <Button size="sm" variant="secondary" onClick={() => openNewTpForCp(cp)}>
                          <Plus className="h-3.5 w-3.5 text-[#1D4ED8]" />
                          Tambah {labels.tujuan} di Elemen Ini
                        </Button>
                        <Button size="sm" variant="ai" onClick={() => openAiForCp(cp)}>
                          <Sparkles className="h-3.5 w-3.5" />
                          Turunkan {labels.tujuan} (AI)
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </Card>
              );
            })}

            {/* Legacy unlinked fallback (only shown if needed) */}
            {unlinkedObjectives.length > 0 ? (
              <Card className="p-5 space-y-3 border-[#F2CA7E] bg-[#FDECC8]/20">
                <p className="text-xs font-semibold text-[#8A4B08]">
                  {labels.tujuan} Lainnya ({unlinkedObjectives.length})
                </p>
                <div className="divide-y divide-amber-200/60">
                  {unlinkedObjectives.map((tp) => (
                    <div key={tp.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                      <div>
                        <span className="font-mono font-semibold text-[#1E40AF] mr-2">{tp.kode}</span>
                        <span className="text-[#183153]">{tp.tujuanText}</span>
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
              </Card>
            ) : null}
          </div>
        )
      ) : (
        /* STEP 2: Flat Sequential Cross-Element ATP / Silabus Ordering */
        atpObjectives.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-5 w-5" />}
            title={`Belum ada ${labels.tujuan} untuk diurutkan`}
            description={`Tambahkan ${labels.tujuan} pada tab 1 terlebih dahulu, lalu urutkan alur mengajarnya di sini.`}
            actionLabel={`Kembali ke Langkah 1`}
            onAction={() => setStepMode('susun')}
          />
        ) : (
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-sm">
              <thead>
                <tr className="border-b border-[#BFD2EA] bg-[#DCE7F5]/80 text-left text-xs font-medium text-[#4F6A8C]">
                  <th className="px-3 py-3 w-20 text-center">Urut</th>
                  <th className="px-3 py-3 w-24">Kode</th>
                  <th className="px-3 py-3 w-32">Elemen</th>
                  <th className="px-3 py-3">{labels.tujuan}</th>
                  <th className="px-3 py-3 w-32 text-center">Semester</th>
                  <th className="px-3 py-3 w-16 text-right">JP</th>
                  <th className="px-3 py-3 w-16 text-right">{isK13 ? 'KKM' : labels.ketuntasan}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#BFD2EA]/80">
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
                      'transition-colors hover:bg-[#DCE7F5]',
                      dragId === obj.id && 'opacity-50',
                      dragOverId === obj.id && 'bg-[#D5E5FA]/60 border-t-2 border-t-[#1D4ED8]',
                    )}
                  >
                    <td className="px-2 py-3">
                      <div className="flex items-center justify-center gap-0.5 text-[#647E9E]">
                        <span className="cursor-grab active:cursor-grabbing p-1 hover:text-[#243D5C]" title="Seret untuk mengurutkan">
                          <GripVertical className="h-4 w-4" />
                        </span>
                        <div className="flex flex-col">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveRow(obj.id, -1)}
                            aria-label="Naikkan urutan"
                            className="rounded p-0.5 hover:bg-[#BFD2EA] hover:text-[#0F2440] disabled:opacity-30"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === atpObjectives.length - 1}
                            onClick={() => moveRow(obj.id, 1)}
                            aria-label="Turunkan urutan"
                            className="rounded p-0.5 hover:bg-[#BFD2EA] hover:text-[#0F2440] disabled:opacity-30"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 font-mono text-xs font-semibold text-[#1E40AF] whitespace-nowrap">
                      {idx + 1}. {obj.kode}
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge tone="slate">{obj.elemen}</StatusBadge>
                    </td>
                    <td className="px-3 py-3 text-xs sm:text-sm text-[#0F2440] leading-snug">
                      {obj.tujuanText}
                    </td>
                    <td className="px-3 py-3 text-center">
                      <Select
                        aria-label={`Semester ${obj.kode}`}
                        className="min-h-[32px] py-1 text-xs"
                        value={obj.semester}
                        onChange={(e) => {
                          onUpdateSemester(obj.id, e.target.value as 'Ganjil' | 'Genap');
                          notify(`${obj.kode} dipindah ke Semester ${e.target.value}.`, 'info');
                        }}
                      >
                        <option value="Ganjil">Ganjil</option>
                        <option value="Genap">Genap</option>
                      </Select>
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums font-medium text-[#0F2440]">
                      {obj.alokasiJP}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-[#334E6F]">
                      {obj.kktp ?? db.settings.kktp}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#DCE7F5] border-t border-[#BFD2EA] text-xs font-semibold text-[#243D5C]">
                  <td colSpan={5} className="px-4 py-3 text-right">
                    Total JP (Ganjil {totalGanjilJP} JP · Genap {totalGenapJP} JP)
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-[#1E40AF]">
                    {totalGanjilJP + totalGenapJP}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </Card>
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
            <div className="rounded-lg border border-[#BFD2EA] bg-[#DCE7F5] p-3 text-xs text-[#334E6F]">
              <p className="font-semibold text-[#183153] mb-0.5">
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
          <div className="fixed inset-0 bg-[#0F2440]/30" onClick={() => !aiLoading && setAiCp(null)} />
          <div className="relative z-10 w-full max-w-md rounded-xl border border-[#BFD2EA] bg-[#F2F6FC] shadow-lg">
            <div className="flex items-start justify-between border-b border-[#BFD2EA] px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-[#0F2440] flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-[#1D4ED8]" />
                  Turunkan {labels.tujuan} Otomatis (AI)
                </h3>
                <p className="text-xs text-[#4F6A8C] mt-0.5">
                  Elemen: <strong>{aiCp.elemen}</strong> ({aiCp.cpCode})
                </p>
              </div>
              <button
                type="button"
                onClick={() => !aiLoading && setAiCp(null)}
                className="rounded-lg p-1 text-[#647E9E] hover:bg-[#D3E1F4] hover:text-[#183153]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="rounded-lg border border-[#BFD2EA] bg-[#DCE7F5] p-3 text-xs text-[#334E6F] max-h-28 overflow-y-auto">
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
            <div className="flex items-center justify-end gap-2 border-t border-[#BFD2EA] bg-[#DCE7F5] px-5 py-3 rounded-b-xl">
              <Button variant="secondary" size="sm" onClick={() => setAiCp(null)} disabled={aiLoading}>
                Batal
              </Button>
              <Button variant="primary" size="sm" onClick={runDeriveAI} disabled={aiLoading}>
                <Sparkles className="h-3.5 w-3.5" />
                {aiLoading ? 'Menyusun...' : `Buat ${aiForm.targetCount} ${labels.tujuan}`}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
