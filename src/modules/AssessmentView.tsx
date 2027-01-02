import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Copy,
  FileDown,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Keyboard,
  Loader2,
  Plus,
  Printer,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import {
  AppDatabase,
  DifficultyLevel,
  ExamKind,
  NavRoute,
  QuestionItem,
  QuestionType,
  StudentGradeRow,
} from '../types/app';
import {
  generateBatchReportDescriptionsAI,
  generateQuestionsAI,
  generateReportDescriptionAI,
} from '../services/aiService';
import { exportGradesPdf, exportGradesXlsx, exportQuestionsDocx, exportQuestionsPdf } from '../services/exportService';
import {
  buildSmartReportDescription,
  computeFinalScore,
  formatScoreDisplay,
  getMasteryStatus,
  getMerdekaWeights,
  getParallelObjectivesForClass,
  uid,
} from '../utils/grades';
import {
  Button,
  ConfirmBar,
  Drawer,
  EmptyState,
  Field,
  Input,
  Select,
  Textarea,
  cn,
} from '../components/ui/primitives';

interface AssessmentViewProps {
  db: AppDatabase;
  initialTab?: string;
  onUpdate: (updater: (prev: AppDatabase) => AppDatabase) => void;
  notify: (title: string, tone?: 'success' | 'error' | 'info') => void;
  onNavigate?: (route: NavRoute, options?: { tab?: string; classId?: string }) => void;
}

const STATUS_PILL_CLS = (status: string): string => {
  if (status === 'Remedial') return 'border-[#FECACA] bg-[#FEE2E2] text-[#B91C1C]';
  if (status === 'Perlu Bimbingan') return 'border-[#F2C97D] bg-[#FEF3C7] text-[#9A5B0B]';
  if (status === 'Tuntas' || status === 'Pengayaan') return 'border-[#BBF7D0] bg-[#DCFCE7] text-[#166534]';
  return 'border-[#E2E8F0] bg-[#F1F5F9] text-[#475569]';
};

const DIFFICULTY_PILL_CLS = (d: DifficultyLevel): string => {
  if (d === 'Mudah') return 'border-[#BBF7D0] bg-[#DCFCE7] text-[#166534]';
  if (d === 'Sukar') return 'border-[#FECACA] bg-[#FEE2E2] text-[#B91C1C]';
  return 'border-[#F2C97D] bg-[#FEF3C7] text-[#9A5B0B]';
};

export const AssessmentView: React.FC<AssessmentViewProps> = ({ db, initialTab, onUpdate, notify, onNavigate }) => {
  const labels = db.settings.labels;
  const [tab, setTab] = useState<string>(initialTab || 'nilai');
  const [selectedClassId, setSelectedClassId] = useState<string>(db.classes[0]?.id || '');
  const [semester, setSemester] = useState<'Ganjil' | 'Genap'>(db.settings.profile.semester);
  const [examFilter, setExamFilter] = useState<string>('Semua');
  const [studentQuery, setStudentQuery] = useState('');
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [mobileAssessKey, setMobileAssessKey] = useState<string>('');

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);
  const [expandedQIds, setExpandedQIds] = useState<Record<string, boolean>>({});
  const [aiBusy, setAiBusy] = useState(false);
  const [busyStudentId, setBusyStudentId] = useState<string | null>(null);
  const [pendingDeleteQ, setPendingDeleteQ] = useState<QuestionItem | null>(null);
  const cellRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const focusCell = (rowIdx: number, colIdx: number) => {
    const key = `${rowIdx}-${colIdx}`;
    const el = cellRefs.current[key];
    if (el) {
      el.focus();
      el.select();
    }
  };

  const handleGradeKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIdx: number,
    colIdx: number,
    maxCol: number,
  ) => {
    const maxRow = students.length - 1;
    if (e.key === 'ArrowDown' || (e.key === 'Enter' && !e.shiftKey)) {
      e.preventDefault();
      if (rowIdx < maxRow) focusCell(rowIdx + 1, colIdx);
    } else if (e.key === 'ArrowUp' || (e.key === 'Enter' && e.shiftKey)) {
      e.preventDefault();
      if (rowIdx > 0) focusCell(rowIdx - 1, colIdx);
    } else if (e.key === 'ArrowRight') {
      if (e.currentTarget.selectionStart === e.currentTarget.value.length || e.currentTarget.type === 'number') {
        if (colIdx < maxCol) {
          e.preventDefault();
          focusCell(rowIdx, colIdx + 1);
        }
      }
    } else if (e.key === 'ArrowLeft') {
      if (e.currentTarget.selectionStart === 0 || e.currentTarget.type === 'number') {
        if (colIdx > 0) {
          e.preventDefault();
          focusCell(rowIdx, colIdx - 1);
        }
      }
    }
  };

  const [qDrawer, setQDrawer] = useState(false);
  const [qForm, setQForm] = useState({
    objectiveId: '',
    examKind: 'STS/PTS' as ExamKind,
    type: 'Pilihan Ganda' as QuestionType,
    difficulty: 'Sedang' as DifficultyLevel,
    indikatorKisi: '',
    pertanyaan: '',
    opsiA: '',
    opsiB: '',
    opsiC: '',
    opsiD: '',
    opsiE: '',
    kunciJawaban: '',
    skor: '10',
  });
  const [batchAiBusy, setBatchAiBusy] = useState(false);
  const [batchAiProgress, setBatchAiProgress] = useState<{ done: number; total: number } | null>(null);
  const [batchAiItems, setBatchAiItems] = useState<
    Array<{ studentId: string; nama: string; deskripsi: string; selected: boolean }>
  >([]);
  const [batchAiDrawer, setBatchAiDrawer] = useState(false);

  const [aiQDrawer, setAiQDrawer] = useState(false);
  const [aiQForm, setAiQForm] = useState({
    objectiveId: '',
    materi: '',
    examKind: 'STS/PTS' as ExamKind,
    type: 'Pilihan Ganda' as QuestionType,
    difficulty: 'Sedang' as DifficultyLevel,
    jumlah: '3',
  });

  const activeClassId = db.classes.some((c) => c.id === selectedClassId) ? selectedClassId : db.classes[0]?.id || '';
  const activeClass = db.classes.find((c) => c.id === activeClassId);
  const kktp = activeClass?.kktpOverride ?? db.settings.kktp;
  const isMerdeka = db.settings.curriculumPreset === 'merdeka' || db.settings.curriculumPreset === 'kemenag';

  const students = useMemo(
    () => db.students.filter((s) => s.classId === activeClassId).sort((a, b) => a.nama.localeCompare(b.nama)),
    [db.students, activeClassId],
  );
  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) => s.nama.toLowerCase().includes(q) || (s.nis || '').toLowerCase().includes(q) || (s.nisn || '').toLowerCase().includes(q),
    );
  }, [students, studentQuery]);
  const classObjectives = useMemo(
    () => getParallelObjectivesForClass(db.objectives, db.classes, activeClass),
    [db.objectives, db.classes, activeClass],
  );
  const isSeniorHigh = db.settings.jenjang === 'SMA/MA' || db.settings.jenjang === 'SMK/MAK';
  const semObjectives = useMemo(
    () => getParallelObjectivesForClass(db.objectives, db.classes, activeClass, semester),
    [db.objectives, db.classes, activeClass, semester],
  );
  const semTpIds = useMemo(() => semObjectives.map((o) => o.id), [semObjectives]);
  const scoreOptions = useMemo(
    () => ({ mode: (isMerdeka ? 'merdeka' : 'legacy') as 'merdeka' | 'legacy', tpIds: semTpIds }),
    [isMerdeka, semTpIds],
  );
  const matchGradeSemester = (g: StudentGradeRow) =>
    (g.semester || db.settings.profile.semester) === semester;

  const classGrades = useMemo(
    () =>
      new Map(
        db.grades
          .filter((g) => g.classId === activeClassId && matchGradeSemester(g))
          .map((g) => [g.studentId, g]),
      ),
    [db.grades, activeClassId, semester, db.settings.profile.semester],
  );
  const allClassQuestionsCount = useMemo(
    () => db.questions.filter((q) => q.classId === activeClassId).length,
    [db.questions, activeClassId],
  );
  const classQuestions = useMemo(
    () =>
      db.questions
        .filter((q) => q.classId === activeClassId)
        .filter((q) => (examFilter === 'Semua' ? true : q.examKind === examFilter)),
    [db.questions, activeClassId, examFilter],
  );

  const toggleExpandQ = (id: string) => {
    setExpandedQIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const updateGradeCell = (
    studentId: string,
    field: 'tugas' | 'praktik' | 'formatif' | 'sumatif' | 'sts' | 'sas',
    raw: string,
  ) => {
    const val = raw.trim() === '' ? null : Math.min(100, Math.max(0, Number(raw)));
    if (val !== null && Number.isNaN(val)) return;
    onUpdate((prev) => {
      const existing = prev.grades.find(
        (g) => g.studentId === studentId && g.classId === activeClassId && (g.semester || prev.settings.profile.semester) === semester,
      );
      const updated: StudentGradeRow = existing
        ? { ...existing, semester, tahunAjaran: prev.settings.profile.tahunAjaran, [field]: val, updatedAt: new Date().toISOString().slice(0, 10) }
        : {
            studentId,
            classId: activeClassId,
            semester,
            tahunAjaran: prev.settings.profile.tahunAjaran,
            tugas: null,
            praktik: null,
            formatif: null,
            sumatif: null,
            sts: null,
            sas: null,
            tpScores: {},
            deskripsiRapor: '',
            [field]: val,
            updatedAt: new Date().toISOString().slice(0, 10),
          };
      return {
        ...prev,
        grades: existing
          ? prev.grades.map((g) => (g === existing ? updated : g))
          : [...prev.grades, updated],
      };
    });
  };

  const updateTpScoreCell = (studentId: string, tpId: string, raw: string) => {
    const val = raw.trim() === '' ? null : Math.min(100, Math.max(0, Number(raw)));
    if (val !== null && Number.isNaN(val)) return;
    onUpdate((prev) => {
      const existing = prev.grades.find(
        (g) => g.studentId === studentId && g.classId === activeClassId && (g.semester || prev.settings.profile.semester) === semester,
      );
      const nextTpScores = { ...(existing?.tpScores || {}), [tpId]: val };
      const updated: StudentGradeRow = existing
        ? { ...existing, semester, tahunAjaran: prev.settings.profile.tahunAjaran, tpScores: nextTpScores, updatedAt: new Date().toISOString().slice(0, 10) }
        : {
            studentId,
            classId: activeClassId,
            semester,
            tahunAjaran: prev.settings.profile.tahunAjaran,
            tugas: null,
            praktik: null,
            formatif: null,
            sumatif: null,
            sts: null,
            sas: null,
            tpScores: nextTpScores,
            deskripsiRapor: '',
            updatedAt: new Date().toISOString().slice(0, 10),
          };
      return {
        ...prev,
        grades: existing
          ? prev.grades.map((g) => (g === existing ? updated : g))
          : [...prev.grades, updated],
      };
    });
  };

  const saveDescription = (studentId: string, deskripsiRapor: string) => {
    onUpdate((prev) => {
      const existing = prev.grades.find(
        (g) => g.studentId === studentId && g.classId === activeClassId && (g.semester || prev.settings.profile.semester) === semester,
      );
      const updated: StudentGradeRow = existing
        ? { ...existing, semester, tahunAjaran: prev.settings.profile.tahunAjaran, deskripsiRapor, updatedAt: new Date().toISOString().slice(0, 10) }
        : {
            studentId,
            classId: activeClassId,
            semester,
            tahunAjaran: prev.settings.profile.tahunAjaran,
            tugas: null,
            praktik: null,
            formatif: null,
            sumatif: null,
            sts: null,
            sas: null,
            tpScores: {},
            deskripsiRapor,
            updatedAt: new Date().toISOString().slice(0, 10),
          };
      return {
        ...prev,
        grades: existing
          ? prev.grades.map((g) => (g === existing ? updated : g))
          : [...prev.grades, updated],
      };
    });
  };

  const generateReportForStudent = async (studentId: string, nama: string) => {
    if (!activeClass) return;
    const row = classGrades.get(studentId) || {
      studentId,
      classId: activeClass.id,
      tugas: null,
      praktik: null,
      formatif: null,
      sumatif: null,
      deskripsiRapor: '',
      updatedAt: '',
    };

    const targetObjs = semObjectives.length > 0 ? semObjectives : classObjectives;
    if (!db.settings.ai.apiKey.trim()) {
      const text = buildSmartReportDescription(nama, activeClass.mapel, row, kktp, targetObjs);
      saveDescription(studentId, text);
      notify('Deskripsi disusun dari templat cerdas (atur API key AI untuk versi AI).', 'info');
      return;
    }

    setBusyStudentId(studentId);
    try {
      const tpEntries = targetObjs
        .map((o) => ({ text: o.tujuanText, v: row.tpScores?.[o.id] }))
        .filter((p): p is { text: string; v: number } => typeof p.v === 'number');
      const sortedTp = [...tpEntries].sort((a, b) => b.v - a.v);
      const deskripsi = await generateReportDescriptionAI(db.settings.ai, {
        namaSiswa: nama,
        mapel: activeClass.mapel,
        kktp,
        nilaiTerkuat: sortedTp[0]?.text || targetObjs[0]?.tujuanText || `kompetensi inti ${activeClass.mapel}`,
        nilaiTerlemah:
          sortedTp.length > 1
            ? sortedTp[sortedTp.length - 1].text
            : targetObjs.length > 1
              ? targetObjs[targetObjs.length - 1].tujuanText
              : `penerapan konsep ${activeClass.mapel}`,
        konteksTP: targetObjs.map((o) => o.tujuanText).slice(0, 3).join('; ') || activeClass.mapel,
      });
      if (deskripsi) {
        saveDescription(studentId, deskripsi);
        notify(`Deskripsi rapor untuk ${nama} berhasil dibuat.`, 'success');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal membuat deskripsi AI.', 'error');
    } finally {
      setBusyStudentId(null);
    }
  };

  const generateAllTemplates = () => {
    if (!activeClass) return;
    const targetObjs = semObjectives.length > 0 ? semObjectives : classObjectives;
    const updates = new Map<string, string>();
    students.forEach((s) => {
      const row = classGrades.get(s.id);
      if (row) {
        updates.set(s.id, buildSmartReportDescription(s.nama, activeClass.mapel, row, kktp, targetObjs));
      }
    });
    if (updates.size === 0) return;
    const today = new Date().toISOString().slice(0, 10);
    onUpdate((prev) => {
      const nextGrades = [...prev.grades];
      updates.forEach((deskripsiRapor, studentId) => {
        const idx = nextGrades.findIndex(
          (g) => g.studentId === studentId && g.classId === activeClassId && (g.semester || prev.settings.profile.semester) === semester,
        );
        if (idx >= 0) {
          nextGrades[idx] = { ...nextGrades[idx], semester, tahunAjaran: prev.settings.profile.tahunAjaran, deskripsiRapor, updatedAt: today };
        } else {
          nextGrades.push({
            studentId,
            classId: activeClassId,
            semester,
            tahunAjaran: prev.settings.profile.tahunAjaran,
            tugas: null,
            praktik: null,
            formatif: null,
            sumatif: null,
            sts: null,
            sas: null,
            tpScores: {},
            deskripsiRapor,
            updatedAt: today,
          });
        }
      });
      return { ...prev, grades: nextGrades };
    });
    notify('Seluruh deskripsi rapor siswa diperbarui.', 'success');
  };

  const runBatchReportAI = async () => {
    if (!activeClass || students.length === 0) return;
    if (!db.settings.ai.apiKey.trim()) {
      notify('Atur API key AI terlebih dahulu di Pengaturan → AI (BYOK) untuk mode batch AI.', 'info');
      return;
    }
    const targetObjs = semObjectives.length > 0 ? semObjectives : classObjectives;
    const inputs = students.map((s) => {
      const row = classGrades.get(s.id);
      const tpEntries = targetObjs
        .map((o) => ({ text: o.tujuanText, v: row?.tpScores?.[o.id] }))
        .filter((p): p is { text: string; v: number } => typeof p.v === 'number');
      const sortedTp = [...tpEntries].sort((a, b) => b.v - a.v);
      return {
        studentId: s.id,
        namaSiswa: s.nama,
        nilaiTerkuat: sortedTp[0]?.text || targetObjs[0]?.tujuanText || `kompetensi inti ${activeClass.mapel}`,
        nilaiTerlemah:
          sortedTp.length > 1
            ? sortedTp[sortedTp.length - 1].text
            : targetObjs.length > 1
              ? targetObjs[targetObjs.length - 1].tujuanText
              : `penerapan konsep ${activeClass.mapel}`,
      };
    });

    setBatchAiBusy(true);
    setBatchAiProgress({ done: 0, total: inputs.length });
    try {
      const results = await generateBatchReportDescriptionsAI(db.settings.ai, {
        mapel: activeClass.mapel,
        konteksTP: targetObjs.map((o) => o.tujuanText).slice(0, 4).join('; ') || activeClass.mapel,
        students: inputs,
        onProgress: (done, total) => setBatchAiProgress({ done, total }),
      });
      const nameById = new Map(students.map((s) => [s.id, s.nama]));
      setBatchAiItems(
        results.map((r) => ({
          studentId: r.studentId,
          nama: nameById.get(r.studentId) || 'Siswa',
          deskripsi: r.deskripsi,
          selected: true,
        })),
      );
      setBatchAiDrawer(true);
      notify(`${results.length} deskripsi rapor AI siap ditinjau.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal membuat deskripsi rapor batch AI.', 'error');
    } finally {
      setBatchAiBusy(false);
      setBatchAiProgress(null);
    }
  };

  const applyBatchReportItems = () => {
    const chosen = batchAiItems.filter((i) => i.selected && i.deskripsi.trim());
    if (chosen.length === 0) {
      setBatchAiDrawer(false);
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    onUpdate((prev) => {
      const nextGrades = [...prev.grades];
      for (const item of chosen) {
        const clean = item.deskripsi.trim().slice(0, 300);
        const idx = nextGrades.findIndex(
          (g) => g.studentId === item.studentId && g.classId === activeClassId && (g.semester || prev.settings.profile.semester) === semester,
        );
        if (idx >= 0) {
          nextGrades[idx] = { ...nextGrades[idx], semester, tahunAjaran: prev.settings.profile.tahunAjaran, deskripsiRapor: clean, updatedAt: today };
        } else {
          nextGrades.push({
            studentId: item.studentId,
            classId: activeClassId,
            semester,
            tahunAjaran: prev.settings.profile.tahunAjaran,
            tugas: null,
            praktik: null,
            formatif: null,
            sumatif: null,
            sts: null,
            sas: null,
            tpScores: {},
            deskripsiRapor: clean,
            updatedAt: today,
          });
        }
      }
      return { ...prev, grades: nextGrades };
    });
    setBatchAiDrawer(false);
    notify(`${chosen.length} deskripsi rapor diterapkan ke kelas.`, 'success');
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify('Teks disalin ke papan klip.', 'success');
    } catch {
      notify('Tidak dapat menyalin otomatis. Blok teks lalu tekan Ctrl+C.', 'error');
    }
  };

  const saveManualQuestion = () => {
    if (!activeClassId || !qForm.pertanyaan.trim()) {
      notify('Tulis butir pertanyaan terlebih dahulu.', 'error');
      return;
    }
    const payload: QuestionItem = {
      id: uid('q'),
      classId: activeClassId,
      objectiveId: qForm.objectiveId,
      examKind: qForm.examKind,
      type: qForm.type,
      difficulty: qForm.difficulty,
      indikatorKisi: qForm.indikatorKisi.trim(),
      pertanyaan: qForm.pertanyaan.trim(),
      opsi:
        qForm.type === 'Pilihan Ganda'
          ? (isSeniorHigh
              ? [qForm.opsiA, qForm.opsiB, qForm.opsiC, qForm.opsiD, qForm.opsiE]
              : [qForm.opsiA, qForm.opsiB, qForm.opsiC, qForm.opsiD]
            ).filter((x) => x.trim() !== '')
          : [],
      kunciJawaban: qForm.kunciJawaban.trim(),
      skor: Math.max(1, Number(qForm.skor) || 10),
      createdAt: new Date().toISOString().slice(0, 10),
    };
    onUpdate((prev) => ({ ...prev, questions: [...prev.questions, payload] }));
    setQDrawer(false);
    setQForm((prev) => ({
      ...prev,
      indikatorKisi: '',
      pertanyaan: '',
      opsiA: '',
      opsiB: '',
      opsiC: '',
      opsiD: '',
      opsiE: '',
      kunciJawaban: '',
    }));
    notify('Soal ditambahkan ke bank soal.', 'success');
  };

  const handleGenerateQuestions = async () => {
    if (!activeClass) return;
    const obj = classObjectives.find((o) => o.id === aiQForm.objectiveId);
    const materi = aiQForm.materi.trim() || obj?.tujuanText || activeClass.mapel;
    setAiBusy(true);
    try {
      const items = await generateQuestionsAI(db.settings.ai, {
        jenjang: db.settings.jenjang,
        tingkat: activeClass.tingkat,
        mapel: activeClass.mapel,
        materi,
        examKind: aiQForm.examKind,
        type: aiQForm.type,
        difficulty: aiQForm.difficulty,
        jumlah: Math.min(10, Math.max(1, Number(aiQForm.jumlah) || 3)),
      });
      if (items.length === 0) {
        notify('AI tidak mengembalikan soal. Coba ulangi.', 'error');
        return;
      }
      const created: QuestionItem[] = items.map((item) => ({
        id: uid('q'),
        classId: activeClass.id,
        objectiveId: aiQForm.objectiveId,
        examKind: aiQForm.examKind,
        type: item.type || aiQForm.type,
        difficulty: item.difficulty || aiQForm.difficulty,
        indikatorKisi: item.indikatorKisi || '',
        pertanyaan: item.pertanyaan || '',
        opsi: Array.isArray(item.opsi) ? item.opsi : [],
        kunciJawaban: item.kunciJawaban || '',
        skor: Math.max(1, Number(item.skor) || 10),
        createdAt: new Date().toISOString().slice(0, 10),
      }));
      onUpdate((prev) => ({ ...prev, questions: [...prev.questions, ...created] }));
      setAiQDrawer(false);
      notify(`${created.length} soal & kisi-kisi berhasil dibuat.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal membuat soal dengan AI.', 'error');
    } finally {
      setAiBusy(false);
    }
  };

  const w = db.settings.weights;
  const totalQuestionScore = useMemo(
    () => classQuestions.reduce((sum, q) => sum + (Number(q.skor) || 0), 0),
    [classQuestions],
  );

  // Class KPI summary (always live across all 3 sub-tabs)
  const kpiStats = useMemo(() => {
    const scored = students
      .map((s) => {
        const g = classGrades.get(s.id);
        const na = g ? computeFinalScore(g, w, scoreOptions) : null;
        return { na, status: getMasteryStatus(na, kktp, isMerdeka) };
      })
      .filter((x) => x.na !== null);
    const avg =
      scored.length > 0
        ? Math.round(scored.reduce((a, b) => a + (b.na as number), 0) / scored.length)
        : null;
    const tuntas = scored.filter((x) => x.status === 'Tuntas' || x.status === 'Pengayaan').length;
    const belum = scored.length - tuntas;
    return { scoredCount: scored.length, avg, tuntas, belum };
  }, [students, classGrades, w, scoreOptions, kktp, isMerdeka]);

  return (
    <div className="space-y-5 font-sans">
      {/* Vibrant Page Header */}
      <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
        <div className="flex items-center gap-3.5 sm:gap-4">
          <div className="flex h-12 w-12 sm:h-14 sm:w-14 shrink-0 items-center justify-center rounded-2xl bg-[#2563EB] text-white shadow-[0_6px_16px_rgba(37,99,235,0.28)]">
            <Award className="h-6 w-6 sm:h-7 sm:w-7" strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F2440]">Asesmen, Bank Soal &amp; Nilai</h1>
            <p className="mt-0.5 text-xs sm:text-sm text-[#4F6A8C] line-clamp-2 sm:line-clamp-none">
              Kelola buku nilai berbobot otomatis, bank soal &amp; kisi-kisi, serta deskripsi capaian e-Rapor.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {tab === 'nilai' ? (
            <>
              <button
                type="button"
                disabled={!activeClass || students.length === 0}
                onClick={() =>
                  activeClass &&
                  exportGradesPdf(
                    activeClass,
                    students,
                    Array.from(classGrades.values()),
                    db.settings,
                    undefined,
                    semObjectives,
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5C2C0] bg-[#FEF2F2] px-3.5 py-2 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Printer className="h-4 w-4" />
                Cetak Leger PDF
              </button>
              <button
                type="button"
                disabled={!activeClass || students.length === 0}
                onClick={() =>
                  activeClass &&
                  exportGradesXlsx(
                    activeClass,
                    students,
                    Array.from(classGrades.values()),
                    db.settings,
                    semObjectives,
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#BBE5C9] bg-white px-3.5 py-2 text-xs font-semibold text-[#14532D] transition-colors hover:bg-[#ECFDF5] disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <FileSpreadsheet className="h-4 w-4 text-[#16A34A]" />
                Ekspor Leger Excel
              </button>
            </>
          ) : tab === 'soal' ? (
            <>
              <button
                type="button"
                disabled={!activeClass}
                onClick={() => {
                  if (!db.settings.ai.apiKey.trim()) {
                    notify('API key AI belum diatur. Silakan atur di Pengaturan → AI (BYOK).', 'error');
                    onNavigate?.('pengaturan', { tab: 'ai' });
                    return;
                  }
                  setAiQDrawer(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#F2C97D] bg-[#FFFBEB] px-3.5 py-2 text-xs font-semibold text-[#9A5B0B] transition-colors hover:bg-[#FEF3C7] disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Sparkles className="h-4 w-4 text-[#D97706]" />
                Buat Soal via AI
              </button>
              <button
                type="button"
                disabled={classQuestions.length === 0}
                onClick={() => exportQuestionsDocx(classQuestions, activeClass, classObjectives, db.settings, true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD8EA] bg-white px-3 py-2 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-[#EFF6FF] disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <FileDown className="h-4 w-4" />
                Word
              </button>
              <button
                type="button"
                disabled={classQuestions.length === 0}
                onClick={() => exportQuestionsPdf(classQuestions, activeClass, classObjectives, db.settings, true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5C2C0] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Printer className="h-4 w-4" />
                PDF
              </button>
              <button
                type="button"
                disabled={!activeClass}
                onClick={() => setQDrawer(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-[0_4px_12px_rgba(37,99,235,0.24)] transition-all hover:bg-[#1D4ED8] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Plus className="h-4 w-4" />
                Tambah Soal
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={students.length === 0 || batchAiBusy}
                onClick={() => void runBatchReportAI()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#F2C97D] bg-[#FFFBEB] px-3.5 py-2 text-xs font-semibold text-[#9A5B0B] transition-colors hover:bg-[#FEF3C7] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {batchAiBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#D97706]" />
                ) : (
                  <Sparkles className="h-4 w-4 text-[#D97706]" />
                )}
                {batchAiProgress
                  ? `Menyusun ${batchAiProgress.done}/${batchAiProgress.total}...`
                  : 'Buat Batch AI'}
              </button>
              <button
                type="button"
                disabled={students.length === 0 || batchAiBusy}
                onClick={generateAllTemplates}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-[0_4px_12px_rgba(37,99,235,0.24)] transition-all hover:bg-[#1D4ED8] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <FileText className="h-4 w-4" />
                Isi Semua Templat
              </button>
            </>
          )}
        </div>
      </div>

      {/* 4 KPI Summary Cards — calm white on mobile (< md), pastel gradients on md: */}
      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
        <div className="flex items-center justify-between gap-2 md:gap-3 rounded-2xl border border-slate-200/80 bg-white md:border-[#D4E3FA] md:bg-gradient-to-br md:from-[#F0F6FF] md:to-[#E2EEFF] p-3.5 md:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-[0_2px_8px_rgba(37,99,235,0.06)]">
          <div className="min-w-0">
            <p className="text-[11px] md:text-xs font-medium md:font-semibold text-slate-500 md:text-[#3B5980] leading-tight">Total Siswa</p>
            <p className="mt-1 text-2xl md:text-3xl font-bold md:font-extrabold leading-none tracking-tight tabular-nums text-slate-900 md:text-[#0F2440]">
              {students.length}
            </p>
            <p className="mt-1 text-[11px] font-medium text-slate-500 md:text-[#4F6A8C] truncate">
              Kelas {activeClass?.nama || '—'} · Sem. {semester}
            </p>
          </div>
          <div className="hidden md:flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#D6E7FF] text-[#2563EB]">
            <Users className="h-6 w-6" />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 md:gap-3 rounded-2xl border border-slate-200/80 bg-white md:border-[#BFEBD2] md:bg-gradient-to-br md:from-[#F0FDF4] md:to-[#DCFCE7] p-3.5 md:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-[0_2px_8px_rgba(22,163,74,0.06)]">
          <div className="min-w-0">
            <p className="text-[11px] md:text-xs font-medium md:font-semibold text-slate-500 md:text-[#166534] leading-tight">Sudah Dinilai</p>
            <p className="mt-1 text-2xl md:text-3xl font-bold md:font-extrabold leading-none tracking-tight tabular-nums text-slate-900 md:text-[#0F2440]">
              {kpiStats.scoredCount}/{students.length}
            </p>
            <p className="mt-1 text-[11px] font-medium tabular-nums text-slate-500 md:text-[#166534]/80 truncate">
              {kpiStats.tuntas} tuntas · {kpiStats.belum} belum
            </p>
          </div>
          <div className="hidden md:flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#C9F5DB] text-[#16A34A]">
            <CheckCircle2 className="h-6 w-6" />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 md:gap-3 rounded-2xl border border-slate-200/80 bg-white md:border-[#F6D7A8] md:bg-gradient-to-br md:from-[#FFF9EE] md:to-[#FFEFD5] p-3.5 md:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-[0_2px_8px_rgba(217,119,6,0.06)]">
          <div className="min-w-0">
            <p className="text-[11px] md:text-xs font-medium md:font-semibold text-slate-500 md:text-[#9A5B0B] leading-tight">Rata-rata Kelas</p>
            <p className="mt-1 text-2xl md:text-3xl font-bold md:font-extrabold leading-none tracking-tight tabular-nums text-slate-900 md:text-[#0F2440]">
              {kpiStats.avg ?? '—'}
            </p>
            <p className="mt-1 text-[11px] font-medium tabular-nums text-slate-500 md:text-[#9A5B0B]/85">
              {labels.ketuntasan}: {kktp}
            </p>
          </div>
          <div className="hidden md:flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#FDE4B8] text-[#D97706]">
            <BarChart3 className="h-6 w-6" />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 md:gap-3 rounded-2xl border border-slate-200/80 bg-white md:border-[#DDD0FA] md:bg-gradient-to-br md:from-[#F7F3FF] md:to-[#EDE5FF] p-3.5 md:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-[0_2px_8px_rgba(124,58,237,0.06)]">
          <div className="min-w-0">
            <p className="text-[11px] md:text-xs font-medium md:font-semibold text-slate-500 md:text-[#5B21B6] leading-tight">Bank Soal</p>
            <p className="mt-1 text-2xl md:text-3xl font-bold md:font-extrabold leading-none tracking-tight tabular-nums text-slate-900 md:text-[#0F2440]">
              {allClassQuestionsCount}
            </p>
            <p className="mt-1 text-[11px] font-medium tabular-nums text-slate-500 md:text-[#5B21B6]/80">
              {totalQuestionScore} poin aktif
            </p>
          </div>
          <div className="hidden md:flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#E2D6FC] text-[#7C3AED]">
            <BookOpenCheck className="h-6 w-6" />
          </div>
        </div>
      </div>

      {/* Control Strip: Mobile Filter Bottom Sheet Trigger (< md) & Desktop Inline Controls (md:) */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 md:border-[#DCE6F3] bg-white p-3.5 md:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-[0_2px_10px_rgba(15,41,74,0.04)] lg:flex-row lg:items-end lg:justify-between">
        {/* Mobile compact filter trigger */}
        <button
          type="button"
          onClick={() => setFilterSheetOpen(true)}
          className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 min-h-[44px] text-left active:scale-[0.99] md:hidden"
        >
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 truncate">
              {activeClass ? `Kelas ${activeClass.nama} — ${activeClass.mapel}` : 'Pilih Kelas'}
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              Semester {semester} · {labels.ketuntasan} {kktp}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filter
          </span>
        </button>

        <div className="overflow-x-auto no-scrollbar">
          <div className="inline-flex min-w-max items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-100/80 md:border-[#E2EBF6] md:bg-[#F2F6FC] p-1">
            {(
              [
                { id: 'nilai', label: 'Buku Nilai Digital', icon: FileSpreadsheet },
                { id: 'soal', label: 'Bank Soal & Kisi-Kisi', count: classQuestions.length, icon: BookOpenCheck },
                { id: 'rapor', label: 'Deskripsi Rapor', icon: FileText },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap',
                    active
                      ? 'bg-[#2563EB] text-white shadow-[0_3px_8px_rgba(37,99,235,0.24)]'
                      : 'text-[#3B5980] hover:bg-white hover:text-[#0F2440]',
                  )}
                >
                  <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-white' : 'text-[#2563EB]')} />
                  <span>{item.label}</span>
                  {'count' in item && typeof item.count === 'number' ? (
                    <span
                      className={cn(
                        'inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums leading-none',
                        active ? 'bg-white/25 text-white' : 'bg-[#E2EEFF] text-[#1D4ED8]',
                      )}
                    >
                      {item.count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        <div className="hidden md:grid md:grid-cols-2 lg:flex lg:items-end gap-3 shrink-0">
          <label className="block space-y-1.5 sm:w-40">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#183153]">
              <CalendarDays className="h-3.5 w-3.5 text-[#2563EB]" />
              Semester
            </span>
            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value as 'Ganjil' | 'Genap')}
              aria-label="Pilih semester"
              className="w-full rounded-xl border border-[#D5E1F0] bg-[#F8FBFF] px-3 py-2 text-sm font-medium text-[#0F2440] transition-colors hover:border-[#93B8EA] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
            >
              <option value="Ganjil">Sem. Ganjil</option>
              <option value="Genap">Sem. Genap</option>
            </select>
          </label>

          <label className="block space-y-1.5 sm:w-60">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#183153]">
              <GraduationCap className="h-3.5 w-3.5 text-[#2563EB]" />
              Kelas Aktif
            </span>
            <select
              value={activeClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              aria-label="Pilih kelas"
              className="w-full rounded-xl border border-[#D5E1F0] bg-[#F8FBFF] px-3 py-2 text-sm font-medium text-[#0F2440] transition-colors hover:border-[#93B8EA] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
            >
              {db.classes.length === 0 ? <option value="">Belum ada kelas</option> : null}
              {db.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  Kelas {c.nama} — {c.mapel}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Mobile Bottom Sheet: Pilih Kelas & Semester */}
      <Drawer
        open={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        title="Filter Kelas & Semester"
        subtitle="Pilih rombel aktif dan semester untuk menampilkan nilai & bank soal."
        footer={
          <Button variant="primary" onClick={() => setFilterSheetOpen(false)}>
            Terapkan
          </Button>
        }
      >
        <div className="space-y-4">
          <Field label="Semester">
            <Select
              value={semester}
              onChange={(e) => setSemester(e.target.value as 'Ganjil' | 'Genap')}
            >
              <option value="Ganjil">Semester Ganjil</option>
              <option value="Genap">Semester Genap</option>
            </Select>
          </Field>
          <Field label="Kelas Aktif">
            <Select
              value={activeClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
            >
              {db.classes.length === 0 ? <option value="">Belum ada kelas</option> : null}
              {db.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  Kelas {c.nama} — {c.mapel}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Drawer>

      {/* Tab 1: Spreadsheet Gradebook with Sticky Header & Sticky Left Student Column */}
      {tab === 'nilai' ? (
        students.length === 0 ? (
          <div className="rounded-2xl border border-[#DCE6F3] bg-white p-4 shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
            <EmptyState
              icon={<FileSpreadsheet className="h-5 w-5 text-[#2563EB]" />}
              title={db.classes.length === 0 ? 'Belum ada data kelas' : 'Belum ada siswa di kelas ini'}
              description={
                db.classes.length === 0
                  ? 'Tambahkan kelas dan daftar siswa terlebih dahulu, atau impor langsung dari Excel.'
                  : 'Tambahkan data siswa di menu Kelas & Jadwal untuk mulai mengisi buku nilai.'
              }
              actionLabel={db.classes.length === 0 ? 'Buka Kelas & Jadwal' : 'Impor / Tambah Siswa'}
              onAction={() => onNavigate?.('kelas', { tab: db.classes.length === 0 ? 'rombel' : 'siswa' })}
            />
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-[#DCE6F3] bg-white shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D7E6FA] bg-[#EDF4FF] px-4 py-3.5 sm:px-5 text-xs text-[#243D5C]">
              <div className="flex flex-wrap items-center gap-3 min-w-0 w-full sm:w-auto">
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647E9E]" />
                  <input
                    type="search"
                    value={studentQuery}
                    onChange={(e) => setStudentQuery(e.target.value)}
                    placeholder="Cari nama atau NIS siswa..."
                    aria-label="Cari siswa"
                    className="w-full rounded-xl border border-[#D5E1F0] bg-white py-2.5 sm:py-2 pl-9 pr-3 text-sm sm:text-xs font-medium text-[#0F2440] placeholder:text-[#7E96B5] transition-colors hover:border-[#93B8EA] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                </div>
                <span className="leading-snug">
                  {isMerdeka ? (
                    (() => {
                      const mw = getMerdekaWeights(w);
                      return (
                        <>
                          Bobot: Sumatif {labels.tujuan}{' '}
                          <strong className="tabular-nums text-[#0F2440]">{mw.sumatifTp}%</strong> ·{' '}
                          {labels.ujianTengah}{' '}
                          <strong className="tabular-nums text-[#0F2440]">{mw.sts}%</strong> ·{' '}
                          {labels.ujianAkhir}{' '}
                          <strong className="tabular-nums text-[#0F2440]">{mw.sas}%</strong> ·{' '}
                          {labels.ulanganHarian} <strong className="tabular-nums text-[#0F2440]">0%</strong>
                          {semObjectives.length === 0 ? (
                            <button
                              type="button"
                              onClick={() => onNavigate?.('perangkat')}
                              className="ml-2 font-bold text-[#1D4ED8] underline hover:text-[#1E40AF]"
                            >
                              Tambah {labels.tujuan} semester {semester}
                            </button>
                          ) : null}
                        </>
                      );
                    })()
                  ) : (
                    <>
                      Bobot: Tugas <strong className="tabular-nums text-[#0F2440]">{w.tugas}%</strong> · Praktik{' '}
                      <strong className="tabular-nums text-[#0F2440]">{w.praktik}%</strong> · {labels.ulanganHarian}{' '}
                      <strong className="tabular-nums text-[#0F2440]">{w.formatif}%</strong> · Sumatif{' '}
                      <strong className="tabular-nums text-[#0F2440]">{w.sumatif}%</strong>
                    </>
                  )}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="hidden xl:inline-flex items-center gap-1 rounded-full border border-[#CBD8EA] bg-white px-2.5 py-1 text-[11px] font-medium text-[#4F6A8C]">
                  <Keyboard className="h-3 w-3 text-[#2563EB]" />
                  Tab / Enter / ↑↓←→
                </span>
                <span className="inline-flex items-center rounded-full border border-[#BFDBFE] bg-[#DBEAFE] px-3 py-1 text-xs font-bold tabular-nums text-[#1D4ED8]">
                  {labels.ketuntasan}: {kktp}
                </span>
              </div>
            </div>

            {/* Mobile Single-Assessment Input Mode (< md) — 1 numeric input per student row */}
            <div className="bg-white md:hidden">
              {(() => {
                type MobileCol =
                  | { key: string; short: string; label: string; kind: 'tp'; tpId: string }
                  | { key: string; short: string; label: string; kind: 'field'; field: 'tugas' | 'praktik' | 'formatif' | 'sumatif' | 'sts' | 'sas' }
                  | { key: string; short: string; label: string; kind: 'rekap' };

                const cols: MobileCol[] = isMerdeka
                  ? [
                      ...semObjectives.map((obj, tpIdx) => ({
                        key: `tp:${obj.id}`,
                        short: obj.kode || `TP ${tpIdx + 1}`,
                        label: obj.kode ? `${obj.kode} — ${obj.tujuanText}` : `${labels.tujuan} ${tpIdx + 1}`,
                        kind: 'tp' as const,
                        tpId: obj.id,
                      })),
                      { key: 'formatif', short: 'Formatif', label: `${labels.ulanganHarian} (Umpan Balik)`, kind: 'field' as const, field: 'formatif' as const },
                      { key: 'sts', short: 'STS', label: labels.ujianTengah, kind: 'field' as const, field: 'sts' as const },
                      { key: 'sas', short: 'SAS', label: labels.ujianAkhir, kind: 'field' as const, field: 'sas' as const },
                      { key: 'rekap', short: 'Rekap', label: 'Rekap Nilai Rapor', kind: 'rekap' as const },
                    ]
                  : [
                      { key: 'tugas', short: 'Tugas', label: 'Nilai Tugas', kind: 'field' as const, field: 'tugas' as const },
                      { key: 'praktik', short: 'Praktik', label: 'Nilai Praktik', kind: 'field' as const, field: 'praktik' as const },
                      { key: 'formatif', short: 'UH', label: labels.ulanganHarian, kind: 'field' as const, field: 'formatif' as const },
                      { key: 'sumatif', short: 'Sumatif', label: 'Nilai Sumatif', kind: 'field' as const, field: 'sumatif' as const },
                      { key: 'rekap', short: 'Rekap', label: 'Rekap Nilai Akhir', kind: 'rekap' as const },
                    ];

                const activeCol = cols.find((c) => c.key === mobileAssessKey) || cols[0];

                return (
                  <>
                    {/* Assessment Chip Selector Strip */}
                    <div className="border-b border-slate-100 bg-slate-50/70 px-3.5 py-2.5 space-y-1.5">
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                        {cols.map((col) => {
                          const selected = col.key === activeCol.key;
                          return (
                            <button
                              key={col.key}
                              type="button"
                              onClick={() => setMobileAssessKey(col.key)}
                              className={cn(
                                'inline-flex min-h-[38px] shrink-0 items-center rounded-xl border px-3 text-xs font-semibold whitespace-nowrap transition-colors active:scale-[0.96]',
                                selected
                                  ? 'border-slate-900 bg-slate-900 text-white'
                                  : 'border-slate-200 bg-white text-slate-700',
                              )}
                            >
                              {col.short}
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[11px] text-slate-500 line-clamp-1 px-0.5">
                        Input: <strong className="font-semibold text-slate-800">{activeCol.label}</strong>
                      </p>
                    </div>

                    {/* Vertical Student List — 1 input per row */}
                    {filteredStudents.length === 0 ? (
                      <div className="px-4 py-10 text-center text-sm text-slate-500">
                        Tidak ada siswa yang cocok dengan pencarian &ldquo;{studentQuery}&rdquo;.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {filteredStudents.map((s, rowIdx) => {
                          const g = classGrades.get(s.id);
                          const finalScore = g ? computeFinalScore(g, w, scoreOptions) : null;
                          const status = getMasteryStatus(finalScore, kktp, isMerdeka);

                          if (activeCol.kind === 'rekap') {
                            return (
                              <div key={s.id} className="flex items-center justify-between gap-3 px-4 py-3">
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-slate-900 truncate">
                                    <span className="mr-1.5 font-mono text-xs font-medium text-slate-400 tabular-nums">
                                      {rowIdx + 1}.
                                    </span>
                                    {s.nama}
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                                    {s.nis || s.nisn || 'Tanpa NIS/NISN'}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span
                                    className={cn(
                                      'inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold',
                                      STATUS_PILL_CLS(status),
                                    )}
                                  >
                                    {status}
                                  </span>
                                  <span className="w-10 text-right text-lg font-extrabold tabular-nums text-slate-900">
                                    {finalScore !== null ? String(Math.round(finalScore)) : '—'}
                                  </span>
                                </div>
                              </div>
                            );
                          }

                          const value =
                            activeCol.kind === 'tp'
                              ? g?.tpScores?.[activeCol.tpId]
                              : g?.[activeCol.field];
                          const isBelow = typeof value === 'number' && value < kktp;
                          const isFeedbackOnly = activeCol.kind === 'field' && activeCol.field === 'formatif' && isMerdeka;

                          return (
                            <div key={s.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-semibold text-slate-900 truncate leading-tight">
                                  <span className="mr-1.5 font-mono text-xs font-medium text-slate-400 tabular-nums">
                                    {rowIdx + 1}.
                                  </span>
                                  {s.nama}
                                </p>
                                <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                                  {s.nis || s.nisn || 'Tanpa NIS'}
                                  {finalScore !== null ? ` · NA ${Math.round(finalScore)}` : ''}
                                </p>
                              </div>
                              <input
                                type="number"
                                inputMode="numeric"
                                min={0}
                                max={100}
                                placeholder="–"
                                aria-label={`${activeCol.short} ${s.nama}`}
                                value={value ?? ''}
                                onChange={(e) => {
                                  if (activeCol.kind === 'tp') {
                                    updateTpScoreCell(s.id, activeCol.tpId, e.target.value);
                                  } else {
                                    updateGradeCell(s.id, activeCol.field, e.target.value);
                                  }
                                }}
                                className={cn(
                                  'h-11 w-20 shrink-0 rounded-xl border text-center text-base font-bold tabular-nums transition-colors focus:outline-none focus:ring-2 focus:ring-slate-900/15',
                                  isFeedbackOnly
                                    ? 'border-slate-200 bg-slate-100 text-slate-700 focus:bg-white'
                                    : isBelow
                                      ? 'border-rose-300 bg-rose-50 text-rose-700 focus:border-rose-500'
                                      : typeof value === 'number'
                                        ? 'border-slate-300 bg-white text-slate-900 focus:border-slate-900'
                                        : 'border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-slate-900',
                                )}
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            {/* Desktop Spreadsheet Table (>= md) */}
            <div className="hidden md:block overflow-auto max-h-[calc(100vh-330px)]">
              {(() => {
                const legacyFields: Array<{ key: 'tugas' | 'praktik' | 'formatif' | 'sumatif'; label: string }> = [
                  { key: 'tugas', label: 'Tugas' },
                  { key: 'praktik', label: 'Praktik' },
                  { key: 'formatif', label: labels.ulanganHarian },
                  { key: 'sumatif', label: 'Sumatif' },
                ];
                const merdekaMaxCol = semObjectives.length + 2;
                const legacyMaxCol = legacyFields.length - 1;
                const gradeInputClass = (val: number | null | undefined, isFeedbackOnly = false) =>
                  cn(
                    'sheet-input h-9 w-20 rounded-lg border px-2 text-center text-sm tabular-nums transition-colors focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25',
                    isFeedbackOnly
                      ? 'border-[#DCE6F3] bg-[#F1F5F9] text-[#475569] placeholder:text-[#94A3B8] hover:border-[#94A3B8] focus:border-[#2563EB] focus:bg-white'
                      : typeof val === 'number' && val < kktp
                        ? 'border-[#FCA5A5] bg-[#FEF2F2] font-bold text-[#B91C1C] placeholder:text-[#FCA5A5] hover:border-[#DC2626] focus:border-[#DC2626]'
                        : typeof val === 'number'
                          ? 'border-[#BFDBFE] bg-[#EFF6FF] font-bold text-[#0F2440] placeholder:text-[#94A3B8] hover:border-[#2563EB] focus:border-[#2563EB] focus:bg-white'
                          : 'border-[#DCE6F3] bg-[#F8FBFF] text-[#0F2440] placeholder:text-[#94A3B8] hover:border-[#93B8EA] focus:border-[#2563EB] focus:bg-white',
                  );
                return (
                  <table className="w-full min-w-[820px] border-collapse text-sm tabular-nums">
                    <thead className="sticky top-0 z-20 bg-[#F2F6FC]">
                      <tr className="border-b border-[#E2EBF6] text-xs font-semibold text-[#4F6A8C]">
                        <th className="sticky left-0 z-30 min-w-[240px] border-r border-[#E2EBF6] bg-[#F2F6FC] px-4 py-3 text-left">
                          No. &amp; Nama Siswa
                        </th>
                        {isMerdeka ? (
                          <>
                            {semObjectives.map((obj, tpIdx) => (
                              <th
                                key={obj.id}
                                title={`${obj.kode}: ${obj.tujuanText}`}
                                className="w-24 whitespace-nowrap px-2 py-3 text-center font-bold tabular-nums text-[#1D4ED8]"
                              >
                                {obj.kode || `${labels.tujuan}-${tpIdx + 1}`}
                              </th>
                            ))}
                            <th className="w-28 px-2.5 py-3 text-center">
                              {labels.ulanganHarian}
                              <span className="block text-[10px] font-normal text-[#647E9E]">Umpan Balik</span>
                            </th>
                            <th className="w-24 px-2.5 py-3 text-center">{labels.ujianTengah}</th>
                            <th className="w-24 px-2.5 py-3 text-center">{labels.ujianAkhir}</th>
                          </>
                        ) : (
                          legacyFields.map((col) => (
                            <th key={col.key} className="w-24 px-2.5 py-3 text-center">
                              {col.label}
                            </th>
                          ))
                        )}
                        <th className="w-28 border-l border-[#D4E3FA] bg-[#DBEAFE] px-3 py-3 text-center font-bold text-[#1D4ED8]">
                          Nilai Rapor
                        </th>
                        <th className="w-36 px-3 py-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDF2F8] bg-white">
                      {filteredStudents.length === 0 ? (
                        <tr>
                          <td colSpan={12} className="bg-white px-4 py-10 text-center text-sm text-[#4F6A8C]">
                            Tidak ada siswa yang cocok dengan pencarian &ldquo;{studentQuery}&rdquo;.
                          </td>
                        </tr>
                      ) : null}
                      {filteredStudents.map((s, rowIdx) => {
                        const g = classGrades.get(s.id);
                        const finalScore = g ? computeFinalScore(g, w, scoreOptions) : null;
                        const status = getMasteryStatus(finalScore, kktp, isMerdeka);
                        return (
                          <tr
                            key={s.id}
                            className="group h-14 bg-white transition-colors hover:bg-[#F8FBFF] focus-within:bg-[#EFF6FF]/60"
                          >
                            <td className="sticky left-0 z-10 border-r border-[#EDF2F8] bg-white px-4 py-2 transition-colors group-hover:bg-[#F8FBFF] group-focus-within:bg-[#EFF6FF]">
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span className="w-5 shrink-0 text-right text-xs font-semibold tabular-nums text-[#647E9E]">
                                  {rowIdx + 1}.
                                </span>
                                <div className="min-w-0">
                                  <p className="max-w-[195px] truncate text-sm font-bold leading-tight text-[#0F2440]">
                                    {s.nama}
                                  </p>
                                  <p className="mt-0.5 text-[11px] font-medium tabular-nums leading-tight text-[#647E9E]">
                                    {s.nis || s.nisn || 'Tanpa NIS/NISN'}
                                  </p>
                                </div>
                              </div>
                            </td>
                            {isMerdeka ? (
                              <>
                                {semObjectives.map((obj, tpIdx) => {
                                  const tpVal = g?.tpScores?.[obj.id];
                                  return (
                                    <td key={obj.id} className="px-2 py-1.5 text-center">
                                      <input
                                        ref={(el) => {
                                          cellRefs.current[`${rowIdx}-${tpIdx}`] = el;
                                        }}
                                        type="number"
                                        min={0}
                                        max={100}
                                        placeholder="–"
                                        value={tpVal ?? ''}
                                        onChange={(e) => updateTpScoreCell(s.id, obj.id, e.target.value)}
                                        onKeyDown={(e) => handleGradeKeyDown(e, rowIdx, tpIdx, merdekaMaxCol)}
                                        aria-label={`${obj.kode || `${labels.tujuan}-${tpIdx + 1}`} ${s.nama}`}
                                        className={gradeInputClass(tpVal)}
                                      />
                                    </td>
                                  );
                                })}
                                {(['formatif', 'sts', 'sas'] as const).map((field, fIdx) => {
                                  const colIdx = semObjectives.length + fIdx;
                                  const val = g?.[field];
                                  const ariaLabel =
                                    field === 'formatif'
                                      ? `${labels.ulanganHarian} ${s.nama}`
                                      : field === 'sts'
                                        ? `${labels.ujianTengah} ${s.nama}`
                                        : `${labels.ujianAkhir} ${s.nama}`;
                                  return (
                                    <td key={field} className="px-2 py-1.5 text-center">
                                      <input
                                        ref={(el) => {
                                          cellRefs.current[`${rowIdx}-${colIdx}`] = el;
                                        }}
                                        type="number"
                                        min={0}
                                        max={100}
                                        placeholder="–"
                                        value={val ?? ''}
                                        onChange={(e) => updateGradeCell(s.id, field, e.target.value)}
                                        onKeyDown={(e) => handleGradeKeyDown(e, rowIdx, colIdx, merdekaMaxCol)}
                                        aria-label={ariaLabel}
                                        className={gradeInputClass(val, field === 'formatif')}
                                      />
                                    </td>
                                  );
                                })}
                              </>
                            ) : (
                              legacyFields.map((col, colIdx) => {
                                const val = g?.[col.key];
                                return (
                                  <td key={col.key} className="px-2 py-1.5 text-center">
                                    <input
                                      ref={(el) => {
                                        cellRefs.current[`${rowIdx}-${colIdx}`] = el;
                                      }}
                                      type="number"
                                      min={0}
                                      max={100}
                                      placeholder="–"
                                      value={val ?? ''}
                                      onChange={(e) => updateGradeCell(s.id, col.key, e.target.value)}
                                      onKeyDown={(e) => handleGradeKeyDown(e, rowIdx, colIdx, legacyMaxCol)}
                                      aria-label={`${col.label} ${s.nama}`}
                                      className={gradeInputClass(val)}
                                    />
                                  </td>
                                );
                              })
                            )}
                            <td className="border-l border-[#E2EBF6] bg-[#EFF6FF]/70 px-3 py-2 text-center text-base font-extrabold tabular-nums text-[#0F2440]">
                              {finalScore !== null ? String(Math.round(finalScore)) : '—'}
                            </td>
                            <td className="px-3 py-2 text-center">
                              <span
                                className={cn(
                                  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold',
                                  STATUS_PILL_CLS(status),
                                )}
                              >
                                {status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                );
              })()}
            </div>
          </div>
        )
      ) : null}

      {/* Tab 2: Expandable Card List Question Bank */}
      {tab === 'soal' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DCE6F3] bg-white p-3.5 shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
            <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#E2EBF6] bg-[#F2F6FC] p-1">
              {['Semua', 'Ulangan Harian', 'STS/PTS', 'SAS/PAS'].map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setExamFilter(kind)}
                  className={cn(
                    'whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-all',
                    examFilter === kind
                      ? 'bg-[#2563EB] text-white shadow-[0_3px_8px_rgba(37,99,235,0.24)]'
                      : 'text-[#3B5980] hover:bg-white hover:text-[#0F2440]',
                  )}
                >
                  {kind === 'STS/PTS'
                    ? labels.ujianTengah
                    : kind === 'SAS/PAS'
                      ? labels.ujianAkhir
                      : kind === 'Ulangan Harian'
                        ? labels.ulanganHarian
                        : kind}
                </button>
              ))}
            </div>
            {classQuestions.length > 0 ? (
              <span
                className={cn(
                  'inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold tabular-nums',
                  totalQuestionScore === 100
                    ? 'border-[#BBF7D0] bg-[#DCFCE7] text-[#166534]'
                    : 'border-[#F2C97D] bg-[#FEF3C7] text-[#9A5B0B]',
                )}
              >
                Total Skor: {totalQuestionScore} poin {totalQuestionScore === 100 ? '(Pas 100)' : '(Konversi ke 100 saat nilai)'}
              </span>
            ) : null}
          </div>

          {pendingDeleteQ ? (
            <ConfirmBar
              message="Hapus butir soal ini dari bank soal?"
              onConfirm={() => {
                onUpdate((prev) => ({ ...prev, questions: prev.questions.filter((q) => q.id !== pendingDeleteQ.id) }));
                setPendingDeleteQ(null);
                notify('Soal dihapus.', 'info');
              }}
              onCancel={() => setPendingDeleteQ(null)}
            />
          ) : null}

          {classQuestions.length === 0 ? (
            <div className="rounded-2xl border border-[#DCE6F3] bg-white p-4 shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
              <EmptyState
                icon={<FileSpreadsheet className="h-5 w-5 text-[#2563EB]" />}
                title="Bank soal masih kosong"
                description="Buat butir soal beserta kisi-kisi dan kunci jawaban, lalu ekspor ke Word (.docx) untuk dicetak."
                actionLabel="Tambah Soal"
                onAction={() => setQDrawer(true)}
              />
            </div>
          ) : (
            <div className="space-y-3">
              {classQuestions.map((q, idx) => {
                const obj = classObjectives.find((o) => o.id === q.objectiveId);
                const expanded = Boolean(expandedQIds[q.id]);
                const shortType = q.type === 'Pilihan Ganda' ? 'PG' : q.type === 'Isian Singkat' ? 'Isian' : 'Esai';
                return (
                  <div
                    key={q.id}
                    className="overflow-hidden rounded-2xl border border-[#DCE6F3] bg-white shadow-[0_2px_10px_rgba(15,41,74,0.04)] transition-all hover:border-[#BBD4F7]"
                  >
                    <div
                      onClick={() => toggleExpandQ(q.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') toggleExpandQ(q.id);
                      }}
                      className="flex cursor-pointer items-start justify-between gap-4 px-5 py-4 transition-colors hover:bg-[#F8FBFF]"
                    >
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex h-6 min-w-[28px] items-center justify-center rounded-md bg-[#EFF6FF] px-1.5 text-xs font-bold tabular-nums text-[#1D4ED8] border border-[#BFDBFE]">
                            #{idx + 1}
                          </span>
                          <span className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]">
                            {shortType}
                          </span>
                          <span
                            className={cn(
                              'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold',
                              DIFFICULTY_PILL_CLS(q.difficulty),
                            )}
                          >
                            {q.difficulty}
                          </span>
                          <span className="inline-flex items-center rounded-full border border-[#DDD0FA] bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#5B21B6]">
                            {q.examKind === 'STS/PTS'
                              ? labels.ujianTengah
                              : q.examKind === 'SAS/PAS'
                                ? labels.ujianAkhir
                                : labels.ulanganHarian}
                          </span>
                          {obj ? (
                            <span className="inline-flex items-center rounded-full border border-[#BBF7D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-[#166534]">
                              {obj.kode}
                            </span>
                          ) : null}
                          <span className="text-xs font-semibold tabular-nums text-[#647E9E]">{q.skor} poin</span>
                        </div>
                        <p className="line-clamp-2 text-sm font-semibold leading-relaxed text-[#0F2440]">
                          {q.pertanyaan}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPendingDeleteQ(q);
                          }}
                          aria-label="Hapus soal"
                          className="rounded-lg p-1.5 text-[#647E9E] transition-colors hover:bg-[#FEE2E2] hover:text-[#B91C1C]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                        <ChevronDown
                          className={cn('h-4 w-4 text-[#647E9E] transition-transform', expanded && 'rotate-180')}
                        />
                      </div>
                    </div>

                    {expanded ? (
                      <div className="space-y-3 border-t border-[#E6EEF8] bg-[#F8FBFF] px-5 py-4 text-sm">
                        {q.indikatorKisi ? (
                          <p className="rounded-xl border border-[#D4E3FA] bg-[#EFF6FF] px-3.5 py-2 text-xs text-[#1E3A5F]">
                            <strong className="text-[#0F2440]">Indikator Kisi-Kisi:</strong> {q.indikatorKisi}
                          </p>
                        ) : null}
                        <p className="leading-relaxed text-[#0F2440]">{q.pertanyaan}</p>
                        {q.type === 'Pilihan Ganda' && q.opsi.length > 0 ? (
                          <ul className="grid grid-cols-1 gap-2 text-xs text-[#243D5C] sm:grid-cols-2">
                            {q.opsi.map((opt, oi) => (
                              <li
                                key={oi}
                                className="rounded-xl border border-[#DCE6F3] bg-white px-3.5 py-2.5 font-medium"
                              >
                                <span className="mr-1.5 font-bold text-[#2563EB]">{String.fromCharCode(65 + oi)}.</span>
                                {opt}
                              </li>
                            ))}
                          </ul>
                        ) : null}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <span className="inline-flex items-center rounded-full border border-[#BBF7D0] bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-bold text-[#166534]">
                            Kunci Jawaban
                          </span>
                          <span className="text-xs font-bold text-[#1D4ED8]">{q.kunciJawaban || '—'}</span>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* Tab 3: Deskripsi Rapor */}
      {tab === 'rapor' ? (
        students.length === 0 ? (
          <div className="rounded-2xl border border-[#DCE6F3] bg-white p-4 shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
            <EmptyState
              icon={<FileSpreadsheet className="h-5 w-5 text-[#2563EB]" />}
              title="Belum ada siswa"
              description="Isi data siswa dan nilai terlebih dahulu untuk menyusun kalimat deskripsi e-Rapor."
            />
          </div>
        ) : (
          <div className="space-y-3">
            {students.map((s, idx) => {
              const g = classGrades.get(s.id);
              const finalScore = g ? computeFinalScore(g, w, scoreOptions) : null;
              const status = getMasteryStatus(finalScore, kktp, isMerdeka);
              const isBusy = busyStudentId === s.id;
              const charLen = (g?.deskripsiRapor || '').length;
              return (
                <div
                  key={s.id}
                  className="space-y-3 rounded-2xl border border-[#DCE6F3] bg-white p-5 shadow-[0_2px_10px_rgba(15,41,74,0.04)] transition-all hover:border-[#BBD4F7]"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFF6FF] text-xs font-bold tabular-nums text-[#1D4ED8]">
                        {idx + 1}
                      </span>
                      <p className="text-sm sm:text-[15px] font-bold text-[#0F2440]">{s.nama}</p>
                      <span
                        className={cn(
                          'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold tabular-nums',
                          STATUS_PILL_CLS(status),
                        )}
                      >
                        {formatScoreDisplay(finalScore, kktp, db.settings.scaleMode, isMerdeka)} · {status}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void generateReportForStudent(s.id, s.nama)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#F2C97D] bg-[#FFFBEB] px-3 py-1.5 text-xs font-semibold text-[#9A5B0B] transition-colors hover:bg-[#FEF3C7] disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D97706]" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5 text-[#D97706]" />
                        )}
                        {db.settings.ai.apiKey.trim() ? 'Generate AI' : 'Susun Otomatis'}
                      </button>
                      <button
                        type="button"
                        disabled={!g?.deskripsiRapor}
                        onClick={() => g?.deskripsiRapor && copyText(g.deskripsiRapor)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD8EA] bg-white px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-[#EFF6FF] disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Salin
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Textarea
                      rows={2}
                      value={g?.deskripsiRapor || ''}
                      onChange={(e) => saveDescription(s.id, e.target.value)}
                      placeholder="Deskripsi berbasis capaian TP tanpa angka nilai (maks. 300 karakter untuk e-Rapor)."
                    />
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#647E9E]">
                        Fokus pada kompetensi yang dikuasai &amp; perlu penguatan (tanpa angka skor mentah).
                      </span>
                      <span
                        className={cn(
                          'font-semibold tabular-nums',
                          charLen > 300 ? 'text-[#B91C1C]' : 'text-[#4F6A8C]',
                        )}
                      >
                        {charLen}/300
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : null}

      {/* Manual Question Drawer */}
      <Drawer
        open={qDrawer}
        onClose={() => setQDrawer(false)}
        title="Tambah Butir Soal"
        widthClass="max-w-xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setQDrawer(false)}>
              Batal
            </Button>
            <Button variant="primary" onClick={saveManualQuestion}>
              Simpan Soal
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Jenis Ujian">
              <Select value={qForm.examKind} onChange={(e) => setQForm({ ...qForm, examKind: e.target.value as ExamKind })}>
                <option value="Ulangan Harian">{labels.ulanganHarian}</option>
                <option value="STS/PTS">{labels.ujianTengah}</option>
                <option value="SAS/PAS">{labels.ujianAkhir}</option>
              </Select>
            </Field>
            <Field label="Bentuk Soal">
              <Select value={qForm.type} onChange={(e) => setQForm({ ...qForm, type: e.target.value as QuestionType })}>
                <option value="Pilihan Ganda">Pilihan Ganda</option>
                <option value="Isian Singkat">Isian Singkat</option>
                <option value="Esai">Esai</option>
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label={labels.tujuan}>
              <Select value={qForm.objectiveId} onChange={(e) => setQForm({ ...qForm, objectiveId: e.target.value })}>
                <option value="">Umum</option>
                {classObjectives.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.kode}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Kesulitan">
              <Select value={qForm.difficulty} onChange={(e) => setQForm({ ...qForm, difficulty: e.target.value as DifficultyLevel })}>
                <option value="Mudah">Mudah</option>
                <option value="Sedang">Sedang</option>
                <option value="Sukar">Sukar</option>
              </Select>
            </Field>
            <Field label="Skor">
              <Input type="number" min={1} value={qForm.skor} onChange={(e) => setQForm({ ...qForm, skor: e.target.value })} />
            </Field>
          </div>
          <Field label="Indikator Kisi-Kisi">
            <Input value={qForm.indikatorKisi} onChange={(e) => setQForm({ ...qForm, indikatorKisi: e.target.value })} />
          </Field>
          <Field label="Pertanyaan" required>
            <Textarea rows={3} value={qForm.pertanyaan} onChange={(e) => setQForm({ ...qForm, pertanyaan: e.target.value })} />
          </Field>
          {qForm.type === 'Pilihan Ganda' ? (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Opsi A">
                <Input value={qForm.opsiA} onChange={(e) => setQForm({ ...qForm, opsiA: e.target.value })} />
              </Field>
              <Field label="Opsi B">
                <Input value={qForm.opsiB} onChange={(e) => setQForm({ ...qForm, opsiB: e.target.value })} />
              </Field>
              <Field label="Opsi C">
                <Input value={qForm.opsiC} onChange={(e) => setQForm({ ...qForm, opsiC: e.target.value })} />
              </Field>
              <Field label="Opsi D">
                <Input value={qForm.opsiD} onChange={(e) => setQForm({ ...qForm, opsiD: e.target.value })} />
              </Field>
              {isSeniorHigh ? (
                <Field label="Opsi E (SMA/MA/SMK)" className="col-span-2">
                  <Input value={qForm.opsiE} onChange={(e) => setQForm({ ...qForm, opsiE: e.target.value })} />
                </Field>
              ) : null}
            </div>
          ) : null}
          <Field label="Kunci Jawaban">
            <Input value={qForm.kunciJawaban} onChange={(e) => setQForm({ ...qForm, kunciJawaban: e.target.value })} />
          </Field>
        </div>
      </Drawer>

      {/* AI Question Drawer */}
      <Drawer
        open={aiQDrawer}
        onClose={() => setAiQDrawer(false)}
        title="Buat Soal & Kisi-Kisi via AI"
        subtitle={activeClass ? `${db.settings.jenjang} · ${activeClass.tingkat} · ${activeClass.mapel}` : ''}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAiQDrawer(false)}>
              Batal
            </Button>
            <Button variant="ai" onClick={handleGenerateQuestions} disabled={aiBusy}>
              {aiBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {aiBusy ? 'Membuat...' : 'Generate Soal'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label={`Rujukan ${labels.tujuan}`}>
            <Select value={aiQForm.objectiveId} onChange={(e) => setAiQForm({ ...aiQForm, objectiveId: e.target.value })}>
              <option value="">Umum / manual</option>
              {classObjectives.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.kode} — {o.tujuanText.slice(0, 50)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Materi Spesifik">
            <Textarea
              rows={2}
              value={aiQForm.materi}
              onChange={(e) => setAiQForm({ ...aiQForm, materi: e.target.value })}
              placeholder="Kosongkan jika sudah memilih rujukan di atas."
            />
          </Field>
          <Field label="Jenis Ujian">
            <Select value={aiQForm.examKind} onChange={(e) => setAiQForm({ ...aiQForm, examKind: e.target.value as ExamKind })}>
              <option value="Ulangan Harian">{labels.ulanganHarian}</option>
              <option value="STS/PTS">{labels.ujianTengah}</option>
              <option value="SAS/PAS">{labels.ujianAkhir}</option>
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Bentuk Soal">
              <Select value={aiQForm.type} onChange={(e) => setAiQForm({ ...aiQForm, type: e.target.value as QuestionType })}>
                <option value="Pilihan Ganda">Pilihan Ganda</option>
                <option value="Isian Singkat">Isian Singkat</option>
                <option value="Esai">Esai</option>
              </Select>
            </Field>
            <Field label="Tingkat Kesulitan">
              <Select value={aiQForm.difficulty} onChange={(e) => setAiQForm({ ...aiQForm, difficulty: e.target.value as DifficultyLevel })}>
                <option value="Mudah">Mudah</option>
                <option value="Sedang">Sedang</option>
                <option value="Sukar">Sukar</option>
              </Select>
            </Field>
          </div>
          <Field label="Jumlah Soal">
            <Select value={aiQForm.jumlah} onChange={(e) => setAiQForm({ ...aiQForm, jumlah: e.target.value })}>
              <option value="3">3 butir</option>
              <option value="5">5 butir</option>
              <option value="10">10 butir</option>
            </Select>
          </Field>
        </div>
      </Drawer>

      {/* Batch AI Report Description Review Drawer */}
      <Drawer
        open={batchAiDrawer}
        onClose={() => setBatchAiDrawer(false)}
        title="Pratinjau Deskripsi Rapor Batch AI"
        subtitle={`Kelas ${activeClass?.nama || ''} · Diproses 8 siswa/panggilan · Bebas angka nilai mentah`}
        widthClass="max-w-3xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setBatchAiDrawer(false)}>
              Batal
            </Button>
            <Button
              variant="primary"
              onClick={applyBatchReportItems}
              disabled={!batchAiItems.some((i) => i.selected && i.deskripsi.trim())}
            >
              Terapkan ({batchAiItems.filter((i) => i.selected).length})
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#D4E3FA] bg-[#F0F6FF] px-3.5 py-2.5">
            <p className="text-xs text-[#1E3A5F]">
              Periksa dan edit bila perlu sebelum menyimpan ke buku nilai siswa.
            </p>
            <button
              type="button"
              className="shrink-0 text-xs font-bold text-[#1D4ED8] hover:underline"
              onClick={() => {
                const allSelected = batchAiItems.every((i) => i.selected);
                setBatchAiItems((prev) => prev.map((i) => ({ ...i, selected: !allSelected })));
              }}
            >
              {batchAiItems.every((i) => i.selected) ? 'Lepas Semua' : 'Pilih Semua'}
            </button>
          </div>
          {batchAiItems.map((item, idx) => (
            <div
              key={item.studentId}
              className="space-y-2 rounded-2xl border border-[#DCE6F3] bg-white p-4 shadow-[0_2px_8px_rgba(15,41,74,0.03)]"
            >
              <div className="flex items-center justify-between gap-2">
                <label className="flex cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={item.selected}
                    onChange={(e) =>
                      setBatchAiItems((prev) =>
                        prev.map((row, rIdx) => (rIdx === idx ? { ...row, selected: e.target.checked } : row)),
                      )
                    }
                    className="h-4 w-4 rounded accent-[#2563EB]"
                  />
                  <span className="text-sm font-bold text-[#0F2440]">{item.nama}</span>
                </label>
                <span
                  className={cn(
                    'text-xs font-semibold tabular-nums',
                    item.deskripsi.length > 300 ? 'text-[#B91C1C]' : 'text-[#4F6A8C]',
                  )}
                >
                  {item.deskripsi.length}/300
                </span>
              </div>
              <Textarea
                rows={2}
                value={item.deskripsi}
                onChange={(e) =>
                  setBatchAiItems((prev) =>
                    prev.map((row, rIdx) => (rIdx === idx ? { ...row, deskripsi: e.target.value } : row)),
                  )
                }
              />
            </div>
          ))}
        </div>
      </Drawer>
    </div>
  );
};
