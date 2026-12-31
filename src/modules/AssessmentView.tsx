import React, { useMemo, useRef, useState } from 'react';
import { ChevronDown, Copy, FileDown, FileSpreadsheet, Loader2, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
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
} from '../components/ui/primitives';

interface AssessmentViewProps {
  db: AppDatabase;
  onUpdate: (updater: (prev: AppDatabase) => AppDatabase) => void;
  notify: (title: string, tone?: 'success' | 'error' | 'info') => void;
  onNavigate?: (route: NavRoute, options?: { tab?: string; classId?: string }) => void;
}

export const AssessmentView: React.FC<AssessmentViewProps> = ({ db, onUpdate, notify, onNavigate }) => {
  const labels = db.settings.labels;
  const [tab, setTab] = useState<string>('nilai');
  const [selectedClassId, setSelectedClassId] = useState<string>(db.classes[0]?.id || '');
  const [semester, setSemester] = useState<'Ganjil' | 'Genap'>(db.settings.profile.semester);
  const [examFilter, setExamFilter] = useState<string>('Semua');
  const [studentQuery, setStudentQuery] = useState('');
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

  const statusTone = (status: string): BadgeTone => {
    if (status === 'Remedial') return 'rose';
    if (status === 'Perlu Bimbingan') return 'amber';
    if (status === 'Tuntas' || status === 'Pengayaan') return 'emerald';
    return 'slate';
  };

  const difficultyTone = (d: DifficultyLevel): BadgeTone => {
    if (d === 'Mudah') return 'emerald';
    if (d === 'Sukar') return 'rose';
    return 'amber';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F2440]">Asesmen, Bank Soal &amp; Nilai</h1>
          <p className="mt-1 text-sm text-[#4F6A8C]">
            Kelola buku nilai berbobot otomatis, bank soal &amp; kisi-kisi, serta deskripsi capaian e-Rapor.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {tab === 'nilai' ? (
            <>
              <ActionMenu
                items={[
                  {
                    label: 'Cetak Leger PDF',
                    onClick: () =>
                      activeClass &&
                      exportGradesPdf(
                        activeClass,
                        students,
                        Array.from(classGrades.values()),
                        db.settings,
                        undefined,
                        semObjectives,
                      ),
                    disabled: !activeClass || students.length === 0,
                  },
                ]}
              />
              <Button
                variant="primary"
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
              >
                <FileDown className="h-4 w-4" />
                Ekspor Leger Excel
              </Button>
            </>
          ) : tab === 'soal' ? (
            <>
              <Button
                variant="ai"
                onClick={() => {
                  if (!db.settings.ai.apiKey.trim()) {
                    notify('API key AI belum diatur. Silakan atur di Pengaturan → AI (BYOK).', 'error');
                    onNavigate?.('pengaturan', { tab: 'ai' });
                    return;
                  }
                  setAiQDrawer(true);
                }}
                disabled={!activeClass}
              >
                <Sparkles className="h-4 w-4" />
                Buat Soal via AI
              </Button>
              <ActionMenu
                items={[
                  {
                    label: 'Ekspor Word (.docx)',
                    onClick: () => exportQuestionsDocx(classQuestions, activeClass, classObjectives, db.settings, true),
                    disabled: classQuestions.length === 0,
                  },
                  {
                    label: 'Cetak PDF Soal & Kisi-Kisi',
                    onClick: () => exportQuestionsPdf(classQuestions, activeClass, classObjectives, db.settings, true),
                    disabled: classQuestions.length === 0,
                  },
                ]}
              />
              <Button variant="primary" onClick={() => setQDrawer(true)} disabled={!activeClass}>
                <Plus className="h-4 w-4" />
                Tambah Soal
              </Button>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="ai" onClick={runBatchReportAI} disabled={students.length === 0 || batchAiBusy}>
                {batchAiBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {batchAiProgress
                  ? `Menyusun ${batchAiProgress.done}/${batchAiProgress.total}...`
                  : 'Buat Batch AI'}
              </Button>
              <Button variant="primary" onClick={generateAllTemplates} disabled={students.length === 0 || batchAiBusy}>
                Isi Semua Templat
              </Button>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SegmentedTabs
          tabs={[
            { id: 'nilai', label: 'Buku Nilai Digital' },
            { id: 'soal', label: 'Bank Soal & Kisi-Kisi', count: classQuestions.length },
            { id: 'rapor', label: 'Deskripsi Rapor' },
          ]}
          active={tab}
          onChange={setTab}
        />
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-36">
            <Select
              value={semester}
              onChange={(e) => setSemester(e.target.value as 'Ganjil' | 'Genap')}
              aria-label="Pilih semester"
            >
              <option value="Ganjil">Sem. Ganjil</option>
              <option value="Genap">Sem. Genap</option>
            </Select>
          </div>
          <div className="w-full sm:w-56">
            <Select value={activeClassId} onChange={(e) => setSelectedClassId(e.target.value)} aria-label="Pilih kelas">
              {db.classes.length === 0 ? <option value="">Belum ada kelas</option> : null}
              {db.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  Kelas {c.nama} — {c.mapel}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      {/* Tab 1: Spreadsheet Gradebook with Sticky Header & Sticky Left Student Column */}
      {tab === 'nilai' ? (
        students.length === 0 ? (
          <EmptyState
            icon={<FileSpreadsheet className="h-5 w-5" />}
            title={db.classes.length === 0 ? 'Belum ada data kelas' : 'Belum ada siswa di kelas ini'}
            description={
              db.classes.length === 0
                ? 'Tambahkan kelas dan daftar siswa terlebih dahulu, atau impor langsung dari Excel.'
                : 'Tambahkan data siswa di menu Kelas & Jadwal untuk mulai mengisi buku nilai.'
            }
            actionLabel={db.classes.length === 0 ? 'Buka Kelas & Jadwal' : 'Impor / Tambah Siswa'}
            onAction={() => onNavigate?.('kelas', { tab: db.classes.length === 0 ? 'rombel' : 'siswa' })}
          />
        ) : (
          <div className="space-y-3">
            {(() => {
              const allScored = students
                .map((s) => {
                  const g = classGrades.get(s.id);
                  const na = g ? computeFinalScore(g, w, scoreOptions) : null;
                  return { na, status: getMasteryStatus(na, kktp, isMerdeka) };
                })
                .filter((x) => x.na !== null);
              const avgScore =
                allScored.length > 0
                  ? Math.round(allScored.reduce((a, b) => a + (b.na as number), 0) / allScored.length)
                  : null;
              const tuntasCount = allScored.filter((x) => x.status === 'Tuntas' || x.status === 'Pengayaan').length;
              const belumCount = allScored.length - tuntasCount;
              return (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <Card className="px-4 py-3 flex items-center justify-between">
                    <span className="text-xs font-medium text-[#4F6A8C]">Total Siswa</span>
                    <span className="font-mono tabular-nums text-base font-semibold text-[#0F2440]">{students.length}</span>
                  </Card>
                  <Card className="px-4 py-3 flex items-center justify-between">
                    <span className="text-xs font-medium text-[#4F6A8C]">Sudah Dinilai</span>
                    <span className="font-mono tabular-nums text-base font-semibold text-[#1D4ED8]">{allScored.length}/{students.length}</span>
                  </Card>
                  <Card className="px-4 py-3 flex items-center justify-between">
                    <span className="text-xs font-medium text-[#4F6A8C]">Rata-rata Kelas</span>
                    <span className="font-mono tabular-nums text-base font-semibold text-[#0F2440]">{avgScore ?? '—'}</span>
                  </Card>
                  <Card className="px-4 py-3 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#4F6A8C]">Ketuntasan</span>
                    <span className="font-mono tabular-nums text-xs font-semibold">
                      <span className="text-[#0E5A36]">{tuntasCount} T</span>
                      <span className="mx-1 text-[#7D9BC2]">·</span>
                      <span className="text-[#8B1E1E]">{belumCount} B</span>
                    </span>
                  </Card>
                </div>
              );
            })()}

            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#BFD2EA] px-4 py-3 bg-[#DCE7F5] text-xs text-[#243D5C]">
                <div className="flex flex-wrap items-center gap-3 min-w-0">
                  <div className="relative w-56 sm:w-64">
                    <Search className="h-3.5 w-3.5 text-[#4F6A8C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={studentQuery}
                      onChange={(e) => setStudentQuery(e.target.value)}
                      placeholder="Cari nama atau NIS siswa..."
                      aria-label="Cari siswa"
                      className="w-full rounded-lg border border-[#94B2D8] bg-[#EBF2FB] pl-8 pr-3 py-1.5 min-h-[34px] text-xs text-[#0F2440] placeholder:text-[#647E9E] focus:border-[#1D4ED8] focus:bg-[#F5F9FF] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
                    />
                  </div>
                  <span className="leading-snug">
                    {isMerdeka ? (
                      (() => {
                        const mw = getMerdekaWeights(w);
                        return (
                          <>
                            Bobot: Sumatif {labels.tujuan}{' '}
                            <strong className="font-mono tabular-nums text-[#0F2440]">{mw.sumatifTp}%</strong> ·{' '}
                            {labels.ujianTengah}{' '}
                            <strong className="font-mono tabular-nums text-[#0F2440]">{mw.sts}%</strong> ·{' '}
                            {labels.ujianAkhir}{' '}
                            <strong className="font-mono tabular-nums text-[#0F2440]">{mw.sas}%</strong> ·{' '}
                            {labels.ulanganHarian} <strong className="font-mono tabular-nums text-[#0F2440]">0%</strong>
                            {semObjectives.length === 0 ? (
                              <button
                                type="button"
                                onClick={() => onNavigate?.('perangkat')}
                                className="ml-2 underline font-semibold text-[#1D4ED8] hover:text-[#1E40AF]"
                              >
                                Tambah {labels.tujuan} semester {semester}
                              </button>
                            ) : null}
                          </>
                        );
                      })()
                    ) : (
                      <>
                        Bobot: Tugas <strong className="font-mono tabular-nums text-[#0F2440]">{w.tugas}%</strong> · Praktik{' '}
                        <strong className="font-mono tabular-nums text-[#0F2440]">{w.praktik}%</strong> · {labels.ulanganHarian}{' '}
                        <strong className="font-mono tabular-nums text-[#0F2440]">{w.formatif}%</strong> · Sumatif{' '}
                        <strong className="font-mono tabular-nums text-[#0F2440]">{w.sumatif}%</strong>
                      </>
                    )}
                    <span className="hidden xl:inline text-[#4F6A8C] ml-2">
                      · Gunakan Tab / Enter / ↑↓←→
                    </span>
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <StatusBadge tone="blue">
                    {labels.ketuntasan}: {kktp}
                  </StatusBadge>
                </div>
              </div>
              <div className="overflow-auto max-h-[calc(100vh-330px)]">
                {(() => {
                  const legacyFields: Array<{ key: 'tugas' | 'praktik' | 'formatif' | 'sumatif'; label: string }> = [
                    { key: 'tugas', label: 'Tugas' },
                    { key: 'praktik', label: 'Praktik' },
                    { key: 'formatif', label: labels.ulanganHarian },
                    { key: 'sumatif', label: 'Sumatif' },
                  ];
                  const merdekaMaxCol = semObjectives.length + 2; // TP cols + Formatif + STS + SAS
                  const legacyMaxCol = legacyFields.length - 1;
                  const gradeInputClass = (val: number | null | undefined, isFeedbackOnly = false) =>
                    cn(
                      'sheet-input w-20 h-9 rounded-md border px-2 text-center font-mono tabular-nums text-sm focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25',
                      isFeedbackOnly
                        ? 'border-[#B2C8E4] bg-[#E8F0FA] text-[#334E6F] placeholder:text-[#7E98B8] hover:border-[#6E92BE] focus:border-[#1D4ED8] focus:bg-[#F5F9FF]'
                        : typeof val === 'number' && val < kktp
                          ? 'border-[#E6A29E] bg-[#FCE8E6] text-[#8B1E1E] font-semibold placeholder:text-[#A36966] hover:border-[#B91C1C] focus:border-[#B91C1C] focus:bg-[#FCE8E6]'
                          : typeof val === 'number'
                            ? 'border-[#8EAAD0] bg-[#EBF2FB] text-[#0F2440] font-semibold placeholder:text-[#7E98B8] hover:border-[#1D4ED8] focus:border-[#1D4ED8] focus:bg-[#F5F9FF]'
                            : 'border-[#94B2D8] bg-[#E3ECF7] text-[#0F2440] placeholder:text-[#6E89AA] hover:border-[#1D4ED8] focus:border-[#1D4ED8] focus:bg-[#F5F9FF]',
                    );
                  return (
                    <table className="w-full min-w-[820px] text-sm border-collapse tabular-nums">
                      <thead className="sticky top-0 z-20 bg-[#CFE0F5]">
                        <tr className="border-b border-[#9EB9DA] text-xs font-semibold text-[#1E3A5F]">
                          <th className="sticky left-0 z-30 bg-[#CFE0F5] px-3 py-3 text-left border-r border-[#9EB9DA] min-w-[235px]">
                            No. &amp; Nama Siswa
                          </th>
                          {isMerdeka ? (
                            <>
                              {semObjectives.map((obj, tpIdx) => (
                                <th
                                  key={obj.id}
                                  title={`${obj.kode}: ${obj.tujuanText}`}
                                  className="px-2 py-3 w-24 text-center font-mono whitespace-nowrap"
                                >
                                  {obj.kode || `${labels.tujuan}-${tpIdx + 1}`}
                                </th>
                              ))}
                              <th className="px-2.5 py-3 w-28 text-center">
                                {labels.ulanganHarian}
                                <span className="block text-[10px] font-normal text-[#4F6A8C]">Umpan Balik</span>
                              </th>
                              <th className="px-2.5 py-3 w-24 text-center">{labels.ujianTengah}</th>
                              <th className="px-2.5 py-3 w-24 text-center">{labels.ujianAkhir}</th>
                            </>
                          ) : (
                            legacyFields.map((col) => (
                              <th key={col.key} className="px-2.5 py-3 w-24 text-center">
                                {col.label}
                              </th>
                            ))
                          )}
                          <th className="px-3 py-3 w-28 text-center bg-[#BFE0FA]/70 border-l border-[#9EB9DA]">
                            Nilai Rapor
                          </th>
                          <th className="px-3 py-3 w-36 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#BFD2EA]">
                        {filteredStudents.length === 0 ? (
                          <tr>
                            <td colSpan={12} className="px-4 py-8 text-center text-sm text-[#4F6A8C] bg-[#F2F6FC]">
                              Tidak ada siswa yang cocok dengan pencarian &ldquo;{studentQuery}&rdquo;.
                            </td>
                          </tr>
                        ) : null}
                        {filteredStudents.map((s, rowIdx) => {
                          const g = classGrades.get(s.id);
                          const finalScore = g ? computeFinalScore(g, w, scoreOptions) : null;
                          const status = getMasteryStatus(finalScore, kktp, isMerdeka);
                          const rowBg = rowIdx % 2 === 1 ? 'bg-[#E9F0FA]' : 'bg-[#F2F6FC]';
                          return (
                            <tr
                              key={s.id}
                              className={cn(
                                'group h-12 hover:bg-[#D8E6F7] focus-within:bg-[#D5E5FA]/80',
                                rowBg,
                              )}
                            >
                              <td
                                className={cn(
                                  'sticky left-0 z-10 px-3 py-2 border-r border-[#BFD2EA] group-hover:bg-[#D8E6F7] group-focus-within:bg-[#D5E5FA]',
                                  rowBg,
                                )}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="w-5 text-right text-[11px] font-mono tabular-nums text-[#4F6A8C] shrink-0">
                                    {rowIdx + 1}.
                                  </span>
                                  <div className="min-w-0">
                                    <p className="font-semibold text-[#0F2440] leading-tight truncate max-w-[190px]">{s.nama}</p>
                                    <p className="text-[11px] font-mono tabular-nums text-[#4F6A8C] leading-tight mt-0.5">
                                      {s.nis || s.nisn || '-'}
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
                              <td className="px-3 py-2 text-center font-mono tabular-nums text-[15px] font-bold text-[#0F2440] bg-[#D5E5FA]/65 border-l border-[#BFD2EA]">
                                {finalScore !== null ? String(Math.round(finalScore)) : '-'}
                              </td>
                              <td className="px-3 py-2 text-center">
                                <StatusBadge tone={statusTone(status)}>{status}</StatusBadge>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  );
                })()}
              </div>
            </Card>
          </div>
        )
      ) : null}

      {/* Tab 2: Expandable Card List Question Bank */}
      {tab === 'soal' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="inline-flex items-center gap-1 rounded-lg border border-[#BFD2EA]/80 bg-[#D3E1F4]/80 p-1">
              {['Semua', 'Ulangan Harian', 'STS/PTS', 'SAS/PAS'].map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setExamFilter(kind)}
                  className={cn(
                    'rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors',
                    examFilter === kind
                      ? 'bg-[#1D4ED8] text-[#F0F6FF] shadow-xs border border-[#1E40AF]'
                      : 'text-[#334E6F] hover:text-[#0F2440] hover:bg-[#EBF2FB] border border-transparent',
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
              <StatusBadge tone={totalQuestionScore === 100 ? 'emerald' : 'amber'}>
                Total Skor: {totalQuestionScore} poin {totalQuestionScore === 100 ? '(Pas 100)' : '(Konversi ke 100 saat nilai)'}
              </StatusBadge>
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
            <EmptyState
              icon={<FileSpreadsheet className="h-5 w-5" />}
              title="Bank soal masih kosong"
              description="Buat butir soal beserta kisi-kisi dan kunci jawaban, lalu ekspor ke Word (.docx) untuk dicetak."
              actionLabel="Tambah Soal"
              onAction={() => setQDrawer(true)}
            />
          ) : (
            <div className="space-y-3">
              {classQuestions.map((q, idx) => {
                const obj = classObjectives.find((o) => o.id === q.objectiveId);
                const expanded = Boolean(expandedQIds[q.id]);
                const shortType = q.type === 'Pilihan Ganda' ? 'PG' : q.type === 'Isian Singkat' ? 'Isian' : 'Esai';
                return (
                  <Card key={q.id} className="overflow-hidden">
                    <div
                      onClick={() => toggleExpandQ(q.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') toggleExpandQ(q.id);
                      }}
                      className="flex items-start justify-between gap-4 px-5 py-4 hover:bg-[#DCE7F5] cursor-pointer"
                    >
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-[#4F6A8C]">#{idx + 1}</span>
                          <StatusBadge tone="slate">{shortType}</StatusBadge>
                          <StatusBadge tone={difficultyTone(q.difficulty)}>{q.difficulty}</StatusBadge>
                          <StatusBadge tone="slate">
                            {q.examKind === 'STS/PTS'
                              ? labels.ujianTengah
                              : q.examKind === 'SAS/PAS'
                                ? labels.ujianAkhir
                                : labels.ulanganHarian}
                          </StatusBadge>
                          {obj ? <StatusBadge tone="emerald">{obj.kode}</StatusBadge> : null}
                          <span className="text-[11px] font-mono text-[#4F6A8C]">{q.skor} poin</span>
                        </div>
                        <p className="text-sm font-medium text-[#0F2440] leading-relaxed line-clamp-2">
                          {q.pertanyaan}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0 pt-0.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPendingDeleteQ(q);
                          }}
                          aria-label="Hapus soal"
                          className="rounded-md p-1.5 text-[#647E9E] hover:bg-[#FADAD8] hover:text-[#8B1E1E]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                        <ChevronDown
                          className={cn('h-4 w-4 text-[#647E9E] transition-transform', expanded && 'rotate-180')}
                        />
                      </div>
                    </div>

                    {expanded ? (
                      <div className="border-t border-[#BFD2EA]/80 bg-[#DCE7F5]/50 px-5 py-4 space-y-3 text-sm">
                        {q.indikatorKisi ? (
                          <p className="text-xs text-[#334E6F]">
                            <strong className="text-[#183153]">Indikator Kisi-Kisi:</strong> {q.indikatorKisi}
                          </p>
                        ) : null}
                        <p className="text-[#0F2440] leading-relaxed">{q.pertanyaan}</p>
                        {q.type === 'Pilihan Ganda' && q.opsi.length > 0 ? (
                          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-[#243D5C]">
                            {q.opsi.map((opt, oi) => (
                              <li key={oi} className="rounded-md border border-[#BFD2EA]/80 bg-[#F2F6FC] px-3 py-2">
                                <span className="font-mono font-semibold mr-1.5">{String.fromCharCode(65 + oi)}.</span>
                                {opt}
                              </li>
                            ))}
                          </ul>
                        ) : null}
                        <div className="flex items-center gap-2 pt-1">
                          <StatusBadge tone="emerald">Kunci Jawaban</StatusBadge>
                          <span className="text-xs font-medium text-[#1E40AF]">{q.kunciJawaban || '-'}</span>
                        </div>
                      </div>
                    ) : null}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* Tab 3: Deskripsi Rapor */}
      {tab === 'rapor' ? (
        students.length === 0 ? (
          <EmptyState
            icon={<FileSpreadsheet className="h-5 w-5" />}
            title="Belum ada siswa"
            description="Isi data siswa dan nilai terlebih dahulu untuk menyusun kalimat deskripsi e-Rapor."
          />
        ) : (
          <div className="space-y-3">
            {students.map((s) => {
              const g = classGrades.get(s.id);
              const finalScore = g ? computeFinalScore(g, w, scoreOptions) : null;
              const status = getMasteryStatus(finalScore, kktp, isMerdeka);
              const isBusy = busyStudentId === s.id;
              const charLen = (g?.deskripsiRapor || '').length;
              return (
                <Card key={s.id} className="p-5 space-y-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <p className="text-sm font-semibold text-[#0F2440]">{s.nama}</p>
                      <StatusBadge tone={statusTone(status)}>
                        {formatScoreDisplay(finalScore, kktp, db.settings.scaleMode, isMerdeka)} · {status}
                      </StatusBadge>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="ai" disabled={isBusy} onClick={() => generateReportForStudent(s.id, s.nama)}>
                        {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                        {db.settings.ai.apiKey.trim() ? 'Generate AI' : 'Susun Otomatis'}
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={!g?.deskripsiRapor}
                        onClick={() => g?.deskripsiRapor && copyText(g.deskripsiRapor)}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Salin
                      </Button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Textarea
                      rows={2}
                      value={g?.deskripsiRapor || ''}
                      onChange={(e) => saveDescription(s.id, e.target.value)}
                      placeholder="Deskripsi berbasis capaian TP tanpa angka nilai (maks. 300 karakter untuk e-Rapor)."
                    />
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#4F6A8C]">
                        Fokus pada kompetensi yang dikuasai &amp; perlu penguatan (tanpa angka skor mentah).
                      </span>
                      <span className={cn('font-mono tabular-nums', charLen > 300 ? 'text-[#8B1E1E] font-semibold' : 'text-[#4F6A8C]')}>
                        {charLen}/300
                      </span>
                    </div>
                  </div>
                </Card>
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
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#BFD2EA]">
            <p className="text-xs text-[#334E6F]">
              Periksa dan edit bila perlu sebelum menyimpan ke buku nilai siswa.
            </p>
            <button
              type="button"
              className="text-xs font-semibold text-[#1D4ED8] hover:underline"
              onClick={() => {
                const allSelected = batchAiItems.every((i) => i.selected);
                setBatchAiItems((prev) => prev.map((i) => ({ ...i, selected: !allSelected })));
              }}
            >
              {batchAiItems.every((i) => i.selected) ? 'Lepas Semua' : 'Pilih Semua'}
            </button>
          </div>
          {batchAiItems.map((item, idx) => (
            <Card key={item.studentId} className="p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={item.selected}
                    onChange={(e) =>
                      setBatchAiItems((prev) =>
                        prev.map((row, rIdx) => (rIdx === idx ? { ...row, selected: e.target.checked } : row)),
                      )
                    }
                    className="h-4 w-4 rounded accent-[#1D4ED8]"
                  />
                  <span className="text-sm font-semibold text-[#0F2440]">{item.nama}</span>
                </label>
                <span
                  className={cn(
                    'text-[11px] font-mono tabular-nums',
                    item.deskripsi.length > 300 ? 'text-[#8B1E1E] font-semibold' : 'text-[#4F6A8C]',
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
            </Card>
          ))}
        </div>
      </Drawer>
    </div>
  );
};
