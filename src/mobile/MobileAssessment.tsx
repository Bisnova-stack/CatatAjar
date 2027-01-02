import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  FileText,
  Plus,
  Printer,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AppDatabase,
  DifficultyLevel,
  ExamKind,
  QuestionItem,
  QuestionType,
  StudentGradeRow,
  ToastMessage,
} from '../types/app';
import {
  buildSmartReportDescription,
  computeFinalScore,
  getMasteryStatus,
  getParallelObjectivesForClass,
  uid,
} from '../utils/grades';
import {
  exportGradesPdf,
  exportGradesXlsx,
  exportQuestionsDocx,
  exportQuestionsPdf,
} from '../services/exportService';
import {
  generateBatchReportDescriptionsAI,
  generateQuestionsAI,
  generateReportDescriptionAI,
} from '../services/aiService';
import { cn } from '../components/ui/primitives';
import {
  MobileConfirm,
  MobileEmpty,
  MobileFilterTrigger,
  MobileSegmented,
  MobileSheet,
  mBtnPrimaryCls,
  mBtnSecondaryCls,
  mCardCls,
  mInputCls,
  mLabelCls,
  mSelectCls,
  mTextareaCls,
} from './ui';

interface MobileAssessmentProps {
  db: AppDatabase;
  initialTab?: string;
  onUpdate: (updater: (prev: AppDatabase) => AppDatabase) => void;
  notify: (title: string, tone?: ToastMessage['tone']) => void;
}

type AssessmentTab = 'nilai' | 'soal' | 'rapor';
type MetricSelection =
  | { kind: 'tp'; id: string; label: string }
  | { kind: 'field'; field: 'formatif' | 'sts' | 'sas' | 'tugas' | 'praktik' | 'sumatif'; label: string }
  | { kind: 'rekap'; label: string };

export const MobileAssessment: React.FC<MobileAssessmentProps> = ({
  db,
  initialTab,
  onUpdate,
  notify,
}) => {
  const isMerdeka =
    db.settings.curriculumPreset === 'merdeka' || db.settings.curriculumPreset === 'kemenag';

  const [tab, setTab] = useState<AssessmentTab>(
    initialTab === 'soal' || initialTab === 'rapor' ? initialTab : 'nilai',
  );
  const [classId, setClassId] = useState<string>(db.classes[0]?.id || '');
  const [search, setSearch] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);

  // Single-metric selector for vertical score input
  const [metricKey, setMetricKey] = useState<string>('');

  // Question bank state
  const [examFilter, setExamFilter] = useState<'Semua' | ExamKind>('Semua');
  const [expandedQId, setExpandedQId] = useState<string | null>(null);
  const [qSheetOpen, setQSheetOpen] = useState(false);
  const [qAiOpen, setQAiOpen] = useState(false);
  const [qBusy, setQBusy] = useState(false);
  const [qForm, setQForm] = useState({
    examKind: 'Ulangan Harian' as ExamKind,
    type: 'Pilihan Ganda' as QuestionType,
    difficulty: 'Sedang' as DifficultyLevel,
    objectiveId: '',
    indikatorKisi: '',
    pertanyaan: '',
    opsiA: '',
    opsiB: '',
    opsiC: '',
    opsiD: '',
    kunciJawaban: '',
    skor: '10',
  });
  const [qAiForm, setQAiForm] = useState({
    examKind: 'Ulangan Harian' as ExamKind,
    type: 'Pilihan Ganda' as QuestionType,
    difficulty: 'Sedang' as DifficultyLevel,
    materi: '',
    jumlah: '5',
  });
  const [deleteQId, setDeleteQId] = useState<string | null>(null);

  // Report description AI state
  const [raporBusyId, setRaporBusyId] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);

  const activeClassId =
    db.classes.some((c) => c.id === classId) ? classId : db.classes[0]?.id || '';
  const activeClass = useMemo(
    () => db.classes.find((c) => c.id === activeClassId),
    [db.classes, activeClassId],
  );
  const kktp = activeClass?.kktpOverride ?? db.settings.kktp;

  const students = useMemo(
    () =>
      db.students
        .filter((s) => s.classId === activeClassId)
        .sort((a, b) => a.nama.localeCompare(b.nama)),
    [db.students, activeClassId],
  );

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => !q || s.nama.toLowerCase().includes(q) || s.nis.toLowerCase().includes(q));
  }, [students, search]);

  const classObjectives = useMemo(
    () =>
      getParallelObjectivesForClass(
        db.objectives,
        db.classes,
        activeClass,
        db.settings.profile.semester,
      ),
    [db.objectives, db.classes, activeClass, db.settings.profile.semester],
  );

  const tpIds = useMemo(() => classObjectives.map((o) => o.id), [classObjectives]);

  const gradeMap = useMemo(() => {
    const m = new Map<string, StudentGradeRow>();
    db.grades
      .filter((g) => g.classId === activeClassId)
      .forEach((g) => m.set(g.studentId, g));
    return m;
  }, [db.grades, activeClassId]);

  const metrics: Array<{ key: string; spec: MetricSelection }> = useMemo(() => {
    if (isMerdeka) {
      return [
        ...classObjectives.map((o, idx) => ({
          key: `tp:${o.id}`,
          spec: { kind: 'tp' as const, id: o.id, label: o.kode || `${db.settings.labels.tujuan} ${idx + 1}` },
        })),
        {
          key: 'field:formatif',
          spec: { kind: 'field' as const, field: 'formatif' as const, label: db.settings.labels.ulanganHarian },
        },
        {
          key: 'field:sts',
          spec: { kind: 'field' as const, field: 'sts' as const, label: db.settings.labels.ujianTengah },
        },
        {
          key: 'field:sas',
          spec: { kind: 'field' as const, field: 'sas' as const, label: db.settings.labels.ujianAkhir },
        },
        { key: 'rekap', spec: { kind: 'rekap' as const, label: 'Rekap' } },
      ];
    }
    return [
      { key: 'field:tugas', spec: { kind: 'field' as const, field: 'tugas' as const, label: 'Tugas' } },
      { key: 'field:praktik', spec: { kind: 'field' as const, field: 'praktik' as const, label: 'Praktik' } },
      { key: 'field:formatif', spec: { kind: 'field' as const, field: 'formatif' as const, label: db.settings.labels.ulanganHarian } },
      { key: 'field:sumatif', spec: { kind: 'field' as const, field: 'sumatif' as const, label: 'Sumatif' } },
      { key: 'rekap', spec: { kind: 'rekap' as const, label: 'Rekap' } },
    ];
  }, [isMerdeka, classObjectives, db.settings.labels]);

  const activeMetric =
    metrics.find((m) => m.key === metricKey) || metrics[0];

  const stats = useMemo(() => {
    let scored = 0;
    let sum = 0;
    let tuntas = 0;
    students.forEach((s) => {
      const g = gradeMap.get(s.id);
      const na = g
        ? computeFinalScore(g, db.settings.weights, {
            mode: isMerdeka ? 'merdeka' : 'legacy',
            tpIds,
          })
        : null;
      if (na !== null) {
        scored += 1;
        sum += na;
        if (na >= kktp) tuntas += 1;
      }
    });
    return {
      total: students.length,
      scored,
      avg: scored > 0 ? Math.round(sum / scored) : null,
      tuntasPct: scored > 0 ? Math.round((tuntas / scored) * 100) : null,
    };
  }, [students, gradeMap, db.settings.weights, isMerdeka, tpIds, kktp]);

  const updateGradeValue = (studentId: string, raw: string) => {
    if (!activeClassId || activeMetric.spec.kind === 'rekap') return;
    const cleaned = raw.trim();
    const num = cleaned === '' ? null : Math.max(0, Math.min(100, Number(cleaned)));
    if (cleaned !== '' && Number.isNaN(num as number)) return;

    onUpdate((prev) => {
      const existing = prev.grades.find(
        (g) => g.classId === activeClassId && g.studentId === studentId,
      );
      const base: StudentGradeRow = existing || {
        studentId,
        classId: activeClassId,
        semester: prev.settings.profile.semester,
        tahunAjaran: prev.settings.profile.tahunAjaran,
        tugas: null,
        praktik: null,
        formatif: null,
        sumatif: null,
        sts: null,
        sas: null,
        tpScores: {},
        deskripsiRapor: '',
        updatedAt: new Date().toISOString(),
      };
      let nextRow: StudentGradeRow;
      const spec = activeMetric.spec;
      if (spec.kind === 'tp') {
        nextRow = {
          ...base,
          tpScores: { ...(base.tpScores || {}), [spec.id]: num },
          updatedAt: new Date().toISOString(),
        };
      } else if (spec.kind === 'field') {
        nextRow = {
          ...base,
          [spec.field]: num,
          updatedAt: new Date().toISOString(),
        };
      } else {
        return prev;
      }
      return {
        ...prev,
        grades: existing
          ? prev.grades.map((g) =>
              g.classId === activeClassId && g.studentId === studentId ? nextRow : g,
            )
          : [...prev.grades, nextRow],
      };
    });
  };

  const updateReportDesc = (studentId: string, text: string) => {
    if (!activeClassId) return;
    onUpdate((prev) => {
      const existing = prev.grades.find(
        (g) => g.classId === activeClassId && g.studentId === studentId,
      );
      const base: StudentGradeRow = existing || {
        studentId,
        classId: activeClassId,
        semester: prev.settings.profile.semester,
        tahunAjaran: prev.settings.profile.tahunAjaran,
        tugas: null,
        praktik: null,
        formatif: null,
        sumatif: null,
        sts: null,
        sas: null,
        tpScores: {},
        deskripsiRapor: text,
        updatedAt: new Date().toISOString(),
      };
      const nextRow = { ...base, deskripsiRapor: text, updatedAt: new Date().toISOString() };
      return {
        ...prev,
        grades: existing
          ? prev.grades.map((g) =>
              g.classId === activeClassId && g.studentId === studentId ? nextRow : g,
            )
          : [...prev.grades, nextRow],
      };
    });
  };

  const applyTemplateDescriptions = () => {
    if (!activeClass) return;
    students.forEach((s) => {
      const row = gradeMap.get(s.id);
      if (!row) return;
      const desc = buildSmartReportDescription(s.nama, activeClass.mapel, row, kktp, classObjectives);
      updateReportDesc(s.id, desc);
    });
    notify('Deskripsi rapor diisi dari templat.', 'success');
  };

  const handleSingleAiDesc = async (studentId: string, studentName: string) => {
    if (!activeClass) return;
    const row = gradeMap.get(studentId);
    if (!row) {
      notify('Input nilai siswa terlebih dahulu.', 'error');
      return;
    }
    setRaporBusyId(studentId);
    try {
      const na = computeFinalScore(row, db.settings.weights, {
        mode: isMerdeka ? 'merdeka' : 'legacy',
        tpIds,
      });
      const desc = await generateReportDescriptionAI(db.settings.ai, {
        namaSiswa: studentName,
        mapel: activeClass.mapel,
        kktp,
        nilaiTerkuat: na !== null && na >= kktp ? 'Memahami konsep inti pembelajaran' : 'Menunjukkan usaha aktif',
        nilaiTerlemah: na !== null && na < kktp ? 'Memerlukan penguatan materi inti' : 'Konsistensi penerapan',
        konteksTP: classObjectives.map((o) => o.tujuanText).slice(0, 3).join('; '),
      });
      updateReportDesc(studentId, desc);
      notify('Deskripsi AI diperbarui.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal membuat deskripsi AI.', 'error');
    } finally {
      setRaporBusyId(null);
    }
  };

  const handleBatchAiDesc = async () => {
    if (!activeClass) return;
    const targets = students
      .filter((s) => gradeMap.has(s.id))
      .map((s) => {
        const row = gradeMap.get(s.id)!;
        const na = computeFinalScore(row, db.settings.weights, {
          mode: isMerdeka ? 'merdeka' : 'legacy',
          tpIds,
        });
        return {
          studentId: s.id,
          namaSiswa: s.nama,
          nilaiTerkuat: na !== null && na >= kktp ? 'Menguasai materi inti' : 'Partisipasi baik',
          nilaiTerlemah: na !== null && na < kktp ? 'Perlu pendampingan lanjutan' : 'Pengembangan penerapan',
        };
      });
    if (targets.length === 0) {
      notify('Belum ada siswa bernilai.', 'error');
      return;
    }
    setBatchBusy(true);
    try {
      const res = await generateBatchReportDescriptionsAI(db.settings.ai, {
        mapel: activeClass.mapel,
        konteksTP: classObjectives.map((o) => o.tujuanText).slice(0, 3).join('; '),
        students: targets,
      });
      res.forEach((item) => updateReportDesc(item.studentId, item.deskripsi));
      notify(`${res.length} deskripsi rapor dibuat dengan AI.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal membuat deskripsi batch AI.', 'error');
    } finally {
      setBatchBusy(false);
    }
  };

  // Questions
  const classQuestions = useMemo(
    () =>
      db.questions
        .filter((q) => q.classId === activeClassId)
        .filter((q) => examFilter === 'Semua' || q.examKind === examFilter),
    [db.questions, activeClassId, examFilter],
  );

  const saveManualQuestion = () => {
    if (!activeClassId || !qForm.pertanyaan.trim()) {
      notify('Teks pertanyaan wajib diisi.', 'error');
      return;
    }
    const opsi =
      qForm.type === 'Pilihan Ganda'
        ? [qForm.opsiA, qForm.opsiB, qForm.opsiC, qForm.opsiD].filter((x) => x.trim())
        : [];
    const payload: QuestionItem = {
      id: uid('q'),
      classId: activeClassId,
      objectiveId: qForm.objectiveId || classObjectives[0]?.id || '',
      examKind: qForm.examKind,
      type: qForm.type,
      difficulty: qForm.difficulty,
      indikatorKisi: qForm.indikatorKisi.trim(),
      pertanyaan: qForm.pertanyaan.trim(),
      opsi,
      kunciJawaban: qForm.kunciJawaban.trim(),
      skor: Math.max(1, Number(qForm.skor) || 10),
      createdAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({ ...prev, questions: [...prev.questions, payload] }));
    setQSheetOpen(false);
    notify('Soal ditambahkan.', 'success');
  };

  const handleGenerateQuestionsAI = async () => {
    if (!activeClass || !qAiForm.materi.trim()) {
      notify('Isi fokus materi soal terlebih dahulu.', 'error');
      return;
    }
    setQBusy(true);
    try {
      const items = await generateQuestionsAI(db.settings.ai, {
        jenjang: db.settings.jenjang,
        tingkat: activeClass.tingkat,
        mapel: activeClass.mapel,
        materi: qAiForm.materi.trim(),
        examKind: qAiForm.examKind,
        type: qAiForm.type,
        difficulty: qAiForm.difficulty,
        jumlah: Math.max(1, Math.min(10, Number(qAiForm.jumlah) || 5)),
      });
      if (items.length === 0) {
        notify('AI tidak mengembalikan soal.', 'error');
        return;
      }
      const mapped: QuestionItem[] = items.map((it) => ({
        id: uid('q'),
        classId: activeClassId,
        objectiveId: classObjectives[0]?.id || '',
        examKind: qAiForm.examKind,
        type: it.type,
        difficulty: it.difficulty,
        indikatorKisi: it.indikatorKisi || '',
        pertanyaan: it.pertanyaan,
        opsi: Array.isArray(it.opsi) ? it.opsi : [],
        kunciJawaban: it.kunciJawaban || '',
        skor: Number(it.skor) || 10,
        createdAt: new Date().toISOString(),
      }));
      onUpdate((prev) => ({ ...prev, questions: [...prev.questions, ...mapped] }));
      setQAiOpen(false);
      notify(`${mapped.length} soal AI ditambahkan.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal membuat soal AI.', 'error');
    } finally {
      setQBusy(false);
    }
  };

  if (db.classes.length === 0) {
    return (
      <MobileEmpty
        title="Belum ada kelas"
        description="Buat kelas terlebih dahulu sebelum menginput nilai atau bank soal."
      />
    );
  }

  return (
    <div className="space-y-2.5">
      <MobileSegmented
        active={tab}
        onChange={setTab}
        items={[
          { id: 'nilai', label: 'Nilai' },
          { id: 'soal', label: 'Bank Soal', count: classQuestions.length },
          { id: 'rapor', label: 'Rapor' },
        ]}
      />

      <MobileFilterTrigger
        label={activeClass ? `${activeClass.nama} · ${activeClass.mapel}` : 'Pilih kelas'}
        onClick={() => setFilterOpen(true)}
        icon={<SlidersHorizontal className="h-3.5 w-3.5 text-slate-400 shrink-0" />}
        rightSlot={
          <span className="text-[10.5px] font-medium text-slate-500 tabular-nums shrink-0">
            {db.settings.labels.ketuntasan} {kktp}
          </span>
        }
      />

      {/* TAB: NILAI (Single assessment vertical input, zero horizontal table) */}
      {tab === 'nilai' ? (
        <div className="space-y-2">
          {/* Compact Stats Strip */}
          <div className="grid grid-cols-4 gap-1.5">
            <div className={cn(mCardCls, 'px-2 py-1.5 text-center')}>
              <p className="text-[9.5px] text-slate-400">Siswa</p>
              <p className="text-[13px] font-semibold text-slate-900 tabular-nums">{stats.total}</p>
            </div>
            <div className={cn(mCardCls, 'px-2 py-1.5 text-center')}>
              <p className="text-[9.5px] text-slate-400">Dinilai</p>
              <p className="text-[13px] font-semibold text-slate-900 tabular-nums">{stats.scored}</p>
            </div>
            <div className={cn(mCardCls, 'px-2 py-1.5 text-center')}>
              <p className="text-[9.5px] text-slate-400">Rata2</p>
              <p className="text-[13px] font-semibold text-slate-900 tabular-nums">
                {stats.avg ?? '—'}
              </p>
            </div>
            <div className={cn(mCardCls, 'px-2 py-1.5 text-center')}>
              <p className="text-[9.5px] text-slate-400">Tuntas</p>
              <p className="text-[13px] font-semibold text-slate-900 tabular-nums">
                {stats.tuntasPct !== null ? `${stats.tuntasPct}%` : '—'}
              </p>
            </div>
          </div>

          {/* Assessment Chip Selector */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
            {metrics.map((m) => {
              const active = m.key === activeMetric.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setMetricKey(m.key)}
                  className={cn(
                    'h-7 rounded-lg border px-2.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors',
                    active
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-600',
                  )}
                >
                  {m.spec.label}
                </button>
              );
            })}
          </div>

          {/* Search */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              className={cn(mInputCls, 'h-8.5 pl-8')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama siswa..."
            />
          </div>

          {filteredStudents.length === 0 ? (
            <MobileEmpty title="Belum ada siswa" description="Tambahkan siswa di menu Kelas & Jadwal." />
          ) : (
            <div className={cn(mCardCls, 'overflow-hidden divide-y divide-slate-100')}>
              <div className="flex items-center justify-between bg-slate-50/70 px-3 py-1.5 text-[10.5px] font-medium text-slate-500">
                <span>Nama Siswa</span>
                <span>{activeMetric.spec.label}</span>
              </div>
              {filteredStudents.map((st, idx) => {
                const row = gradeMap.get(st.id);
                const finalScore = row
                  ? computeFinalScore(row, db.settings.weights, {
                      mode: isMerdeka ? 'merdeka' : 'legacy',
                      tpIds,
                    })
                  : null;
                const status = getMasteryStatus(finalScore, kktp, isMerdeka);

                let inputValue = '';
                if (activeMetric.spec.kind === 'tp') {
                  const v = row?.tpScores?.[activeMetric.spec.id];
                  inputValue = typeof v === 'number' ? String(v) : '';
                } else if (activeMetric.spec.kind === 'field') {
                  const v = row?.[activeMetric.spec.field];
                  inputValue = typeof v === 'number' ? String(v) : '';
                }

                return (
                  <div key={st.id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-[12.5px] font-medium text-slate-900 truncate">
                        <span className="mr-1 text-[10.5px] text-slate-400 tabular-nums">
                          {idx + 1}.
                        </span>
                        {st.nama}
                      </p>
                      <p className="pl-4 text-[10px] text-slate-400 tabular-nums">
                        Rapor: {finalScore ?? '—'} · {status}
                      </p>
                    </div>

                    {activeMetric.spec.kind === 'rekap' ? (
                      <div className="text-right shrink-0">
                        <p className="text-[14px] font-semibold text-slate-900 tabular-nums">
                          {finalScore ?? '—'}
                        </p>
                        <p
                          className={cn(
                            'text-[10px] font-medium',
                            finalScore === null
                              ? 'text-slate-400'
                              : finalScore >= kktp
                                ? 'text-emerald-700'
                                : 'text-red-600',
                          )}
                        >
                          {status}
                        </p>
                      </div>
                    ) : (
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={100}
                        value={inputValue}
                        onChange={(e) => updateGradeValue(st.id, e.target.value)}
                        placeholder="0–100"
                        className="m-compact-input h-9 w-16 shrink-0 rounded-lg border border-slate-200 bg-slate-50/60 px-2 text-center text-[13.5px] font-semibold text-slate-900 tabular-nums focus:border-slate-900 focus:bg-white focus:outline-none"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* TAB: BANK SOAL */}
      {tab === 'soal' ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {(['Semua', 'Ulangan Harian', 'STS/PTS', 'SAS/PAS'] as Array<'Semua' | ExamKind>).map(
                (ek) => (
                  <button
                    key={ek}
                    type="button"
                    onClick={() => setExamFilter(ek)}
                    className={cn(
                      'h-7 rounded-lg border px-2 text-[10.5px] font-medium whitespace-nowrap shrink-0',
                      examFilter === ek
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-600',
                    )}
                  >
                    {ek === 'Ulangan Harian' ? 'UH' : ek}
                  </button>
                ),
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setQForm({
                  examKind: 'Ulangan Harian',
                  type: 'Pilihan Ganda',
                  difficulty: 'Sedang',
                  objectiveId: classObjectives[0]?.id || '',
                  indikatorKisi: '',
                  pertanyaan: '',
                  opsiA: '',
                  opsiB: '',
                  opsiC: '',
                  opsiD: '',
                  kunciJawaban: '',
                  skor: '10',
                });
                setQSheetOpen(true);
              }}
              className={cn(mBtnPrimaryCls, 'w-full')}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Manual</span>
            </button>
            <button
              type="button"
              onClick={() => setQAiOpen(true)}
              className={cn(mBtnSecondaryCls, 'w-full')}
            >
              <Sparkles className="h-3.5 w-3.5 text-sky-600" />
              <span>Buat dengan AI</span>
            </button>
          </div>

          {classQuestions.length === 0 ? (
            <MobileEmpty
              title="Belum ada soal"
              description="Tambahkan butir soal manual atau buat otomatis menggunakan AI."
            />
          ) : (
            <div className="space-y-2">
              {classQuestions.map((q, idx) => {
                const expanded = expandedQId === q.id;
                return (
                  <div key={q.id} className={cn(mCardCls, 'p-3')}>
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setExpandedQId(expanded ? null : q.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="text-[10px] font-medium text-slate-400">
                          #{idx + 1} · {q.examKind} · {q.type} · {q.difficulty} · {q.skor} poin
                        </p>
                        <p className="mt-1 text-[12px] leading-relaxed text-slate-900">
                          {q.pertanyaan}
                        </p>
                      </button>
                      <div className="flex items-center shrink-0">
                        <button
                          type="button"
                          onClick={() => setExpandedQId(expanded ? null : q.id)}
                          aria-label="Detail soal"
                          className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400"
                        >
                          {expanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteQId(q.id)}
                          aria-label="Hapus soal"
                          className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {expanded ? (
                      <div className="mt-2 pt-2 border-t border-slate-100 space-y-1 text-[11.5px] text-slate-600">
                        {q.opsi.length > 0 ? (
                          <div className="space-y-0.5">
                            {q.opsi.map((opt, oi) => (
                              <p key={oi}>
                                <span className="font-medium text-slate-800">
                                  {String.fromCharCode(65 + oi)}.
                                </span>{' '}
                                {opt}
                              </p>
                            ))}
                          </div>
                        ) : null}
                        <p className="pt-1 text-emerald-700 font-medium">
                          Kunci: {q.kunciJawaban || '—'}
                        </p>
                        {q.indikatorKisi ? (
                          <p className="text-[10.5px] text-slate-400">
                            Indikator: {q.indikatorKisi}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* TAB: RAPOR */}
      {tab === 'rapor' ? (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={applyTemplateDescriptions}
              className={cn(mBtnSecondaryCls, 'w-full')}
            >
              Isi Templat
            </button>
            <button
              type="button"
              onClick={() => void handleBatchAiDesc()}
              disabled={batchBusy}
              className={cn(mBtnPrimaryCls, 'w-full')}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{batchBusy ? 'Menyusun...' : 'Buat Massal AI'}</span>
            </button>
          </div>

          {students.length === 0 ? (
            <MobileEmpty title="Belum ada siswa" />
          ) : (
            <div className="space-y-2">
              {students.map((s) => {
                const row = gradeMap.get(s.id);
                const na = row
                  ? computeFinalScore(row, db.settings.weights, {
                      mode: isMerdeka ? 'merdeka' : 'legacy',
                      tpIds,
                    })
                  : null;
                return (
                  <div key={s.id} className={cn(mCardCls, 'p-3 space-y-1.5')}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[12.5px] font-semibold text-slate-900 truncate">
                        {s.nama}
                      </p>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-semibold text-slate-700 tabular-nums">
                          {na ?? '—'}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleSingleAiDesc(s.id, s.nama)}
                          disabled={raporBusyId === s.id}
                          className="text-[10.5px] font-medium text-sky-700 disabled:opacity-50"
                        >
                          {raporBusyId === s.id ? '...' : 'AI'}
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      className={mTextareaCls}
                      value={row?.deskripsiRapor || ''}
                      onChange={(e) => updateReportDesc(s.id, e.target.value)}
                      placeholder="Deskripsi capaian kompetensi siswa..."
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* Filter & Export Sheet */}
      <MobileSheet
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="Pilih Kelas & Ekspor"
      >
        <div className="space-y-3">
          <div>
            <label className={mLabelCls}>Kelas</label>
            <select
              className={mSelectCls}
              value={activeClassId}
              onChange={(e) => {
                setClassId(e.target.value);
                setFilterOpen(false);
              }}
            >
              {db.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nama} — {c.mapel}
                </option>
              ))}
            </select>
          </div>
          {activeClass ? (
            <div className="border-t border-slate-100 pt-3 space-y-2">
              <p className="text-[11px] font-medium text-slate-500">Ekspor Leger Nilai</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    exportGradesXlsx(
                      activeClass,
                      students,
                      db.grades.filter((g) => g.classId === activeClassId),
                      db.settings,
                      classObjectives,
                    );
                    setFilterOpen(false);
                  }}
                  className={cn(mBtnSecondaryCls, 'w-full')}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportGradesPdf(
                      activeClass,
                      students,
                      db.grades.filter((g) => g.classId === activeClassId),
                      db.settings,
                      undefined,
                      classObjectives,
                    );
                    setFilterOpen(false);
                  }}
                  className={cn(mBtnSecondaryCls, 'w-full')}
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>PDF</span>
                </button>
              </div>
              <p className="pt-1 text-[11px] font-medium text-slate-500">Ekspor Bank Soal</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void exportQuestionsDocx(
                      classQuestions,
                      activeClass,
                      classObjectives,
                      db.settings,
                    );
                    setFilterOpen(false);
                  }}
                  className={cn(mBtnSecondaryCls, 'w-full')}
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>Word</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportQuestionsPdf(
                      classQuestions,
                      activeClass,
                      classObjectives,
                      db.settings,
                    );
                    setFilterOpen(false);
                  }}
                  className={cn(mBtnSecondaryCls, 'w-full')}
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>PDF</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </MobileSheet>

      {/* Add Manual Question Sheet */}
      <MobileSheet
        open={qSheetOpen}
        onClose={() => setQSheetOpen(false)}
        title="Tambah Soal Manual"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setQSheetOpen(false)} className={mBtnSecondaryCls}>
              Batal
            </button>
            <button type="button" onClick={saveManualQuestion} className={mBtnPrimaryCls}>
              Simpan
            </button>
          </div>
        }
      >
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={mLabelCls}>Jenis Ujian</label>
              <select
                className={mSelectCls}
                value={qForm.examKind}
                onChange={(e) => setQForm({ ...qForm, examKind: e.target.value as ExamKind })}
              >
                <option value="Ulangan Harian">Ulangan Harian</option>
                <option value="STS/PTS">STS/PTS</option>
                <option value="SAS/PAS">SAS/PAS</option>
              </select>
            </div>
            <div>
              <label className={mLabelCls}>Bentuk</label>
              <select
                className={mSelectCls}
                value={qForm.type}
                onChange={(e) => setQForm({ ...qForm, type: e.target.value as QuestionType })}
              >
                <option value="Pilihan Ganda">Pilihan Ganda</option>
                <option value="Isian Singkat">Isian Singkat</option>
                <option value="Esai">Esai</option>
              </select>
            </div>
          </div>
          <div>
            <label className={mLabelCls}>Pertanyaan</label>
            <textarea
              rows={3}
              className={mTextareaCls}
              value={qForm.pertanyaan}
              onChange={(e) => setQForm({ ...qForm, pertanyaan: e.target.value })}
            />
          </div>
          {qForm.type === 'Pilihan Ganda' ? (
            <div className="grid grid-cols-2 gap-2">
              <input
                className={mInputCls}
                placeholder="Opsi A"
                value={qForm.opsiA}
                onChange={(e) => setQForm({ ...qForm, opsiA: e.target.value })}
              />
              <input
                className={mInputCls}
                placeholder="Opsi B"
                value={qForm.opsiB}
                onChange={(e) => setQForm({ ...qForm, opsiB: e.target.value })}
              />
              <input
                className={mInputCls}
                placeholder="Opsi C"
                value={qForm.opsiC}
                onChange={(e) => setQForm({ ...qForm, opsiC: e.target.value })}
              />
              <input
                className={mInputCls}
                placeholder="Opsi D"
                value={qForm.opsiD}
                onChange={(e) => setQForm({ ...qForm, opsiD: e.target.value })}
              />
            </div>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={mLabelCls}>Kunci Jawaban</label>
              <input
                className={mInputCls}
                value={qForm.kunciJawaban}
                onChange={(e) => setQForm({ ...qForm, kunciJawaban: e.target.value })}
              />
            </div>
            <div>
              <label className={mLabelCls}>Skor</label>
              <input
                type="number"
                inputMode="numeric"
                className={mInputCls}
                value={qForm.skor}
                onChange={(e) => setQForm({ ...qForm, skor: e.target.value })}
              />
            </div>
          </div>
        </div>
      </MobileSheet>

      {/* AI Question Generator Sheet */}
      <MobileSheet
        open={qAiOpen}
        onClose={() => setQAiOpen(false)}
        title="Buat Soal dengan AI"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setQAiOpen(false)} className={mBtnSecondaryCls}>
              Batal
            </button>
            <button
              type="button"
              onClick={() => void handleGenerateQuestionsAI()}
              disabled={qBusy}
              className={mBtnPrimaryCls}
            >
              {qBusy ? 'Menyusun...' : 'Buat Soal'}
            </button>
          </div>
        }
      >
        <div className="space-y-2.5">
          <div>
            <label className={mLabelCls}>Materi / Topik</label>
            <input
              className={mInputCls}
              value={qAiForm.materi}
              onChange={(e) => setQAiForm({ ...qAiForm, materi: e.target.value })}
              placeholder="Mis. Pecahan senilai dan operasi penjumlahan"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={mLabelCls}>Bentuk</label>
              <select
                className={mSelectCls}
                value={qAiForm.type}
                onChange={(e) => setQAiForm({ ...qAiForm, type: e.target.value as QuestionType })}
              >
                <option value="Pilihan Ganda">Pilihan Ganda</option>
                <option value="Isian Singkat">Isian Singkat</option>
                <option value="Esai">Esai</option>
              </select>
            </div>
            <div>
              <label className={mLabelCls}>Jumlah Soal</label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={10}
                className={mInputCls}
                value={qAiForm.jumlah}
                onChange={(e) => setQAiForm({ ...qAiForm, jumlah: e.target.value })}
              />
            </div>
          </div>
        </div>
      </MobileSheet>

      <MobileConfirm
        open={Boolean(deleteQId)}
        title="Hapus soal?"
        message="Butir soal akan dihapus dari bank soal kelas ini."
        onConfirm={() => {
          if (deleteQId) {
            onUpdate((prev) => ({
              ...prev,
              questions: prev.questions.filter((q) => q.id !== deleteQId),
            }));
            notify('Soal dihapus.', 'info');
          }
          setDeleteQId(null);
        }}
        onCancel={() => setDeleteQId(null)}
      />
    </div>
  );
};
