import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Box,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  GraduationCap,
  ListChecks,
  Loader2,
  Percent,
  Printer,
  Sparkles,
  Star,
  Target,
  TrendingUp,
  Trophy,
  Users,
} from 'lucide-react';
import {
  AppDatabase,
  ClassRoom,
  NavRoute,
  RemedialRecord,
  ToastMessage,
} from '../types/app';
import {
  GeneratedClassAnalysis,
  GeneratedRemedialPlan,
  generateClassAnalysisAI,
  generateRemedialPlanAI,
} from '../services/aiService';
import { buildLockedWeeksMap } from '../hooks/useTeachingMaterialsData';
import {
  BundleSelection,
  PrintOptions,
  exportAttendanceAndJournalPdf,
  exportAttendanceAndJournalXlsx,
  exportBlankFormsPdf,
  exportGradesPdf,
  exportGradesXlsx,
  exportLessonPlanDocx,
  exportLessonPlanPdf,
  exportMasteryAnalysisPdf,
  exportMasteryAnalysisXlsx,
  exportObjectivesDocx,
  exportObjectivesPdf,
  exportProtaPromesXlsx,
  exportQuestionsDocx,
  exportQuestionsPdf,
  exportSchedulePdf,
  exportScheduleXlsx,
  exportSupervisionBundlePdf,
  exportSupervisionBundleXlsx,
} from '../services/exportService';
import {
  computeFinalScore,
  formatTanggalID,
  getMasteryStatus,
  getParallelObjectivesForClass,
  getPredicateIntervalLabel,
  getSemesterMonths,
  getShortMonthLabel,
  getTodayISO,
  getWeeksCountForMonth,
  uid,
} from '../utils/grades';
import {
  Button,
  Card,
  Drawer,
  EmptyState,
  Field,
  Input,
  SegmentedTabs,
  Select,
  StatusBadge,
  cn,
} from '../components/ui/primitives';

interface ReportsViewProps {
  db: AppDatabase;
  onUpdate?: (updater: (prev: AppDatabase) => AppDatabase) => void;
  onNavigate: (route: NavRoute, options?: { tab?: string; classId?: string }) => void;
  notify: (title: string, tone?: ToastMessage['tone']) => void;
}

type ReportsSubTab = 'dokumen' | 'analisis' | 'bundel';

type PreviewDocKey =
  | 'jadwal'
  | 'prota_promes'
  | 'modul_ajar'
  | 'presensi_jurnal'
  | 'leger_nilai'
  | 'bank_soal'
  | 'blanko_absensi'
  | 'blanko_nilai';

const FULL_MONTH_NAMES = [
  '',
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function getMonthFromISO(dateStr: string): number {
  const m = Number(dateStr.split('-')[1]);
  return Number.isFinite(m) ? m : 0;
}

export const ReportsView: React.FC<ReportsViewProps> = ({ db, onUpdate, onNavigate, notify }) => {
  const { settings } = db;
  const isMerdeka = settings.curriculumPreset === 'merdeka' || settings.curriculumPreset === 'kemenag';

  const [activeTab, setActiveTab] = useState<ReportsSubTab>('dokumen');
  const [selectedClassId, setSelectedClassId] = useState<string>('all');
  const [semester, setSemester] = useState<'Ganjil' | 'Genap'>(settings.profile.semester);
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [selectedPlanId, setSelectedPlanId] = useState<string>(db.lessonPlans[0]?.id || '');

  // Print layout options
  const [paperSize, setPaperSize] = useState<'A4' | 'F4'>('A4');
  const [includeKop, setIncludeKop] = useState(true);
  const [includeSignature, setIncludeSignature] = useState(true);
  const [printDate, setPrintDate] = useState<string>(getTodayISO());

  // Preview Drawer state
  const [previewKey, setPreviewKey] = useState<PreviewDocKey | null>(null);

  // AI Class Analysis & Remedial Plan state
  const [analysisAiBusy, setAnalysisAiBusy] = useState(false);
  const [analysisAi, setAnalysisAi] = useState<GeneratedClassAnalysis | null>(null);
  const [remedialAiTarget, setRemedialAiTarget] = useState<{
    studentId: string;
    studentName: string;
    classId: string;
    initialScore: number | null;
    tpLemah: string[];
  } | null>(null);
  const [remedialAiBusy, setRemedialAiBusy] = useState(false);
  const [remedialAiPlan, setRemedialAiPlan] = useState<GeneratedRemedialPlan | null>(null);

  // Supervision Bundle checkboxes
  const [bundleSel, setBundleSel] = useState<BundleSelection>({
    jadwal: true,
    protaPromes: true,
    presensiJurnal: true,
    nilaiRapor: true,
    analisis: true,
    soal: true,
  });

  const semesterMonths = useMemo(() => getSemesterMonths(semester), [semester]);

  const printOpts: PrintOptions = useMemo(
    () => ({ paperSize, includeKop, includeSignature, printDate }),
    [paperSize, includeKop, includeSignature, printDate],
  );

  const selectedClass = useMemo(
    () => (selectedClassId === 'all' ? undefined : db.classes.find((c) => c.id === selectedClassId)),
    [db.classes, selectedClassId],
  );

  const classScopeIds = useMemo(
    () => new Set((selectedClass ? [selectedClass] : db.classes).map((c) => c.id)),
    [db.classes, selectedClass],
  );

  const classMap = useMemo(() => new Map(db.classes.map((c) => [c.id, c])), [db.classes]);

  // Fallback ClassRoom wrapper when "Semua Kelas" is selected for exporters requiring a ClassRoom object
  const targetClassForExport: ClassRoom | undefined = useMemo(() => {
    if (selectedClass) return selectedClass;
    if (db.classes.length === 0) return undefined;
    const uniqueMapels = Array.from(new Set(db.classes.map((c) => c.mapel))).join(', ');
    return {
      id: 'all',
      nama: 'Semua Kelas',
      tingkat: 'Semua Tingkat',
      mapel: uniqueMapels || 'Semua Mata Pelajaran',
      jpPerMinggu: Math.round(db.classes.reduce((acc, c) => acc + c.jpPerMinggu, 0) / db.classes.length) || 4,
      kktpOverride: null,
      ruang: '-',
      createdAt: '',
    };
  }, [db.classes, selectedClass]);

  // Filtered datasets
  const scopedStudents = useMemo(
    () =>
      db.students
        .filter((s) => classScopeIds.has(s.classId))
        .sort((a, b) => a.nama.localeCompare(b.nama)),
    [db.students, classScopeIds],
  );

  const scopedObjectives = useMemo(
    () =>
      db.objectives
        .filter((o) => classScopeIds.has(o.classId))
        .sort((a, b) => (a.orderIndex ?? 999) - (b.orderIndex ?? 999)),
    [db.objectives, classScopeIds],
  );

  const scopedPlans = useMemo(
    () =>
      db.lessonPlans.filter((p) => {
        if (selectedClassId === 'all') return true;
        return p.classId === selectedClassId || p.classIds?.includes(selectedClassId);
      }),
    [db.lessonPlans, selectedClassId],
  );

  const activePlan = useMemo(
    () => scopedPlans.find((p) => p.id === selectedPlanId) || scopedPlans[0],
    [scopedPlans, selectedPlanId],
  );

  const scopedAttendance = useMemo(
    () =>
      db.attendance.filter((a) => {
        if (!classScopeIds.has(a.classId)) return false;
        const m = getMonthFromISO(a.tanggal);
        if (selectedMonth !== 'all') return m === Number(selectedMonth);
        return semesterMonths.includes(m) || m === 0;
      }),
    [db.attendance, classScopeIds, selectedMonth, semesterMonths],
  );

  const scopedJournals = useMemo(
    () =>
      db.journals
        .filter((j) => {
          if (!classScopeIds.has(j.classId)) return false;
          const m = getMonthFromISO(j.tanggal);
          if (selectedMonth !== 'all') return m === Number(selectedMonth);
          return semesterMonths.includes(m) || m === 0;
        })
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
    [db.journals, classScopeIds, selectedMonth, semesterMonths],
  );

  const scopedQuestions = useMemo(
    () => db.questions.filter((q) => classScopeIds.has(q.classId)),
    [db.questions, classScopeIds],
  );

  const scopedGrades = useMemo(
    () =>
      db.grades.filter(
        (g) =>
          classScopeIds.has(g.classId) &&
          (g.semester || settings.profile.semester) === semester,
      ),
    [db.grades, classScopeIds, semester, settings.profile.semester],
  );

  const lockedGanjil = useMemo(() => buildLockedWeeksMap(db.calendar, 'Ganjil'), [db.calendar]);
  const lockedGenap = useMemo(() => buildLockedWeeksMap(db.calendar, 'Genap'), [db.calendar]);

  const effectiveWeeksSem = useMemo(() => {
    const locked = semester === 'Ganjil' ? lockedGanjil : lockedGenap;
    const academicYear = settings.profile.tahunAjaran;
    let count = 0;
    semesterMonths.forEach((m) => {
      const wc = getWeeksCountForMonth(m, academicYear);
      for (let w = 1; w <= wc; w++) {
        if (!locked.has(`${m}-M${w}`)) count += 1;
      }
    });
    return count;
  }, [semester, semesterMonths, lockedGanjil, lockedGenap, settings.profile.tahunAjaran]);

  const effectiveYearJP = useMemo(() => {
    const academicYear = settings.profile.tahunAjaran;
    const countWeeks = (sem: 'Ganjil' | 'Genap') => {
      const locked = sem === 'Ganjil' ? lockedGanjil : lockedGenap;
      let weeks = 0;
      getSemesterMonths(sem).forEach((m) => {
        const wc = getWeeksCountForMonth(m, academicYear);
        for (let w = 1; w <= wc; w++) {
          if (!locked.has(`${m}-M${w}`)) weeks += 1;
        }
      });
      return weeks;
    };
    const jp = selectedClass?.jpPerMinggu || db.classes[0]?.jpPerMinggu || 4;
    return (countWeeks('Ganjil') + countWeeks('Genap')) * jp;
  }, [db.classes, lockedGanjil, lockedGenap, selectedClass, settings.profile.tahunAjaran]);

  const upsertRemedialRecord = (
    studentId: string,
    classId: string,
    nilaiSebelum: number | null,
    patch: Partial<Pick<RemedialRecord, 'status' | 'nilaiSesudah' | 'catatan'>>,
  ) => {
    if (!onUpdate) return;
    onUpdate((prev) => {
      const list = prev.remedialRecords || [];
      const existing = list.find(
        (r) => r.studentId === studentId && r.classId === classId && r.semester === semester,
      );
      if (existing) {
        return {
          ...prev,
          remedialRecords: list.map((r) => (r.id === existing.id ? { ...r, ...patch } : r)),
        };
      }
      const created: RemedialRecord = {
        id: uid('rem'),
        studentId,
        classId,
        semester,
        tanggal: getTodayISO(),
        catatan: patch.catatan ?? '',
        nilaiSebelum,
        nilaiSesudah: patch.nilaiSesudah ?? null,
        status: patch.status ?? 'Belum',
      };
      return {
        ...prev,
        remedialRecords: [...list, created],
      };
    });
  };

  // Analysis computations
  const analysisRows = useMemo(() => {
    const gMap = new Map(scopedGrades.map((g) => [`${g.classId}-${g.studentId}`, g]));
    return scopedStudents.map((student) => {
      const cls = classMap.get(student.classId);
      const kktp = cls?.kktpOverride ?? settings.kktp;
      const grade = gMap.get(`${student.classId}-${student.id}`);
      const tpIds = getParallelObjectivesForClass(db.objectives, db.classes, cls, semester).map((o) => o.id);
      const finalScore = grade
        ? computeFinalScore(grade, settings.weights, { mode: isMerdeka ? 'merdeka' : 'legacy', tpIds })
        : null;
      const status = getMasteryStatus(finalScore, kktp, isMerdeka);
      const predicate = getPredicateIntervalLabel(finalScore, kktp, !isMerdeka);

      const attCounts = { H: 0, S: 0, I: 0, A: 0 };
      scopedAttendance.forEach((rec) => {
        if (rec.classId !== student.classId) return;
        const st = rec.entries[student.id];
        if (st) attCounts[st] += 1;
      });
      const totalAtt = attCounts.H + attCounts.S + attCounts.I + attCounts.A;
      const attPct = totalAtt > 0 ? Math.round((attCounts.H / totalAtt) * 100) : null;

      return {
        student,
        cls,
        kktp,
        grade,
        finalScore,
        status,
        predicate,
        attCounts,
        totalAtt,
        attPct,
      };
    });
  }, [scopedStudents, scopedGrades, scopedAttendance, classMap, db.objectives, db.classes, semester, settings.kktp, settings.weights, isMerdeka]);

  const summary = useMemo(() => {
    const scored = analysisRows.filter((r) => r.finalScore !== null);
    const scores = scored.map((r) => r.finalScore as number);
    const avg = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
    const high = scores.length > 0 ? Math.max(...scores) : null;
    const low = scores.length > 0 ? Math.min(...scores) : null;
    const pengayaan = scored.filter((r) => r.status === 'Pengayaan').length;
    const tuntasOnly = scored.filter((r) => r.status === 'Tuntas').length;
    const tuntasTotal = pengayaan + tuntasOnly;
    const remedial = scored.filter((r) => r.status === 'Remedial' || r.status === 'Perlu Bimbingan').length;
    const belumDinilai = analysisRows.length - scored.length;
    const tuntasPct = scored.length > 0 ? Math.round((tuntasTotal / scored.length) * 100) : 0;

    return {
      totalSiswa: analysisRows.length,
      dinilai: scored.length,
      avg,
      high,
      low,
      pengayaan,
      tuntasOnly,
      tuntasTotal,
      remedial,
      belumDinilai,
      tuntasPct,
    };
  }, [analysisRows]);

  const remedialRows = useMemo(
    () =>
      analysisRows
        .filter((r) => r.status === 'Remedial' || r.status === 'Perlu Bimbingan')
        .sort((a, b) => (a.finalScore ?? 0) - (b.finalScore ?? 0)),
    [analysisRows],
  );

  const attendanceAlertRows = useMemo(
    () =>
      analysisRows
        .filter((r) => r.attPct !== null && (r.attPct < 85 || r.attCounts.A >= 3))
        .sort((a, b) => (a.attPct ?? 100) - (b.attPct ?? 100)),
    [analysisRows],
  );

  // Aggregate TP mastery summary (tanpa nama siswa — aman untuk privasi AI)
  const tpMasteryStats = useMemo(() => {
    const scoreMap = new Map<string, { label: string; sum: number; count: number }>();
    const targetObjs = db.objectives.filter(
      (o) => classScopeIds.has(o.classId) && o.semester === semester,
    );
    const objById = new Map(targetObjs.map((o) => [o.id, o]));
    scopedGrades.forEach((g) => {
      if (!g.tpScores) return;
      Object.entries(g.tpScores).forEach(([tpId, val]) => {
        if (typeof val !== 'number') return;
        const obj = objById.get(tpId);
        if (!obj) return;
        const cur = scoreMap.get(tpId) || {
          label: `${obj.kode || settings.labels.tujuan}: ${obj.tujuanText.slice(0, 65)}`,
          sum: 0,
          count: 0,
        };
        cur.sum += val;
        cur.count += 1;
        scoreMap.set(tpId, cur);
      });
    });
    const list = Array.from(scoreMap.values())
      .map((item) => ({ label: item.label, avg: Math.round(item.sum / item.count) }))
      .sort((a, b) => b.avg - a.avg);
    return {
      strongest: list[0] ? `${list[0].label} (rata-rata ${list[0].avg})` : undefined,
      weakest: list.length > 1 ? `${list[list.length - 1].label} (rata-rata ${list[list.length - 1].avg})` : undefined,
    };
  }, [db.objectives, scopedGrades, classScopeIds, semester, settings.labels.tujuan]);

  const handleGenerateClassAnalysisAI = async () => {
    if (!settings.ai.apiKey.trim()) {
      notify('Atur API key AI terlebih dahulu di Pengaturan → AI (BYOK).', 'info');
      return;
    }
    setAnalysisAiBusy(true);
    try {
      const result = await generateClassAnalysisAI(settings.ai, {
        jenjang: settings.jenjang,
        labelKelas: selectedClass ? selectedClass.nama : `Gabungan ${db.classes.length} kelas`,
        mapel: selectedClass ? selectedClass.mapel : 'Semua mata pelajaran',
        semester,
        kktp: selectedClass ? (selectedClass.kktpOverride ?? settings.kktp) : settings.kktp,
        totalSiswa: summary.totalSiswa,
        dinilai: summary.dinilai,
        rataRata: summary.avg,
        persenTuntas: summary.tuntasPct,
        jumlahPengayaan: summary.pengayaan,
        jumlahRemedial: summary.remedial,
        jumlahPerhatianHadir: attendanceAlertRows.length,
        tpTerkuat: tpMasteryStats.strongest,
        tpTerlemah: tpMasteryStats.weakest,
      });
      setAnalysisAi(result);
      notify('Narasi analisis ketuntasan kelas berhasil dibuat.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal membuat analisis kelas AI.', 'error');
    } finally {
      setAnalysisAiBusy(false);
    }
  };

  const handleOpenRemedialAI = async (row: (typeof remedialRows)[number]) => {
    const grade = scopedGrades.find((g) => g.studentId === row.student.id && g.classId === row.student.classId);
    const classObjs = db.objectives.filter((o) => o.classId === row.student.classId && o.semester === semester);
    const weakTps = classObjs
      .filter((o) => {
        const s = grade?.tpScores?.[o.id];
        return typeof s === 'number' && s < row.kktp;
      })
      .map((o) => `${o.kode}: ${o.tujuanText}`);
    const fallbackTps = weakTps.length > 0 ? weakTps : classObjs.slice(0, 2).map((o) => `${o.kode}: ${o.tujuanText}`);

    setRemedialAiTarget({
      studentId: row.student.id,
      studentName: row.student.nama,
      classId: row.student.classId,
      initialScore: row.finalScore,
      tpLemah: fallbackTps,
    });
    setRemedialAiPlan(null);

    if (!settings.ai.apiKey.trim()) {
      notify('Atur API key AI di Pengaturan → AI (BYOK) untuk saran remedial otomatis.', 'info');
      return;
    }

    setRemedialAiBusy(true);
    try {
      const plan = await generateRemedialPlanAI(settings.ai, {
        jenjang: settings.jenjang,
        tingkat: row.cls?.tingkat || settings.jenjang,
        mapel: row.cls?.mapel || 'Mata Pelajaran',
        labelTP: settings.labels.tujuan,
        tpLemah: fallbackTps,
        isMerdeka,
      });
      setRemedialAiPlan(plan);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyusun saran remedial AI.', 'error');
    } finally {
      setRemedialAiBusy(false);
    }
  };

  // Pre-print readiness checks (non-blocking)
  const readinessIssues = useMemo(() => {
    const items: Array<{ label: string; route: NavRoute; tab?: string; actionLabel: string }> = [];
    const p = settings.profile;
    if (!p.namaKepalaSekolah?.trim() || !p.nipKepalaSekolah?.trim()) {
      items.push({
        label: 'Nama atau NIP Kepala Sekolah belum lengkap untuk blok tanda tangan.',
        route: 'pengaturan',
        tab: 'profil',
        actionLabel: 'Lengkapi Profil',
      });
    }
    if (!p.nipGuru?.trim()) {
      items.push({
        label: 'NIP/NUPTK Guru belum diisi pada profil sekolah.',
        route: 'pengaturan',
        tab: 'profil',
        actionLabel: 'Isi NIP Guru',
      });
    }
    if (!p.logoDataUrl) {
      items.push({
        label: 'Logo sekolah belum diunggah untuk tampilan Kop Surat resmi.',
        route: 'pengaturan',
        tab: 'profil',
        actionLabel: 'Unggah Logo',
      });
    }
    if (summary.belumDinilai > 0) {
      items.push({
        label: `${summary.belumDinilai} siswa belum memiliki nilai rapor lengkap.`,
        route: 'asesmen',
        actionLabel: 'Isi Nilai',
      });
    }
    if (scopedJournals.length === 0) {
      items.push({
        label: `Belum ada catatan jurnal mengajar pada filter ${semester}${selectedMonth !== 'all' ? ` (${FULL_MONTH_NAMES[Number(selectedMonth)]})` : ''}.`,
        route: 'kbm',
        actionLabel: 'Isi Jurnal',
      });
    }
    return items;
  }, [settings.profile, summary.belumDinilai, scopedJournals.length, semester, selectedMonth]);

  // Bundle item metadata
  const bundleItems: Array<{
    key: keyof BundleSelection;
    label: string;
    description: string;
    count: number;
    unit: string;
  }> = useMemo(
    () => [
      {
        key: 'jadwal',
        label: 'Jadwal Mengajar & Kalender Akademik',
        description: 'Daftar slot mengajar mingguan dan agenda kalender efektif/libur.',
        count: db.schedules.length,
        unit: 'slot',
      },
      {
        key: 'protaPromes',
        label: `${settings.labels.prota} & ${settings.labels.promes}`,
        description: `Alur ${settings.labels.tujuan}, alokasi JP, dan rangkuman tahunan.`,
        count: scopedObjectives.length,
        unit: settings.labels.tujuan,
      },
      {
        key: 'presensiJurnal',
        label: 'Rekap Presensi & Jurnal KBM',
        description: 'Rekap kehadiran siswa (H/S/I/A) dan catatan pelaksanaan mengajar.',
        count: scopedJournals.length + scopedAttendance.length,
        unit: 'catatan',
      },
      {
        key: 'nilaiRapor',
        label: 'Leger Nilai & Deskripsi Rapor',
        description: `Nilai komponen, nilai rapor bulat, ${isMerdeka ? 'kategori capaian' : 'predikat'}, dan deskripsi.`,
        count: summary.dinilai,
        unit: 'siswa',
      },
      {
        key: 'analisis',
        label: 'Analisis Ketuntasan Belajar',
        description: 'Ringkasan rata-rata, persentase tuntas, dan daftar tindak lanjut.',
        count: summary.totalSiswa,
        unit: 'siswa',
      },
      {
        key: 'soal',
        label: 'Kisi-Kisi & Bank Soal',
        description: 'Daftar indikator kisi-kisi, bentuk soal, tingkat kesulitan, dan skor.',
        count: scopedQuestions.length,
        unit: 'butir',
      },
    ],
    [
      db.schedules.length,
      settings.labels.prota,
      settings.labels.promes,
      settings.labels.tujuan,
      scopedObjectives.length,
      scopedJournals.length,
      scopedAttendance.length,
      summary.dinilai,
      summary.totalSiswa,
      isMerdeka,
      scopedQuestions.length,
    ],
  );

  const selectedBundleCount = Object.values(bundleSel).filter(Boolean).length;

  const handleSemesterChange = (nextSem: 'Ganjil' | 'Genap') => {
    setSemester(nextSem);
    setSelectedMonth('all');
  };

  // Document action helpers
  const requireClassOrNotify = (): ClassRoom | null => {
    if (!targetClassForExport) {
      notify('Tambahkan kelas terlebih dahulu sebelum mengekspor dokumen.', 'error');
      return null;
    }
    return targetClassForExport;
  };

  const handlePrintFromPreview = () => {
    if (!previewKey) return;
    if (previewKey === 'jadwal') {
      exportSchedulePdf(db.schedules, db.classes, db.calendar, settings, printOpts);
    } else if (previewKey === 'prota_promes') {
      const cls = requireClassOrNotify();
      if (!cls) return;
      exportObjectivesPdf(scopedObjectives, cls, settings, {
        promesMappings: db.promesMappings,
        promesSemester: semester,
        lockedMap: semester === 'Ganjil' ? lockedGanjil : lockedGenap,
        effectiveYearJP,
        printOpts,
      });
    } else if (previewKey === 'modul_ajar') {
      if (!activePlan) {
        notify(`Belum ada ${settings.labels.modulAjar} untuk dicetak.`, 'error');
        return;
      }
      const cls = classMap.get(activePlan.classId);
      const obj = db.objectives.find((o) => o.id === activePlan.objectiveId);
      exportLessonPlanPdf(activePlan, cls, obj, settings, true, printOpts);
    } else if (previewKey === 'presensi_jurnal') {
      const cls = requireClassOrNotify();
      if (!cls) return;
      exportAttendanceAndJournalPdf(cls, scopedStudents, scopedAttendance, scopedJournals, settings, printOpts);
    } else if (previewKey === 'leger_nilai') {
      const cls = requireClassOrNotify();
      if (!cls) return;
      const semObjs = getParallelObjectivesForClass(db.objectives, db.classes, cls, semester);
      exportGradesPdf(cls, scopedStudents, scopedGrades, settings, printOpts, semObjs);
    } else if (previewKey === 'bank_soal') {
      const cls = requireClassOrNotify();
      if (!cls) return;
      exportQuestionsPdf(scopedQuestions, cls, db.objectives, settings, true, printOpts);
      notify('Dialog cetak PDF kisi-kisi & bank soal dibuka.', 'info');
      return;
    } else if (previewKey === 'blanko_absensi') {
      const cls = requireClassOrNotify();
      if (!cls) return;
      exportBlankFormsPdf('absensi', cls, scopedStudents, settings, printOpts);
    } else if (previewKey === 'blanko_nilai') {
      const cls = requireClassOrNotify();
      if (!cls) return;
      exportBlankFormsPdf('nilai', cls, scopedStudents, settings, printOpts);
    }
    notify('Dialog cetak PDF dibuka.', 'info');
  };

  const renderPreviewContent = (key: PreviewDocKey) => {
    const p = settings.profile;
    const kop = includeKop ? (
      <div className="flex items-center gap-4 border-b-2 border-[#0F2440] pb-3 mb-5">
        {p.logoDataUrl ? (
          <img src={p.logoDataUrl} alt="Logo sekolah" className="h-14 w-14 object-contain shrink-0" />
        ) : (
          <div className="h-14 w-14 border border-[#94B2D8] flex items-center justify-center text-[10px] text-[#4F6A8C] shrink-0">
            LOGO
          </div>
        )}
        <div className="flex-1 text-center">
          <p className="text-[15px] font-bold uppercase tracking-wide text-[#0F2440]">
            {p.namaSekolah || 'NAMA SATUAN PENDIDIKAN'}
          </p>
          <p className="text-[11px] text-[#243D5C] mt-0.5">
            {p.alamatSekolah || 'Alamat sekolah belum dilengkapi'}
            {p.kota ? `, ${p.kota}` : ''}
            {p.npsn ? ` · NPSN ${p.npsn}` : ''}
          </p>
          <p className="text-[11px] text-[#334E6F]">
            Tahun Ajaran {p.tahunAjaran} · Semester {semester}
          </p>
        </div>
        <div className="w-14 shrink-0" />
      </div>
    ) : null;

    const sig = includeSignature ? (
      <div className="grid grid-cols-2 gap-8 mt-8 pt-2 text-[11px] text-[#0F2440]">
        <div>
          <p>Mengetahui,</p>
          <p>Kepala Sekolah</p>
          <div className="h-14" />
          <p className="font-bold underline">{p.namaKepalaSekolah || '______________________'}</p>
          <p className="tabular-nums">NIP. {p.nipKepalaSekolah || '-'}</p>
        </div>
        <div>
          <p>
            {p.kota || '…………'}, {formatTanggalID(printDate)}
          </p>
          <p>Guru Mata Pelajaran</p>
          <div className="h-14" />
          <p className="font-bold underline">{p.namaGuru || '______________________'}</p>
          <p className="tabular-nums">NIP/NUPTK. {p.nipGuru || '-'}</p>
        </div>
      </div>
    ) : null;

    let title = '';
    let subtitle = `${selectedClass ? `Kelas ${selectedClass.nama} · ${selectedClass.mapel}` : 'Seluruh Kelas Diampu'} · TA ${p.tahunAjaran} · Semester ${semester}`;
    let body: React.ReactNode = null;

    if (key === 'jadwal') {
      title = 'JADWAL MENGAJAR & KALENDER AKADEMIK';
      subtitle = `Tahun Ajaran ${p.tahunAjaran} · Semester ${semester}`;
      body = (
        <div className="space-y-4">
          <p className="text-[12px] font-bold">I. Jadwal Mengajar Mingguan</p>
          <table className="w-full border-collapse text-[11px] tabular-nums">
            <thead>
              <tr className="bg-[#D3E1F4]">
                <th className="border border-[#647E9E] px-2 py-1 text-center">No</th>
                <th className="border border-[#647E9E] px-2 py-1 text-left">Hari</th>
                <th className="border border-[#647E9E] px-2 py-1 text-center">Jam</th>
                <th className="border border-[#647E9E] px-2 py-1 text-center">Waktu</th>
                <th className="border border-[#647E9E] px-2 py-1 text-left">Kelas</th>
                <th className="border border-[#647E9E] px-2 py-1 text-left">Mapel</th>
              </tr>
            </thead>
            <tbody>
              {db.schedules.length === 0 ? (
                <tr>
                  <td colSpan={6} className="border border-[#647E9E] px-2 py-3 text-center text-[#4F6A8C]">
                    Belum ada jadwal mengajar.
                  </td>
                </tr>
              ) : (
                db.schedules.map((sch, idx) => {
                  const cls = classMap.get(sch.classId);
                  return (
                    <tr key={sch.id}>
                      <td className="border border-[#647E9E] px-2 py-1 text-center">{idx + 1}</td>
                      <td className="border border-[#647E9E] px-2 py-1">{sch.day}</td>
                      <td className="border border-[#647E9E] px-2 py-1 text-center">{sch.jamKe}</td>
                      <td className="border border-[#647E9E] px-2 py-1 text-center">
                        {sch.mulai}–{sch.selesai}
                      </td>
                      <td className="border border-[#647E9E] px-2 py-1">{cls?.nama || '-'}</td>
                      <td className="border border-[#647E9E] px-2 py-1">{cls?.mapel || '-'}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          <p className="text-[12px] font-bold">II. Ringkasan Kalender Akademik ({db.calendar.length} agenda)</p>
          <table className="w-full border-collapse text-[11px] tabular-nums">
            <thead>
              <tr className="bg-[#D3E1F4]">
                <th className="border border-[#647E9E] px-2 py-1 text-left">Tanggal</th>
                <th className="border border-[#647E9E] px-2 py-1 text-left">Agenda</th>
                <th className="border border-[#647E9E] px-2 py-1 text-center">Jenis</th>
              </tr>
            </thead>
            <tbody>
              {db.calendar.slice(0, 10).map((ev) => (
                <tr key={ev.id}>
                  <td className="border border-[#647E9E] px-2 py-1">{formatTanggalID(ev.tanggalMulai)}</td>
                  <td className="border border-[#647E9E] px-2 py-1">{ev.judul}</td>
                  <td className="border border-[#647E9E] px-2 py-1 text-center">{ev.jenis}</td>
                </tr>
              ))}
              {db.calendar.length === 0 ? (
                <tr>
                  <td colSpan={3} className="border border-[#647E9E] px-2 py-3 text-center text-[#4F6A8C]">
                    Belum ada agenda kalender.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      );
    } else if (key === 'prota_promes') {
      title = `${settings.labels.prota.toUpperCase()} & ${settings.labels.promes.toUpperCase()}`;
      const totalJp = scopedObjectives.reduce((acc, o) => acc + o.alokasiJP, 0);
      body = (
        <div className="space-y-3">
          <p className="text-[11px] text-[#243D5C] tabular-nums">
            Total alokasi: <strong>{totalJp} JP</strong> · Estimasi JP Efektif Setahun: <strong>{effectiveYearJP} JP</strong>
          </p>
          <table className="w-full border-collapse text-[11px] tabular-nums">
            <thead>
              <tr className="bg-[#D3E1F4]">
                <th className="border border-[#647E9E] px-2 py-1 text-center">Sem.</th>
                <th className="border border-[#647E9E] px-2 py-1 text-left">Kode</th>
                <th className="border border-[#647E9E] px-2 py-1 text-left">{settings.labels.tujuan}</th>
                <th className="border border-[#647E9E] px-2 py-1 text-right">JP</th>
              </tr>
            </thead>
            <tbody>
              {scopedObjectives.length === 0 ? (
                <tr>
                  <td colSpan={4} className="border border-[#647E9E] px-2 py-3 text-center text-[#4F6A8C]">
                    Belum ada data {settings.labels.tujuan}.
                  </td>
                </tr>
              ) : (
                scopedObjectives.map((o) => (
                  <tr key={o.id}>
                    <td className="border border-[#647E9E] px-2 py-1 text-center">{o.semester}</td>
                    <td className="border border-[#647E9E] px-2 py-1 whitespace-nowrap font-semibold">{o.kode}</td>
                    <td className="border border-[#647E9E] px-2 py-1">{o.tujuanText}</td>
                    <td className="border border-[#647E9E] px-2 py-1 text-right">{o.alokasiJP}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      );
    } else if (key === 'modul_ajar') {
      title = activePlan ? `${settings.labels.modulAjar.toUpperCase()}: ${activePlan.judul}` : settings.labels.modulAjar.toUpperCase();
      body = activePlan ? (
        <div className="space-y-3 text-[11px]">
          <table className="w-full border-collapse">
            <tbody>
              <tr>
                <th className="w-1/3 border border-[#647E9E] bg-[#D3E1F4] px-2 py-1 text-left">Model Pembelajaran</th>
                <td className="border border-[#647E9E] px-2 py-1">{activePlan.learningModel || '-'}</td>
              </tr>
              <tr>
                <th className="border border-[#647E9E] bg-[#D3E1F4] px-2 py-1 text-left">Pertemuan / Alokasi</th>
                <td className="border border-[#647E9E] px-2 py-1 tabular-nums">
                  Pertemuan {activePlan.pertemuanKe} ({activePlan.durasiJP} JP)
                </td>
              </tr>
              <tr>
                <th className="border border-[#647E9E] bg-[#D3E1F4] px-2 py-1 text-left">Tujuan Pembelajaran</th>
                <td className="border border-[#647E9E] px-2 py-1">{activePlan.tujuan || '-'}</td>
              </tr>
              <tr>
                <th className="border border-[#647E9E] bg-[#D3E1F4] px-2 py-1 text-left">Pertanyaan Pemantik</th>
                <td className="border border-[#647E9E] px-2 py-1">{activePlan.pemantik || '-'}</td>
              </tr>
              <tr>
                <th className="border border-[#647E9E] bg-[#D3E1F4] px-2 py-1 text-left">Kegiatan Pendahuluan</th>
                <td className="border border-[#647E9E] px-2 py-1 whitespace-pre-line">{activePlan.pendahuluan || '-'}</td>
              </tr>
              <tr>
                <th className="border border-[#647E9E] bg-[#D3E1F4] px-2 py-1 text-left">Kegiatan Inti</th>
                <td className="border border-[#647E9E] px-2 py-1 whitespace-pre-line">{activePlan.kegiatanInti || '-'}</td>
              </tr>
              <tr>
                <th className="border border-[#647E9E] bg-[#D3E1F4] px-2 py-1 text-left">Kegiatan Penutup</th>
                <td className="border border-[#647E9E] px-2 py-1 whitespace-pre-line">{activePlan.penutup || '-'}</td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-center text-[11px] text-[#4F6A8C] py-6">
          Belum ada {settings.labels.modulAjar} untuk kelas yang dipilih.
        </p>
      );
    } else if (key === 'presensi_jurnal') {
      title = 'REKAP PRESENSI & JURNAL MENGAJAR';
      body = (
        <div className="space-y-4">
          <p className="text-[12px] font-bold">I. Rekap Kehadiran Siswa ({scopedAttendance.length} pertemuan)</p>
          <table className="w-full border-collapse text-[11px] tabular-nums">
            <thead>
              <tr className="bg-[#D3E1F4]">
                <th className="border border-[#647E9E] px-2 py-1 text-center">No</th>
                <th className="border border-[#647E9E] px-2 py-1 text-left">Nama Siswa</th>
                <th className="border border-[#647E9E] px-2 py-1 text-center">H</th>
                <th className="border border-[#647E9E] px-2 py-1 text-center">S</th>
                <th className="border border-[#647E9E] px-2 py-1 text-center">I</th>
                <th className="border border-[#647E9E] px-2 py-1 text-center">A</th>
                <th className="border border-[#647E9E] px-2 py-1 text-right">%</th>
              </tr>
            </thead>
            <tbody>
              {analysisRows.slice(0, 18).map((r, i) => (
                <tr key={r.student.id}>
                  <td className="border border-[#647E9E] px-2 py-1 text-center">{i + 1}</td>
                  <td className="border border-[#647E9E] px-2 py-1">{r.student.nama}</td>
                  <td className="border border-[#647E9E] px-2 py-1 text-center">{r.attCounts.H}</td>
                  <td className="border border-[#647E9E] px-2 py-1 text-center">{r.attCounts.S}</td>
                  <td className="border border-[#647E9E] px-2 py-1 text-center">{r.attCounts.I}</td>
                  <td className="border border-[#647E9E] px-2 py-1 text-center">{r.attCounts.A}</td>
                  <td className="border border-[#647E9E] px-2 py-1 text-right">{r.attPct !== null ? `${r.attPct}%` : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-[12px] font-bold">II. Jurnal Mengajar ({scopedJournals.length} entri)</p>
          <table className="w-full border-collapse text-[11px] tabular-nums">
            <thead>
              <tr className="bg-[#D3E1F4]">
                <th className="border border-[#647E9E] px-2 py-1 text-left">Tanggal</th>
                <th className="border border-[#647E9E] px-2 py-1 text-left">Materi</th>
                <th className="border border-[#647E9E] px-2 py-1 text-left">Refleksi</th>
              </tr>
            </thead>
            <tbody>
              {scopedJournals.slice(0, 8).map((j) => (
                <tr key={j.id}>
                  <td className="border border-[#647E9E] px-2 py-1 whitespace-nowrap">{formatTanggalID(j.tanggal)}</td>
                  <td className="border border-[#647E9E] px-2 py-1">{j.materiRingkas}</td>
                  <td className="border border-[#647E9E] px-2 py-1">{j.kendalaRefleksi || '-'}</td>
                </tr>
              ))}
              {scopedJournals.length === 0 ? (
                <tr>
                  <td colSpan={3} className="border border-[#647E9E] px-2 py-3 text-center text-[#4F6A8C]">
                    Belum ada catatan jurnal.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      );
    } else if (key === 'leger_nilai') {
      title = 'LEGER NILAI & DESKRIPSI CAPAIAN RAPOR';
      body = (
        <table className="w-full border-collapse text-[10.5px] tabular-nums">
          <thead>
            <tr className="bg-[#D3E1F4]">
              <th className="border border-[#647E9E] px-1.5 py-1 text-center">No</th>
              <th className="border border-[#647E9E] px-1.5 py-1 text-left">Nama</th>
              <th className="border border-[#647E9E] px-1.5 py-1 text-right">Rapor</th>
              <th className="border border-[#647E9E] px-1.5 py-1 text-center">{isMerdeka ? 'Capaian' : 'Pred.'}</th>
              <th className="border border-[#647E9E] px-1.5 py-1 text-left">Deskripsi Capaian</th>
            </tr>
          </thead>
          <tbody>
            {analysisRows.slice(0, 20).map((r, i) => (
              <tr key={r.student.id}>
                <td className="border border-[#647E9E] px-1.5 py-1 text-center">{i + 1}</td>
                <td className="border border-[#647E9E] px-1.5 py-1">{r.student.nama}</td>
                <td className="border border-[#647E9E] px-1.5 py-1 text-right font-semibold">{r.finalScore ?? '-'}</td>
                <td className="border border-[#647E9E] px-1.5 py-1 text-center">{r.predicate}</td>
                <td className="border border-[#647E9E] px-1.5 py-1">{r.grade?.deskripsiRapor || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    } else if (key === 'bank_soal') {
      title = 'KISI-KISI & BANK SOAL';
      const totalSkor = scopedQuestions.reduce((acc, q) => acc + (Number(q.skor) || 0), 0);
      body = (
        <div className="space-y-3">
          <p className="text-[11px] tabular-nums">
            Jumlah butir: <strong>{scopedQuestions.length}</strong> · Total Skor: <strong>{totalSkor}</strong>
          </p>
          <table className="w-full border-collapse text-[11px] tabular-nums">
            <thead>
              <tr className="bg-[#D3E1F4]">
                <th className="border border-[#647E9E] px-2 py-1 text-center">No</th>
                <th className="border border-[#647E9E] px-2 py-1 text-left">Jenis</th>
                <th className="border border-[#647E9E] px-2 py-1 text-left">Bentuk</th>
                <th className="border border-[#647E9E] px-2 py-1 text-left">Indikator / Ringkasan</th>
                <th className="border border-[#647E9E] px-2 py-1 text-right">Skor</th>
              </tr>
            </thead>
            <tbody>
              {scopedQuestions.slice(0, 15).map((q, i) => (
                <tr key={q.id}>
                  <td className="border border-[#647E9E] px-2 py-1 text-center">{i + 1}</td>
                  <td className="border border-[#647E9E] px-2 py-1">{q.examKind}</td>
                  <td className="border border-[#647E9E] px-2 py-1">{q.type}</td>
                  <td className="border border-[#647E9E] px-2 py-1">{q.indikatorKisi || q.pertanyaan.slice(0, 60)}</td>
                  <td className="border border-[#647E9E] px-2 py-1 text-right">{q.skor}</td>
                </tr>
              ))}
              {scopedQuestions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="border border-[#647E9E] px-2 py-3 text-center text-[#4F6A8C]">
                    Belum ada butir soal.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      );
    } else if (key === 'blanko_absensi') {
      title = 'BLANKO DAFTAR HADIR SISWA (12 PERTEMUAN)';
      body = (
        <table className="w-full border-collapse text-[10px] tabular-nums">
          <thead>
            <tr className="bg-[#D3E1F4]">
              <th className="border border-[#647E9E] px-1.5 py-1 text-center">No</th>
              <th className="border border-[#647E9E] px-1.5 py-1 text-left">Nama Siswa</th>
              {Array.from({ length: 12 }, (_, idx) => (
                <th key={idx} className="border border-[#647E9E] px-1 py-1 text-center w-6">
                  {idx + 1}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {scopedStudents.slice(0, 15).map((s, i) => (
              <tr key={s.id}>
                <td className="border border-[#647E9E] px-1.5 py-1.5 text-center">{i + 1}</td>
                <td className="border border-[#647E9E] px-1.5 py-1.5">{s.nama}</td>
                {Array.from({ length: 12 }, (_, idx) => (
                  <td key={idx} className="border border-[#647E9E] h-5" />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    } else if (key === 'blanko_nilai') {
      title = 'BLANKO DAFTAR NILAI MANUAL';
      body = (
        <table className="w-full border-collapse text-[10.5px] tabular-nums">
          <thead>
            <tr className="bg-[#D3E1F4]">
              <th className="border border-[#647E9E] px-2 py-1 text-center">No</th>
              <th className="border border-[#647E9E] px-2 py-1 text-left">Nama Siswa</th>
              <th className="border border-[#647E9E] px-2 py-1 text-center">Tugas</th>
              <th className="border border-[#647E9E] px-2 py-1 text-center">Praktik</th>
              <th className="border border-[#647E9E] px-2 py-1 text-center">{settings.labels.ulanganHarian}</th>
              <th className="border border-[#647E9E] px-2 py-1 text-center">Sumatif</th>
              <th className="border border-[#647E9E] px-2 py-1 text-center">Rapor</th>
            </tr>
          </thead>
          <tbody>
            {scopedStudents.slice(0, 16).map((s, i) => (
              <tr key={s.id}>
                <td className="border border-[#647E9E] px-2 py-1.5 text-center">{i + 1}</td>
                <td className="border border-[#647E9E] px-2 py-1.5">{s.nama}</td>
                <td className="border border-[#647E9E] h-5" />
                <td className="border border-[#647E9E] h-5" />
                <td className="border border-[#647E9E] h-5" />
                <td className="border border-[#647E9E] h-5" />
                <td className="border border-[#647E9E] h-5" />
              </tr>
            ))}
          </tbody>
        </table>
      );
    }

    return (
      <div className="rounded-xl bg-[#C5D6EB] p-4 sm:p-5 border border-[#94B2D8]">
        <div className="rounded-md border border-[#94B2D8] bg-[#FDFDFB] p-6 md:p-8 shadow-sm font-document text-[#0F2440]">
          {kop}
          <h3 className="text-center text-[14px] font-bold tracking-tight">{title}</h3>
          <p className="text-center text-[11px] text-[#334E6F] mb-4">{subtitle}</p>
          {body}
          {sig}
        </div>
      </div>
    );
  };

  if (db.classes.length === 0) {
    return (
      <EmptyState
        icon={<Printer className="h-5 w-5" />}
        title="Belum ada data kelas untuk dicetak"
        description="Buat kelas dan tambahkan siswa terlebih dahulu agar laporan, analisis ketuntasan, dan bundel supervisi dapat disusun otomatis."
        actionLabel="Buka Kelas & Jadwal"
        onAction={() => onNavigate('kelas')}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Tabs */}
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#2563EB] text-white shadow-[0_6px_16px_rgba(37,99,235,0.28)]">
            <Printer className="h-7 w-7" />
          </div>
          <div className="min-w-0">
            <h2 className="text-2xl font-bold tracking-tight text-[#0F2440]">
              Laporan &amp; Cetak
            </h2>
            <p className="text-sm text-[#4F6A8C] mt-0.5">
              Seluruh dokumen dicetak otomatis dari kelas, perangkat ajar, KBM, dan nilai Anda.
            </p>
          </div>
        </div>

        <SegmentedTabs
          tabs={[
            { id: 'dokumen', label: 'Pusat Dokumen & Cetak' },
            { id: 'analisis', label: 'Analisis & Rekapitulasi' },
            { id: 'bundel', label: 'Bundel Supervisi', count: selectedBundleCount },
          ]}
          active={activeTab}
          onChange={(id) => setActiveTab(id as ReportsSubTab)}
        />
      </div>

      {/* Global Filter Strip */}
      <div className="rounded-2xl border border-[#DCE6F3] bg-white px-5 py-4 shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1E3A5F]">
              <Users className="h-3.5 w-3.5 text-[#2563EB]" />
              <span>Cakupan Kelas</span>
            </span>
            <Select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="rounded-xl border-[#D5E1F0] bg-[#F8FBFF] hover:border-[#93B8EA] focus:bg-white"
            >
              <option value="all">Semua Kelas ({db.classes.length})</option>
              {db.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nama} — {c.mapel}
                </option>
              ))}
            </Select>
          </label>

          <label className="block space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1E3A5F]">
              <CalendarDays className="h-3.5 w-3.5 text-[#2563EB]" />
              <span>Semester</span>
            </span>
            <Select
              value={semester}
              onChange={(e) => handleSemesterChange(e.target.value as 'Ganjil' | 'Genap')}
              className="rounded-xl border-[#D5E1F0] bg-[#F8FBFF] hover:border-[#93B8EA] focus:bg-white"
            >
              <option value="Ganjil">Semester Ganjil (Jul–Des)</option>
              <option value="Genap">Semester Genap (Jan–Jun)</option>
            </Select>
          </label>

          <label className="block space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1E3A5F]">
              <CalendarDays className="h-3.5 w-3.5 text-[#2563EB]" />
              <span>Rentang Bulan (Presensi &amp; Jurnal)</span>
            </span>
            <Select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="rounded-xl border-[#D5E1F0] bg-[#F8FBFF] hover:border-[#93B8EA] focus:bg-white"
            >
              <option value="all">Semua Bulan ({semester})</option>
              {semesterMonths.map((m) => (
                <option key={m} value={String(m)}>
                  {FULL_MONTH_NAMES[m]}
                </option>
              ))}
            </Select>
          </label>

          <div className="block space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1E3A5F]">
              <GraduationCap className="h-3.5 w-3.5 text-[#2563EB]" />
              <span>Tahun Ajaran</span>
            </span>
            <div className="flex min-h-[40px] items-center justify-between rounded-xl border border-[#D5E1F0] bg-[#F8FBFF] px-3.5 text-sm font-semibold text-[#0F2440] tabular-nums">
              <span>{settings.profile.tahunAjaran}</span>
              <span className="rounded-full bg-[#DCEAFF] px-2 py-0.5 text-[10px] font-bold text-[#1D4ED8]">
                Aktif
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* SUB-TAB 1: PUSAT DOKUMEN & CETAK */}
      {activeTab === 'dokumen' ? (
        <div className="space-y-5">
          {/* Non-blocking readiness checklist */}
          {readinessIssues.length > 0 ? (
            <div className="rounded-2xl border border-[#F5CE87] bg-[#FEF6E6] px-5 py-4 shadow-[0_1px_3px_rgba(180,83,9,0.06)]">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FDE7BA] text-[#D97706]">
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#78350F]">
                      Ceklis Kesiapan Sebelum Cetak ({readinessIssues.length} catatan)
                    </p>
                    <p className="text-xs text-[#92400E]/90 mt-0.5">
                      Anda tetap dapat mencetak dokumen sekarang, atau lengkapi beberapa detail berikut agar hasil lebih rapi.
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {readinessIssues.map((it) => (
                        <li
                          key={it.label}
                          className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#78350F]"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#D97706] shrink-0" />
                            <span>{it.label}</span>
                          </span>
                          {readinessIssues.length > 1 ? (
                            <button
                              type="button"
                              onClick={() => onNavigate(it.route, it.tab ? { tab: it.tab } : undefined)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E5A747] bg-[#FDE7BA] px-2.5 py-1 text-[11px] font-semibold text-[#78350F] hover:bg-[#FCD88B] whitespace-nowrap"
                            >
                              <span>{it.actionLabel}</span>
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
                {readinessIssues.length === 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate(
                        readinessIssues[0].route,
                        readinessIssues[0].tab ? { tab: readinessIssues[0].tab } : undefined,
                      )
                    }
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5A747] bg-[#FDE7BA] px-4 py-2 text-xs font-bold text-[#78350F] hover:bg-[#FCD88B] whitespace-nowrap shrink-0 self-start sm:self-center shadow-xs"
                  >
                    <span>{readinessIssues[0].actionLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 rounded-2xl border border-[#86D9B1] bg-[#ECFDF5] px-5 py-3.5 text-sm font-medium text-[#0E5A36]">
              <CheckCircle2 className="h-5 w-5 text-[#16A34A] shrink-0" />
              <span>Profil sekolah, tanda tangan, jurnal, dan data nilai sudah lengkap dan siap cetak.</span>
            </div>
          )}

          {/* Print Layout Strip */}
          <div className="rounded-2xl border border-[#DCE6F3] bg-white px-5 py-4 shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center lg:divide-x lg:divide-[#E4ECF6]">
                <div className="flex items-center gap-3 sm:pr-5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDF4FF] text-[#2563EB]">
                    <FileText className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-[190px] flex-1 space-y-1">
                    <span className="block text-[11px] font-semibold text-[#4F6A8C]">Ukuran Kertas PDF</span>
                    <Select
                      value={paperSize}
                      onChange={(e) => setPaperSize(e.target.value as 'A4' | 'F4')}
                      className="min-h-[38px] rounded-xl border-[#D5E1F0] bg-[#F8FBFF] text-xs font-semibold hover:border-[#93B8EA] focus:bg-white"
                    >
                      <option value="A4">A4 (210 × 297 mm)</option>
                      <option value="F4">F4 / Folio (215 × 330 mm)</option>
                    </Select>
                  </div>
                </div>

                <div className="flex items-center gap-3 lg:pl-5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDF4FF] text-[#2563EB]">
                    <CalendarDays className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-[180px] flex-1 space-y-1">
                    <span className="block text-[11px] font-semibold text-[#4F6A8C]">Tanggal Pengesahan / Cetak</span>
                    <Input
                      type="date"
                      value={printDate}
                      onChange={(e) => setPrintDate(e.target.value)}
                      className="min-h-[38px] rounded-xl border-[#D5E1F0] bg-[#F8FBFF] text-xs font-semibold hover:border-[#93B8EA] focus:bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-1 lg:pt-0">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F2440] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeKop}
                    onChange={(e) => setIncludeKop(e.target.checked)}
                    className="h-4 w-4 rounded border-[#94B2D8] accent-[#2563EB]"
                  />
                  <span>Tampilkan Kop Surat</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F2440] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSignature}
                    onChange={(e) => setIncludeSignature(e.target.checked)}
                    className="h-4 w-4 rounded border-[#94B2D8] accent-[#2563EB]"
                  />
                  <span>Tanda Tangan Kepsek &amp; Guru</span>
                </label>
              </div>
            </div>
          </div>

          {/* Grouped Document Catalog (Matching Reference Tinted Containers + Crisp White Cards) */}
          <div className="space-y-4">
            {/* Group 1: Perencanaan Pembelajaran */}
            <section className="rounded-2xl border border-[#D7E6FA] bg-[#EDF4FF]/80 p-3 space-y-2.5">
              <div className="flex items-center gap-2.5 px-1.5 pt-0.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#2563EB] text-white shadow-xs">
                  <FileText className="h-3.5 w-3.5" />
                </span>
                <h3 className="text-sm font-bold text-[#0F2440]">Perencanaan Pembelajaran</h3>
              </div>

              <div className="space-y-2">
                {/* Jadwal Mengajar & Kalender Akademik */}
                <div className="flex flex-col gap-3 rounded-xl border border-[#E2EBF6] bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,41,74,0.03)] hover:border-[#BFD4F2] transition-colors md:flex-row md:items-center md:justify-between">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                      <BookOpen className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-bold text-[#0F2440]">Jadwal Mengajar &amp; Kalender Akademik</p>
                        <span
                          className={cn(
                            'rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap tabular-nums',
                            db.schedules.length > 0
                              ? 'bg-[#DCFCE7] text-[#166534]'
                              : 'bg-[#DBEAFE] text-[#1E40AF]',
                          )}
                        >
                          {db.schedules.length} slot · {db.calendar.length} agenda
                        </span>
                      </div>
                      <p className="text-xs text-[#5B7290] mt-0.5">
                        Daftar jadwal mengajar guru lengkap dengan rincian agenda kalender pendidikan.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0 pl-14 md:pl-0">
                    <button
                      type="button"
                      onClick={() => setPreviewKey('jadwal')}
                      className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#334E6F] hover:bg-[#EFF5FD] hover:text-[#0F2440] whitespace-nowrap"
                    >
                      <Eye className="h-3.5 w-3.5" /> Pratinjau
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        exportScheduleXlsx(db.schedules, db.classes, db.calendar, settings);
                        notify('Excel jadwal & kalender diunduh.', 'success');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBE4D4] bg-white px-3.5 py-2 text-xs font-semibold text-[#14532D] hover:bg-[#ECFDF5] hover:border-[#86D9B1] whitespace-nowrap shadow-xs"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-[#16A34A]" /> Excel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        exportSchedulePdf(db.schedules, db.classes, db.calendar, settings, printOpts);
                        notify('Dialog cetak PDF jadwal dibuka.', 'info');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap shadow-xs"
                    >
                      <Printer className="h-3.5 w-3.5" /> PDF
                    </button>
                  </div>
                </div>

                {/* Prota & Promes */}
                <div className="flex flex-col gap-3 rounded-xl border border-[#E2EBF6] bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,41,74,0.03)] hover:border-[#BFD4F2] transition-colors md:flex-row md:items-center md:justify-between">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                      <BarChart3 className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-bold text-[#0F2440]">
                          {settings.labels.prota} &amp; {settings.labels.promes} ({settings.labels.alur})
                        </p>
                        <span
                          className={cn(
                            'rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap tabular-nums',
                            scopedObjectives.length > 0
                              ? 'bg-[#DCFCE7] text-[#166534]'
                              : 'bg-[#FEF3C7] text-[#92400E]',
                          )}
                        >
                          {scopedObjectives.length} {settings.labels.tujuan}
                        </span>
                      </div>
                      <p className="text-xs text-[#5B7290] mt-0.5">
                        Distribusi alokasi JP tahunan serta matriks minggu efektif semester {semester}.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0 pl-14 md:pl-0">
                    <button
                      type="button"
                      onClick={() => setPreviewKey('prota_promes')}
                      className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#334E6F] hover:bg-[#EFF5FD] hover:text-[#0F2440] whitespace-nowrap"
                    >
                      <Eye className="h-3.5 w-3.5" /> Pratinjau
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const cls = requireClassOrNotify();
                        if (!cls) return;
                        void exportObjectivesDocx(scopedObjectives, cls, settings, {
                          effectiveYearJP,
                          lockedMap: semester === 'Ganjil' ? lockedGanjil : lockedGenap,
                          printOpts,
                        });
                        notify('Berkas Word Prota & Promes sedang diunduh.', 'success');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD8EA] bg-white px-3.5 py-2 text-xs font-semibold text-[#1E3A5F] hover:bg-[#EFF6FF] hover:border-[#93B8EA] whitespace-nowrap shadow-xs"
                    >
                      <FileText className="h-3.5 w-3.5 text-[#2563EB]" /> Word
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const cls = requireClassOrNotify();
                        if (!cls) return;
                        exportProtaPromesXlsx(scopedObjectives, cls, settings, {
                          promesMappings: db.promesMappings,
                          lockedGanjil,
                          lockedGenap,
                          effectiveYearJP,
                        });
                        notify('Excel Prota & Promes multi-sheet diunduh.', 'success');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBE4D4] bg-white px-3.5 py-2 text-xs font-semibold text-[#14532D] hover:bg-[#ECFDF5] hover:border-[#86D9B1] whitespace-nowrap shadow-xs"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-[#16A34A]" /> Excel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const cls = requireClassOrNotify();
                        if (!cls) return;
                        exportObjectivesPdf(scopedObjectives, cls, settings, {
                          promesMappings: db.promesMappings,
                          promesSemester: semester,
                          lockedMap: semester === 'Ganjil' ? lockedGanjil : lockedGenap,
                          effectiveYearJP,
                          printOpts,
                        });
                        notify('Dialog cetak PDF Prota & Promes dibuka.', 'info');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5C2C0] bg-[#FEF2F2] px-3.5 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] whitespace-nowrap shadow-xs"
                    >
                      <FileText className="h-3.5 w-3.5 text-[#DC2626]" /> PDF
                    </button>
                  </div>
                </div>

                {/* Modul Ajar */}
                <div className="flex flex-col gap-3 rounded-xl border border-[#E2EBF6] bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,41,74,0.03)] hover:border-[#BFD4F2] transition-colors md:flex-row md:items-center md:justify-between">
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                      <Box className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-bold text-[#0F2440]">{settings.labels.modulAjar}</p>
                        <span
                          className={cn(
                            'rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap tabular-nums',
                            scopedPlans.length > 0
                              ? 'bg-[#DCFCE7] text-[#166534]'
                              : 'bg-[#E2E8F0] text-[#475569]',
                          )}
                        >
                          {scopedPlans.length} dokumen
                        </span>
                      </div>
                      {scopedPlans.length > 0 ? (
                        <div className="max-w-md">
                          <Select
                            value={activePlan?.id || ''}
                            onChange={(e) => setSelectedPlanId(e.target.value)}
                            aria-label={`Pilih ${settings.labels.modulAjar}`}
                            className="min-h-[36px] rounded-xl border-[#D5E1F0] bg-[#F8FBFF] text-xs"
                          >
                            {scopedPlans.map((pl) => (
                              <option key={pl.id} value={pl.id}>
                                {pl.judul} (Pert. {pl.pertemuanKe} · {pl.durasiJP} JP)
                              </option>
                            ))}
                          </Select>
                        </div>
                      ) : (
                        <p className="text-xs text-[#5B7290]">
                          Belum ada {settings.labels.modulAjar} pada filter kelas ini.
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0 pl-14 md:pl-0">
                    <button
                      type="button"
                      disabled={!activePlan}
                      onClick={() => setPreviewKey('modul_ajar')}
                      className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#334E6F] hover:bg-[#EFF5FD] hover:text-[#0F2440] whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <Eye className="h-3.5 w-3.5" /> Pratinjau
                    </button>
                    <button
                      type="button"
                      disabled={!activePlan}
                      onClick={() => {
                        if (!activePlan) return;
                        void exportLessonPlanDocx(
                          activePlan,
                          classMap.get(activePlan.classId),
                          db.objectives.find((o) => o.id === activePlan.objectiveId),
                          settings,
                          true,
                          printOpts,
                        );
                        notify(`Berkas Word ${settings.labels.modulAjar} sedang diunduh.`, 'success');
                      }}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap',
                        activePlan
                          ? 'border-[#CBD8EA] bg-white text-[#1E3A5F] hover:bg-[#EFF6FF] hover:border-[#93B8EA] shadow-xs'
                          : 'border-[#DCE5F0] bg-[#F1F5FA] text-[#8FA2BA] cursor-not-allowed',
                      )}
                    >
                      <FileText className={cn('h-3.5 w-3.5', activePlan ? 'text-[#2563EB]' : 'text-[#94A3B8]')} /> Word
                    </button>
                    <button
                      type="button"
                      disabled={!activePlan}
                      onClick={() => {
                        if (!activePlan) return;
                        exportLessonPlanPdf(
                          activePlan,
                          classMap.get(activePlan.classId),
                          db.objectives.find((o) => o.id === activePlan.objectiveId),
                          settings,
                          true,
                          printOpts,
                        );
                        notify(`Dialog cetak PDF ${settings.labels.modulAjar} dibuka.`, 'info');
                      }}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap',
                        activePlan
                          ? 'border-[#F5C2C0] bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2] shadow-xs'
                          : 'border-[#DCE5F0] bg-[#F1F5FA] text-[#8FA2BA] cursor-not-allowed',
                      )}
                    >
                      <Printer className={cn('h-3.5 w-3.5', activePlan ? 'text-[#DC2626]' : 'text-[#94A3B8]')} /> PDF
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Group 2: Pelaksanaan KBM */}
            <section className="rounded-2xl border border-[#D7E6FA] bg-[#EDF4FF]/80 p-3 space-y-2.5">
              <div className="flex items-center gap-2.5 px-1.5 pt-0.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#2563EB] text-white shadow-xs">
                  <BarChart3 className="h-3.5 w-3.5" />
                </span>
                <h3 className="text-sm font-bold text-[#0F2440]">Pelaksanaan KBM</h3>
              </div>

              <div className="flex flex-col gap-3 rounded-xl border border-[#E2EBF6] bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,41,74,0.03)] hover:border-[#BFD4F2] transition-colors md:flex-row md:items-center md:justify-between">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                    <CalendarDays className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-bold text-[#0F2440]">Rekap Presensi &amp; Jurnal Mengajar</p>
                      <span
                        className={cn(
                          'rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap tabular-nums',
                          scopedAttendance.length + scopedJournals.length > 0
                            ? 'bg-[#DCFCE7] text-[#166534]'
                            : 'bg-[#FEF3C7] text-[#92400E]',
                        )}
                      >
                        {scopedAttendance.length} presensi · {scopedJournals.length} jurnal
                      </span>
                    </div>
                    <p className="text-xs text-[#5B7290] mt-0.5">
                      Rekap H/S/I/A per siswa serta daftar kegiatan, kendala, dan refleksi mengajar sesuai filter bulan.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0 pl-14 md:pl-0">
                  <button
                    type="button"
                    onClick={() => setPreviewKey('presensi_jurnal')}
                    className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#334E6F] hover:bg-[#EFF5FD] hover:text-[#0F2440] whitespace-nowrap"
                  >
                    <Eye className="h-3.5 w-3.5" /> Pratinjau
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const cls = requireClassOrNotify();
                      if (!cls) return;
                      exportAttendanceAndJournalXlsx(cls, scopedStudents, scopedAttendance, scopedJournals, db.objectives);
                      notify('Excel rekap presensi & jurnal diunduh.', 'success');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBE4D4] bg-white px-3.5 py-2 text-xs font-semibold text-[#14532D] hover:bg-[#ECFDF5] hover:border-[#86D9B1] whitespace-nowrap shadow-xs"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-[#16A34A]" /> Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const cls = requireClassOrNotify();
                      if (!cls) return;
                      exportAttendanceAndJournalPdf(cls, scopedStudents, scopedAttendance, scopedJournals, settings, printOpts);
                      notify('Dialog cetak PDF presensi & jurnal dibuka.', 'info');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap shadow-xs"
                  >
                    <Printer className="h-3.5 w-3.5" /> PDF
                  </button>
                </div>
              </div>
            </section>

            {/* Group 3: Asesmen & Nilai */}
            <section className="rounded-2xl border border-[#D9E0FA] bg-[#EEF2FF]/80 p-3 space-y-2.5">
              <div className="flex items-center gap-2.5 px-1.5 pt-0.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#4F46E5] text-white shadow-xs">
                  <ClipboardCheck className="h-3.5 w-3.5" />
                </span>
                <h3 className="text-sm font-bold text-[#0F2440]">Asesmen &amp; Nilai</h3>
              </div>

              <div className="space-y-2">
                {/* Leger Nilai & Deskripsi Rapor */}
                <div className="flex flex-col gap-3 rounded-xl border border-[#E2EBF6] bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,41,74,0.03)] hover:border-[#BFD4F2] transition-colors md:flex-row md:items-center md:justify-between">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                      <Trophy className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-bold text-[#0F2440]">Leger Nilai &amp; Deskripsi Rapor</p>
                        <span
                          className={cn(
                            'rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap tabular-nums',
                            summary.dinilai > 0
                              ? 'bg-[#DCFCE7] text-[#166534]'
                              : 'bg-[#FEF3C7] text-[#92400E]',
                          )}
                        >
                          {summary.dinilai}/{summary.totalSiswa} dinilai
                        </span>
                      </div>
                      <p className="text-xs text-[#5B7290] mt-0.5">
                        Format nilai bulat 0–100, {isMerdeka ? 'kategori capaian deskriptif' : 'predikat A–D'}, dan deskripsi e-Rapor.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0 pl-14 md:pl-0">
                    <button
                      type="button"
                      onClick={() => setPreviewKey('leger_nilai')}
                      className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#334E6F] hover:bg-[#EFF5FD] hover:text-[#0F2440] whitespace-nowrap"
                    >
                      <Eye className="h-3.5 w-3.5" /> Pratinjau
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const cls = requireClassOrNotify();
                        if (!cls) return;
                        const semObjs = getParallelObjectivesForClass(db.objectives, db.classes, cls, semester);
                        exportGradesXlsx(cls, scopedStudents, scopedGrades, settings, semObjs);
                        notify('Excel leger nilai diunduh.', 'success');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBE4D4] bg-white px-3.5 py-2 text-xs font-semibold text-[#14532D] hover:bg-[#ECFDF5] hover:border-[#86D9B1] whitespace-nowrap shadow-xs"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-[#16A34A]" /> Excel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const cls = requireClassOrNotify();
                        if (!cls) return;
                        const semObjs = getParallelObjectivesForClass(db.objectives, db.classes, cls, semester);
                        exportGradesPdf(cls, scopedStudents, scopedGrades, settings, printOpts, semObjs);
                        notify('Dialog cetak PDF leger nilai dibuka.', 'info');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap shadow-xs"
                    >
                      <Printer className="h-3.5 w-3.5" /> PDF
                    </button>
                  </div>
                </div>

                {/* Kisi-Kisi, Naskah Soal & Kunci Jawaban */}
                <div className="flex flex-col gap-3 rounded-xl border border-[#E2EBF6] bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,41,74,0.03)] hover:border-[#BFD4F2] transition-colors md:flex-row md:items-center md:justify-between">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                      <Star className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-bold text-[#0F2440]">Kisi-Kisi, Naskah Soal &amp; Kunci Jawaban</p>
                        <span
                          className={cn(
                            'rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap tabular-nums',
                            scopedQuestions.length > 0
                              ? 'bg-[#DCFCE7] text-[#166534]'
                              : 'bg-[#E2E8F0] text-[#475569]',
                          )}
                        >
                          {scopedQuestions.length} butir
                        </span>
                      </div>
                      <p className="text-xs text-[#5B7290] mt-0.5">
                        Dokumen Word terstruktur lengkap dengan total skor dan pemisahan halaman otomatis.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0 pl-14 md:pl-0">
                    <button
                      type="button"
                      onClick={() => setPreviewKey('bank_soal')}
                      className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#334E6F] hover:bg-[#EFF5FD] hover:text-[#0F2440] whitespace-nowrap"
                    >
                      <Eye className="h-3.5 w-3.5" /> Pratinjau
                    </button>
                    <button
                      type="button"
                      disabled={scopedQuestions.length === 0}
                      onClick={() => {
                        const cls = requireClassOrNotify();
                        if (!cls) return;
                        void exportQuestionsDocx(scopedQuestions, cls, db.objectives, settings, true, printOpts);
                        notify('Berkas Word kisi-kisi & bank soal sedang diunduh.', 'success');
                      }}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap',
                        scopedQuestions.length > 0
                          ? 'border-[#CBD8EA] bg-white text-[#1E3A5F] hover:bg-[#EFF6FF] hover:border-[#93B8EA] shadow-xs'
                          : 'border-[#DCE5F0] bg-[#F1F5FA] text-[#8FA2BA] cursor-not-allowed',
                      )}
                    >
                      <FileText className={cn('h-3.5 w-3.5', scopedQuestions.length > 0 ? 'text-[#2563EB]' : 'text-[#94A3B8]')} /> Word
                    </button>
                    <button
                      type="button"
                      disabled={scopedQuestions.length === 0}
                      onClick={() => {
                        const cls = requireClassOrNotify();
                        if (!cls) return;
                        exportQuestionsPdf(scopedQuestions, cls, db.objectives, settings, true, printOpts);
                        notify('Dialog cetak PDF kisi-kisi & bank soal dibuka.', 'info');
                      }}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap',
                        scopedQuestions.length > 0
                          ? 'border-[#F5C2C0] bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2] shadow-xs'
                          : 'border-[#DCE5F0] bg-[#F1F5FA] text-[#8FA2BA] cursor-not-allowed',
                      )}
                    >
                      <Printer className={cn('h-3.5 w-3.5', scopedQuestions.length > 0 ? 'text-[#DC2626]' : 'text-[#94A3B8]')} /> PDF
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Group 4: Blanko Siap Cetak (Manual) */}
            <section className="rounded-2xl border border-[#BBF7D0] bg-[#ECFDF5]/85 p-3 space-y-2.5">
              <div className="flex items-center gap-2.5 px-1.5 pt-0.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#16A34A] text-white shadow-xs">
                  <ClipboardList className="h-3.5 w-3.5" />
                </span>
                <h3 className="text-sm font-bold text-[#0F2440]">Blanko Siap Cetak (Manual)</h3>
              </div>

              <div className="space-y-2">
                <div className="flex flex-col gap-3 rounded-xl border border-[#DCF2E4] bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,41,74,0.03)] hover:border-[#86D9B1] transition-colors md:flex-row md:items-center md:justify-between">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0F2440]">Blanko Daftar Hadir Kosong (12 Pertemuan)</p>
                      <p className="text-xs text-[#5B7290] mt-0.5">
                        Format lanskap berisi daftar nama siswa siap isi tangan untuk cadangan di kelas.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0 pl-14 md:pl-0">
                    <button
                      type="button"
                      onClick={() => setPreviewKey('blanko_absensi')}
                      className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#334E6F] hover:bg-[#EFF5FD] hover:text-[#0F2440] whitespace-nowrap"
                    >
                      <Eye className="h-3.5 w-3.5" /> Pratinjau
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const cls = requireClassOrNotify();
                        if (!cls) return;
                        exportBlankFormsPdf('absensi', cls, scopedStudents, settings, printOpts);
                        notify('Dialog cetak PDF blanko hadir dibuka.', 'info');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5C2C0] bg-[#FEF2F2] px-3.5 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] whitespace-nowrap shadow-xs"
                    >
                      <FileText className="h-3.5 w-3.5 text-[#DC2626]" /> PDF
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-3 rounded-xl border border-[#DCF2E4] bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,41,74,0.03)] hover:border-[#86D9B1] transition-colors md:flex-row md:items-center md:justify-between">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0F2440]">Blanko Daftar Nilai Kosong</p>
                      <p className="text-xs text-[#5B7290] mt-0.5">
                        Kolom Tugas, Praktik, {settings.labels.ulanganHarian}, Sumatif, dan Nilai Rapor siap cetak.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0 pl-14 md:pl-0">
                    <button
                      type="button"
                      onClick={() => setPreviewKey('blanko_nilai')}
                      className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#334E6F] hover:bg-[#EFF5FD] hover:text-[#0F2440] whitespace-nowrap"
                    >
                      <Eye className="h-3.5 w-3.5" /> Pratinjau
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const cls = requireClassOrNotify();
                        if (!cls) return;
                        exportBlankFormsPdf('nilai', cls, scopedStudents, settings, printOpts);
                        notify('Dialog cetak PDF blanko nilai dibuka.', 'info');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5C2C0] bg-[#FEF2F2] px-3.5 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] whitespace-nowrap shadow-xs"
                    >
                      <FileText className="h-3.5 w-3.5 text-[#DC2626]" /> PDF
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      ) : null}

      {/* SUB-TAB 2: ANALISIS & REKAPITULASI */}
      {activeTab === 'analisis' ? (
        <div className="space-y-5">
          {/* Action Toolbar */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs font-medium text-[#4F6A8C]">
              {selectedClass
                ? `Kelas ${selectedClass.nama} · ${selectedClass.mapel} · ${settings.labels.ketuntasan}: ${selectedClass.kktpOverride ?? settings.kktp}`
                : `Gabungan ${db.classes.length} kelas · ${settings.labels.ketuntasan} acuan: ${settings.kktp}`}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={analysisAiBusy || summary.totalSiswa === 0}
                onClick={handleGenerateClassAnalysisAI}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#F2C97D] bg-[#FFFBEB] px-3.5 py-2 text-xs font-semibold text-[#9A5B0B] shadow-xs transition-colors hover:bg-[#FEF3C7] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
              >
                {analysisAiBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D97706]" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-[#D97706]" />
                )}
                Buat Analisis AI
              </button>
              <button
                type="button"
                onClick={() => {
                  const cls = requireClassOrNotify();
                  if (!cls) return;
                  exportMasteryAnalysisXlsx(cls, scopedStudents, scopedGrades, scopedAttendance, settings);
                  notify('Excel analisis ketuntasan diunduh.', 'success');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#BBE5C9] bg-white px-3.5 py-2 text-xs font-semibold text-[#14532D] shadow-xs transition-colors hover:border-[#86D9B1] hover:bg-[#ECFDF5] whitespace-nowrap"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-[#16A34A]" /> Ekspor Excel
              </button>
              <button
                type="button"
                onClick={() => {
                  const cls = requireClassOrNotify();
                  if (!cls) return;
                  exportMasteryAnalysisPdf(cls, scopedStudents, scopedGrades, scopedAttendance, settings, printOpts);
                  notify('Dialog cetak PDF analisis dibuka.', 'info');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(37,99,235,0.24)] transition-colors hover:bg-[#1D4ED8] whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" /> Cetak PDF
              </button>
            </div>
          </div>

          {analysisAi ? (
            <div className="rounded-2xl border border-[#F2C97D] bg-[#FFF8E8] p-5 space-y-3 shadow-[0_2px_10px_rgba(180,83,9,0.06)]">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h4 className="text-sm font-bold text-[#8A4B08] flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-[#D97706]" />
                    Narasi Analisis Ketuntasan Kelas (Siap Supervisi)
                  </h4>
                  <p className="text-[11px] text-[#92400E]/90 mt-0.5">
                    Disusun dari angka agregat kelas &amp; capaian {settings.labels.tujuan} tanpa mengirim nama/NISN siswa.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      const fullText = [
                        `Ringkasan: ${analysisAi.ringkasan}`,
                        `Kekuatan Utama: ${analysisAi.kekuatan}`,
                        `Area Perbaikan: ${analysisAi.areaPerbaikan}`,
                        `Rekomendasi Tindak Lanjut: ${analysisAi.rekomendasi}`,
                      ].join('\n\n');
                      try {
                        await navigator.clipboard.writeText(fullText);
                        notify('Narasi analisis kelas disalin.', 'success');
                      } catch {
                        notify('Tidak dapat menyalin otomatis. Blok teks lalu Ctrl+C.', 'error');
                      }
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" /> Salin Narasi
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setAnalysisAi(null)}>
                    Tutup
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 text-xs text-[#243D5C]">
                <div className="rounded-xl border border-[#F4DFB8] bg-white p-3.5">
                  <p className="font-semibold text-[#0F2440] mb-1">Ringkasan Umum</p>
                  <p className="leading-relaxed">{analysisAi.ringkasan || '—'}</p>
                </div>
                <div className="rounded-xl border border-[#F4DFB8] bg-white p-3.5">
                  <p className="font-semibold text-[#0F2440] mb-1">Kekuatan Utama</p>
                  <p className="leading-relaxed">{analysisAi.kekuatan || '—'}</p>
                </div>
                <div className="rounded-xl border border-[#F4DFB8] bg-white p-3.5">
                  <p className="font-semibold text-[#0F2440] mb-1">Area yang Perlu Dikuatkan</p>
                  <p className="leading-relaxed">{analysisAi.areaPerbaikan || '—'}</p>
                </div>
                <div className="rounded-xl border border-[#F4DFB8] bg-white p-3.5">
                  <p className="font-semibold text-[#0F2440] mb-1">Rekomendasi Tindak Lanjut</p>
                  <p className="leading-relaxed">{analysisAi.rekomendasi || '—'}</p>
                </div>
              </div>
            </div>
          ) : null}

          {/* 4 Pastel KPI Cards */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#D4E3FA] bg-gradient-to-br from-[#F0F6FF] to-[#E2EEFF] p-4 shadow-[0_2px_8px_rgba(37,99,235,0.06)]">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1E3A5F]">
                  <Users className="h-3.5 w-3.5 text-[#2563EB]" />
                  <span>Total Siswa</span>
                </div>
                <p className="mt-1.5 text-2xl font-extrabold tracking-tight text-[#0F2440] tabular-nums">
                  {summary.totalSiswa}
                </p>
                <p className="mt-1 text-[11px] font-semibold text-[#1D4ED8] tabular-nums">
                  {summary.dinilai} sudah dinilai
                </p>
              </div>
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#D1E3FF] text-[#2563EB]">
                <Users className="h-5 w-5" />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#BFEBD2] bg-gradient-to-br from-[#F0FDF4] to-[#DCFCE7] p-4 shadow-[0_2px_8px_rgba(22,163,74,0.06)]">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#14532D]">
                  <FileText className="h-3.5 w-3.5 text-[#16A34A]" />
                  <span>Rata-rata Rapor</span>
                </div>
                <p className="mt-1.5 text-2xl font-extrabold tracking-tight text-[#0F2440] tabular-nums">
                  {summary.avg ?? '-'}
                </p>
                <p className="mt-1 text-[11px] font-semibold text-[#15803D]">
                  {isMerdeka ? 'Skala bulat 0–100' : `Acuan ${settings.labels.ketuntasan} ${settings.kktp}`}
                </p>
              </div>
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#C6F4D8] text-[#16A34A]">
                <BarChart3 className="h-5 w-5" />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#F6D7A8] bg-gradient-to-br from-[#FFF9EE] to-[#FFEFD5] p-4 shadow-[0_2px_8px_rgba(217,119,6,0.06)]">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#78350F]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#D97706]" />
                  <span>Tertinggi / Terendah</span>
                </div>
                <p className="mt-1.5 text-2xl font-extrabold tracking-tight text-[#0F2440] tabular-nums">
                  {summary.high ?? '-'} <span className="text-lg font-semibold text-[#9A5B0B]/70">/</span>{' '}
                  {summary.low ?? '-'}
                </p>
                <p className="mt-1 text-[11px] font-semibold text-[#9A5B0B]">Rentang capaian kelas</p>
              </div>
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#FDE4B8] text-[#D97706]">
                <Trophy className="h-5 w-5" />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#DDD0FA] bg-gradient-to-br from-[#F7F3FF] to-[#EDE5FF] p-4 shadow-[0_2px_8px_rgba(124,58,237,0.06)]">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#4C1D95]">
                  <Percent className="h-3.5 w-3.5 text-[#7C3AED]" />
                  <span>Ketuntasan</span>
                </div>
                <p className="mt-1.5 text-2xl font-extrabold tracking-tight text-[#0F2440] tabular-nums">
                  {summary.dinilai > 0 ? `${summary.tuntasPct}%` : '-'}
                </p>
                <p className="mt-1 text-[11px] font-semibold text-[#6D28D9] tabular-nums">
                  {summary.tuntasTotal} tuntas · {summary.remedial} tindak lanjut
                </p>
              </div>
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#E1D4FC] text-[#7C3AED]">
                <Target className="h-5 w-5" />
              </div>
            </div>
          </div>

          {/* Distribution Donut & KBM Realization */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#DCE6F3] bg-white p-5 shadow-[0_2px_10px_rgba(15,41,74,0.04)] flex flex-col gap-4">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4.5 w-4.5 text-[#2563EB]" />
                <h4 className="text-sm font-bold text-[#0F2440]">Distribusi Ketuntasan Belajar</h4>
              </div>

              {(() => {
                const total = summary.totalSiswa;
                const radius = 56;
                const circumference = 2 * Math.PI * radius;
                const segments = [
                  { label: 'Pengayaan', value: summary.pengayaan, color: '#1D4ED8' },
                  { label: 'Tuntas', value: summary.tuntasOnly, color: '#22C55E' },
                  {
                    label: isMerdeka ? 'Perlu Bimbingan' : 'Remedial',
                    value: summary.remedial,
                    color: '#F59E0B',
                  },
                  { label: 'Belum Dinilai', value: summary.belumDinilai, color: '#A3B3C8' },
                ];
                let cumulativeOffset = 0;

                return (
                  <div className="flex flex-1 flex-col items-center gap-6 sm:flex-row sm:items-center sm:justify-around">
                    <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
                      <svg viewBox="0 0 144 144" className="h-36 w-36 -rotate-90">
                        <circle
                          cx="72"
                          cy="72"
                          r={radius}
                          fill="none"
                          stroke="#E8EEF6"
                          strokeWidth="18"
                        />
                        {total > 0
                          ? segments.map((seg) => {
                              if (seg.value <= 0) return null;
                              const segLen = (seg.value / total) * circumference;
                              const dashOffset = -cumulativeOffset;
                              cumulativeOffset += segLen;
                              return (
                                <circle
                                  key={seg.label}
                                  cx="72"
                                  cy="72"
                                  r={radius}
                                  fill="none"
                                  stroke={seg.color}
                                  strokeWidth="18"
                                  strokeDasharray={`${segLen} ${circumference}`}
                                  strokeDashoffset={dashOffset}
                                >
                                  <title>{`${seg.label}: ${seg.value}`}</title>
                                </circle>
                              );
                            })
                          : null}
                      </svg>
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span className="text-xl font-extrabold text-[#0F2440] tabular-nums leading-tight">
                          {summary.dinilai > 0 ? `${summary.tuntasPct}%` : '-'}
                        </span>
                        <span className="text-[11px] font-medium text-[#5B7290]">Tuntas</span>
                      </div>
                    </div>

                    <div className="w-full max-w-[230px] space-y-2.5 text-sm tabular-nums">
                      {segments.map((seg) => (
                        <div key={seg.label} className="flex items-center justify-between gap-4">
                          <span className="flex items-center gap-2.5 text-[#334E6F] font-medium">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: seg.color }}
                            />
                            <span>{seg.label}</span>
                          </span>
                          <span className="font-bold text-[#0F2440]">{seg.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="rounded-2xl border border-[#DCE6F3] bg-white p-5 shadow-[0_2px_10px_rgba(15,41,74,0.04)] flex flex-col justify-between gap-4">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4.5 w-4.5 text-[#2563EB]" />
                <h4 className="text-sm font-bold text-[#0F2440]">
                  Keterlaksanaan KBM vs Target Minggu Efektif
                </h4>
              </div>

              {(() => {
                const scopedClassList = selectedClass ? [selectedClass] : db.classes;
                const totalWeeklySlots = scopedClassList.reduce((acc, c) => {
                  const slots = db.schedules.filter((sch) => sch.classId === c.id).length;
                  return acc + (slots > 0 ? slots : 1);
                }, 0);
                const targetPertemuan = Math.max(1, effectiveWeeksSem * totalWeeklySlots);
                const realisasi = scopedAttendance.length;
                const pct = Math.min(100, Math.round((realisasi / targetPertemuan) * 100));
                return (
                  <div className="space-y-4">
                    <div>
                      <div className="flex items-end justify-between gap-2 tabular-nums">
                        <div>
                          <span className="text-3xl font-extrabold tracking-tight text-[#0F2440]">
                            {pct}%
                          </span>
                          <p className="text-xs font-medium text-[#5B7290]">Terlaksana</p>
                        </div>
                        <span className="text-xs text-[#4F6A8C] pb-1">
                          <span className="font-bold text-[#0F2440]">{realisasi}</span> dari{' '}
                          {targetPertemuan} target pertemuan
                        </span>
                      </div>
                      <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[#E6EEF8]">
                        <div
                          className="h-full rounded-full bg-[#2563EB] transition-all"
                          style={{ width: `${Math.max(pct, realisasi > 0 ? 2 : 0)}%` }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 tabular-nums">
                      <div className="flex items-center gap-3 rounded-xl border border-[#E2EBF6] bg-[#F8FBFF] px-3.5 py-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E6F0FF] text-[#2563EB]">
                          <CalendarDays className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium text-[#5B7290] truncate">
                            Minggu Efektif
                          </p>
                          <p className="text-lg font-extrabold text-[#0F2440] leading-tight">
                            {effectiveWeeksSem}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 rounded-xl border border-[#E2EBF6] bg-[#F8FBFF] px-3.5 py-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E6F0FF] text-[#2563EB]">
                          <ListChecks className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium text-[#5B7290] truncate">
                            Presensi Terisi
                          </p>
                          <p className="text-lg font-extrabold text-[#0F2440] leading-tight">
                            {scopedAttendance.length}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 rounded-xl border border-[#E2EBF6] bg-[#F8FBFF] px-3.5 py-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E6F0FF] text-[#2563EB]">
                          <Clock className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium text-[#5B7290] truncate">
                            Jurnal Terisi
                          </p>
                          <p className="text-lg font-extrabold text-[#0F2440] leading-tight">
                            {scopedJournals.length}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Sticky-header Table 1: Tindak Lanjut Remedial / Perlu Bimbingan */}
          <div className="overflow-hidden rounded-2xl border border-[#DCE6F3] bg-white shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F3DEB8] bg-[#FFF8EB] px-5 py-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDE7BA] text-[#D97706]">
                  <AlertTriangle className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-[#0F2440]">
                    Daftar Tindak Lanjut ({isMerdeka ? 'Perlu Bimbingan' : 'Remedial'})
                  </h4>
                  <p className="text-xs text-[#6B5B45] mt-0.5">
                    Siswa dengan nilai akhir di bawah batas ketuntasan kelas.
                  </p>
                </div>
              </div>
              <span
                className={cn(
                  'inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold whitespace-nowrap tabular-nums',
                  remedialRows.length > 0
                    ? 'border-[#F2C97D] bg-[#FDE7BA] text-[#8A4B08]'
                    : 'border-[#86D9B1] bg-[#DCFCE7] text-[#166534]',
                )}
              >
                {remedialRows.length} siswa
              </span>
            </div>
            {remedialRows.length === 0 ? (
              <div className="px-5 py-8 text-center text-sm text-[#5B7290]">
                Seluruh siswa yang telah dinilai sudah mencapai batas ketuntasan.
              </div>
            ) : (
              <div className="max-h-[400px] overflow-auto">
                <table className="w-full min-w-[820px] border-collapse text-sm tabular-nums">
                  <thead className="sticky top-0 z-10 bg-[#F2F6FC] text-xs font-semibold text-[#4F6A8C]">
                    <tr className="border-b border-[#E2EBF6]">
                      <th className="sticky left-0 z-20 bg-[#F2F6FC] px-4 py-3 text-left min-w-[180px]">
                        Nama Siswa
                      </th>
                      <th className="px-3 py-3 text-left">Kelas</th>
                      <th className="px-3 py-3 text-center">Nilai Awal</th>
                      <th className="px-3 py-3 text-center">{settings.labels.ketuntasan}</th>
                      <th className="px-3 py-3 text-left w-36">Status Remedial</th>
                      <th className="px-3 py-3 text-center w-28">Nilai Sesudah</th>
                      <th className="px-3 py-3 text-left min-w-[220px]">Catatan Tindak Lanjut</th>
                      <th className="px-4 py-3 text-right w-32">Bantuan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF2F8]">
                    {remedialRows.map((r) => {
                      const rec = (db.remedialRecords || []).find(
                        (item) =>
                          item.studentId === r.student.id &&
                          item.classId === r.student.classId &&
                          item.semester === semester,
                      );
                      return (
                        <tr key={r.student.id} className="bg-white transition-colors hover:bg-[#F8FBFF]">
                          <td className="sticky left-0 bg-inherit px-4 py-3 font-semibold text-[#0F2440]">
                            {r.student.nama}
                          </td>
                          <td className="px-3 py-3 text-[#334E6F]">{r.cls?.nama || '-'}</td>
                          <td className="px-3 py-3 text-center font-bold text-[#D97706]">{r.finalScore}</td>
                          <td className="px-3 py-3 text-center font-medium text-[#334E6F]">{r.kktp}</td>
                          <td className="px-3 py-2.5">
                            <Select
                              className="min-h-[34px] rounded-lg border-[#D5E1F0] bg-[#F8FBFF] py-1 text-xs font-medium"
                              aria-label={`Status remedial ${r.student.nama}`}
                              value={rec?.status || 'Belum'}
                              onChange={(e) =>
                                upsertRemedialRecord(r.student.id, r.student.classId, r.finalScore, {
                                  status: e.target.value as RemedialRecord['status'],
                                })
                              }
                            >
                              <option value="Belum">Belum</option>
                              <option value="Selesai">Selesai</option>
                              <option value="Pengayaan">Pengayaan</option>
                            </Select>
                          </td>
                          <td className="px-3 py-2.5">
                            <Input
                              type="number"
                              min={0}
                              max={100}
                              placeholder="0–100"
                              className="min-h-[34px] rounded-lg border-[#D5E1F0] bg-[#F8FBFF] py-1 text-xs text-center tabular-nums"
                              aria-label={`Nilai sesudah remedial ${r.student.nama}`}
                              value={rec?.nilaiSesudah ?? ''}
                              onChange={(e) => {
                                const raw = e.target.value.trim();
                                const parsed = raw === '' ? null : Math.max(0, Math.min(100, Number(raw) || 0));
                                upsertRemedialRecord(r.student.id, r.student.classId, r.finalScore, {
                                  nilaiSesudah: parsed,
                                });
                              }}
                            />
                          </td>
                          <td className="px-3 py-2.5">
                            <Input
                              className="min-h-[34px] rounded-lg border-[#D5E1F0] bg-[#F8FBFF] py-1 text-xs"
                              placeholder="Pendampingan TP belum tuntas..."
                              aria-label={`Catatan tindak lanjut ${r.student.nama}`}
                              value={rec?.catatan ?? ''}
                              onChange={(e) =>
                                upsertRemedialRecord(r.student.id, r.student.classId, r.finalScore, {
                                  catatan: e.target.value,
                                })
                              }
                            />
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => handleOpenRemedialAI(r)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#F2C97D] bg-[#FFF4DC] px-3 py-1.5 text-xs font-semibold text-[#9A5B0B] transition-colors hover:bg-[#FDE6B8] whitespace-nowrap"
                            >
                              <Sparkles className="h-3.5 w-3.5 text-[#D97706]" />
                              Saran AI
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Sticky-header Table 2: Siswa Perlu Perhatian Kehadiran */}
          <div className="overflow-hidden rounded-2xl border border-[#DCE6F3] bg-white shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DFE2FA] bg-[#F4F5FF] px-5 py-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E0E4FE] text-[#4F46E5]">
                  <ClipboardList className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-[#0F2440]">
                    Siswa Perlu Perhatian Kehadiran (&lt; 85% atau Alpa ≥ 3)
                  </h4>
                  <p className="text-xs text-[#5B7290] mt-0.5">
                    Dipantau otomatis dari catatan presensi pada rentang bulan terpilih.
                  </p>
                </div>
              </div>
              <span
                className={cn(
                  'inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold whitespace-nowrap tabular-nums',
                  attendanceAlertRows.length > 0
                    ? 'border-[#C7D2FE] bg-[#E0E7FF] text-[#4338CA]'
                    : 'border-[#86D9B1] bg-[#DCFCE7] text-[#166534]',
                )}
              >
                {attendanceAlertRows.length} Siswa
              </span>
            </div>
            {attendanceAlertRows.length === 0 ? (
              <div className="px-5 py-8 text-center text-sm text-[#5B7290]">
                Tidak ada siswa di bawah ambang perhatian kehadiran pada periode ini.
              </div>
            ) : (
              <div className="max-h-[360px] overflow-auto">
                <table className="w-full min-w-[640px] border-collapse text-sm tabular-nums">
                  <thead className="sticky top-0 z-10 bg-[#F2F6FC] text-xs font-semibold text-[#4F6A8C]">
                    <tr className="border-b border-[#E2EBF6]">
                      <th className="sticky left-0 z-20 bg-[#F2F6FC] px-4 py-3 text-left min-w-[200px]">
                        Nama Siswa
                      </th>
                      <th className="px-3 py-3 text-left">Kelas</th>
                      <th className="px-3 py-3 text-center">H</th>
                      <th className="px-3 py-3 text-center">S</th>
                      <th className="px-3 py-3 text-center">I</th>
                      <th className="px-3 py-3 text-center">A</th>
                      <th className="px-4 py-3 text-right">% Hadir</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF2F8]">
                    {attendanceAlertRows.map((r) => (
                      <tr key={r.student.id} className="bg-white transition-colors hover:bg-[#F8FBFF]">
                        <td className="sticky left-0 bg-inherit px-4 py-3 font-semibold text-[#0F2440]">
                          {r.student.nama}
                        </td>
                        <td className="px-3 py-3 text-[#334E6F]">{r.cls?.nama || '-'}</td>
                        <td className="px-3 py-3 text-center font-medium text-[#0E5A36]">{r.attCounts.H}</td>
                        <td className="px-3 py-3 text-center font-medium text-[#8A4B08]">{r.attCounts.S}</td>
                        <td className="px-3 py-3 text-center font-medium text-[#8A4B08]">{r.attCounts.I}</td>
                        <td className="px-3 py-3 text-center font-bold text-[#B91C1C]">{r.attCounts.A}</td>
                        <td className="px-4 py-3 text-right">
                          <span className="inline-flex items-center rounded-full border border-[#FECACA] bg-[#FEE2E2] px-3 py-0.5 text-xs font-bold text-[#B91C1C]">
                            {r.attPct}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* SUB-TAB 3: BUNDEL SUPERVISI */}
      {activeTab === 'bundel' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_390px] xl:grid-cols-[minmax(0,1fr)_410px]">
          <div className="space-y-4">
            <div className="overflow-hidden rounded-2xl border border-[#DCE6F3] bg-white shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E6EEF8] px-5 py-4 sm:items-center">
                <div className="flex items-start gap-3 min-w-0">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#2563EB] text-white shadow-xs">
                    <Check className="h-4 w-4 stroke-[2.75]" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[#0F2440]">Pilih Isi Bundel Supervisi</h3>
                    <p className="text-xs text-[#5B7290] mt-0.5">
                      Centang dokumen yang ingin digabungkan menjadi satu berkas arsip Excel multi-sheet atau PDF siap cetak.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setBundleSel({
                        jadwal: true,
                        protaPromes: true,
                        presensiJurnal: true,
                        nilaiRapor: true,
                        analisis: true,
                        soal: true,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD8EA] bg-white px-3.5 py-2 text-xs font-semibold text-[#1E3A5F] shadow-xs transition-colors hover:border-[#93B8EA] hover:bg-[#EFF6FF] whitespace-nowrap"
                  >
                    <ListChecks className="h-3.5 w-3.5 text-[#2563EB]" />
                    Pilih Semua
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next: BundleSelection = {
                        jadwal: db.schedules.length > 0,
                        protaPromes: scopedObjectives.length > 0,
                        presensiJurnal: scopedJournals.length + scopedAttendance.length > 0,
                        nilaiRapor: summary.dinilai > 0,
                        analisis: summary.totalSiswa > 0,
                        soal: scopedQuestions.length > 0,
                      };
                      setBundleSel(next);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD8EA] bg-white px-3.5 py-2 text-xs font-semibold text-[#1E3A5F] shadow-xs transition-colors hover:border-[#93B8EA] hover:bg-[#EFF6FF] whitespace-nowrap"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#2563EB]" />
                    Hanya Lengkap
                  </button>
                </div>
              </div>

              <div className="divide-y divide-[#EDF2F8]">
                {bundleItems.map((item) => {
                  const checked = bundleSel[item.key];
                  const iconMap: Record<keyof BundleSelection, React.ReactNode> = {
                    jadwal: <BookOpen className="h-5 w-5" />,
                    protaPromes: <FileText className="h-5 w-5" />,
                    presensiJurnal: <ClipboardCheck className="h-5 w-5" />,
                    nilaiRapor: <BarChart3 className="h-5 w-5" />,
                    analisis: <TrendingUp className="h-5 w-5" />,
                    soal: <Star className="h-5 w-5" />,
                  };
                  return (
                    <label
                      key={item.key}
                      className={cn(
                        'flex items-center justify-between gap-3 px-5 py-3.5 cursor-pointer transition-colors hover:bg-[#F6FAFF]',
                        !checked && 'opacity-70',
                      )}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setBundleSel((prev) => ({ ...prev, [item.key]: e.target.checked }))
                          }
                          className="h-4.5 w-4.5 shrink-0 rounded-md border-[#94B2D8] accent-[#2563EB] cursor-pointer"
                        />
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDF4FF] text-[#2563EB]">
                          {iconMap[item.key]}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#0F2440]">{item.label}</p>
                          <p className="text-xs text-[#5B7290] mt-0.5">{item.description}</p>
                        </div>
                      </div>
                      <span
                        className={cn(
                          'inline-flex shrink-0 items-center rounded-full border px-3 py-1 text-[11px] font-semibold whitespace-nowrap tabular-nums',
                          item.count > 0
                            ? 'border-[#BBF7D0] bg-[#DCFCE7] text-[#166534]'
                            : 'border-[#E2E8F0] bg-[#F1F5F9] text-[#64748B]',
                        )}
                      >
                        {item.count > 0 ? `${item.count} ${item.unit}` : 'Kosong'}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                disabled={selectedBundleCount === 0}
                onClick={() => {
                  exportSupervisionBundleXlsx(db, selectedClass, bundleSel);
                  notify('Bundel supervisi Excel multi-sheet diunduh.', 'success');
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-[#8CB9F5] bg-white px-5 py-2.5 text-sm font-semibold text-[#1E3A5F] shadow-xs transition-colors hover:border-[#2563EB] hover:bg-[#EFF6FF] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
              >
                <FileSpreadsheet className="h-4 w-4 text-[#2563EB]" />
                Unduh Excel Multi-Sheet (.xlsx)
              </button>
              <button
                type="button"
                disabled={selectedBundleCount === 0}
                onClick={() => {
                  exportSupervisionBundlePdf(db, selectedClass, bundleSel, printOpts);
                  notify('Dialog cetak PDF bundel supervisi dibuka.', 'info');
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-6 py-2.5 text-sm font-semibold text-white shadow-[0_6px_16px_rgba(37,99,235,0.28)] transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
              >
                <Printer className="h-4 w-4" />
                Cetak Bundel Lengkap (PDF)
              </button>
            </div>
          </div>

          {/* Live Serif Cover & TOC Preview */}
          <div className="h-fit rounded-2xl border border-[#DCE6F3] bg-white p-4 shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
            <div className="flex items-center gap-2 px-1 pb-3">
              <Eye className="h-4 w-4 text-[#2563EB]" />
              <h4 className="text-sm font-bold text-[#0F2440]">Pratinjau Sampul &amp; Daftar Isi</h4>
            </div>

            <div className="rounded-xl border border-[#E7E3D7] bg-[#FDFCF8] p-5 font-document text-[#0F2440] shadow-[0_2px_8px_rgba(15,41,74,0.04)]">
              <div className="border-b border-[#E5EAF2] pb-4 text-center">
                <p className="text-[14.5px] font-bold leading-snug tracking-tight">
                  BUKU ADMINISTRASI &amp; SUPERVISI GURU MATA PELAJARAN
                </p>
                <p className="mt-1.5 text-[12px] text-[#243D5C]">
                  {selectedClass ? `Kelas ${selectedClass.nama} — ${selectedClass.mapel}` : 'Seluruh Kelas Diampu'}
                </p>
                <p className="mt-0.5 text-[11px] text-[#5B7290] tabular-nums">
                  TA {settings.profile.tahunAjaran} · Semester {semester}
                </p>
              </div>

              <div className="space-y-1.5 border-b border-[#E5EAF2] py-4 text-[11.5px]">
                <div className="flex justify-between gap-2">
                  <span className="text-[#4F6A8C]">Sekolah</span>
                  <span className="text-right font-semibold">{settings.profile.namaSekolah || '-'}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#4F6A8C]">Guru</span>
                  <span className="text-right font-semibold">{settings.profile.namaGuru || '-'}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#4F6A8C]">NIP / NUPTK</span>
                  <span className="text-right tabular-nums">{settings.profile.nipGuru || '-'}</span>
                </div>
              </div>

              <div className="pt-4">
                <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wide text-[#0F2440]">
                  Daftar Isi ({selectedBundleCount} bagian)
                </p>
                {selectedBundleCount === 0 ? (
                  <p className="text-xs italic text-[#5B7290]">Belum ada bagian yang dipilih.</p>
                ) : (
                  <ol className="space-y-1.5 text-[11.5px] tabular-nums">
                    {bundleItems
                      .filter((i) => bundleSel[i.key])
                      .map((i, idx) => (
                        <li key={i.key} className="flex items-start justify-between gap-2">
                          <span className="text-[#1E3A5F]">
                            {idx + 1}. {i.label}
                          </span>
                          <span
                            className={cn(
                              'shrink-0 font-bold',
                              i.count > 0 ? 'text-[#2563EB]' : 'text-[#94A3B8]',
                            )}
                          >
                            {i.count > 0 ? '✓' : '—'}
                          </span>
                        </li>
                      ))}
                  </ol>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Official Serif Preview Drawer */}
      <Drawer
        open={previewKey !== null}
        onClose={() => setPreviewKey(null)}
        title="Pratinjau Dokumen Resmi"
        subtitle={`Kertas ${paperSize === 'F4' ? 'F4 / Folio' : 'A4'} · Kop Surat ${includeKop ? 'Aktif' : 'Nonaktif'} · Tanda Tangan ${includeSignature ? 'Aktif' : 'Nonaktif'}`}
        widthClass="max-w-3xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPreviewKey(null)}>
              Tutup
            </Button>
            <Button variant="primary" onClick={handlePrintFromPreview}>
              <Printer className="h-4 w-4" /> Cetak / Simpan PDF
            </Button>
          </>
        }
      >
        {previewKey ? renderPreviewContent(previewKey) : null}
      </Drawer>

      {/* AI Remedial Recommendation Drawer */}
      <Drawer
        open={remedialAiTarget !== null}
        onClose={() => {
          setRemedialAiTarget(null);
          setRemedialAiPlan(null);
        }}
        title={isMerdeka ? 'Saran Pendampingan AI' : 'Saran Remedial AI'}
        subtitle={remedialAiTarget ? `${remedialAiTarget.studentName} · Nama siswa tidak dikirim ke penyedia AI` : undefined}
        widthClass="max-w-xl"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setRemedialAiTarget(null);
                setRemedialAiPlan(null);
              }}
            >
              Tutup
            </Button>
            <Button
              variant="primary"
              disabled={!remedialAiTarget || !remedialAiPlan?.catatanSingkat}
              onClick={() => {
                if (!remedialAiTarget || !remedialAiPlan) return;
                upsertRemedialRecord(
                  remedialAiTarget.studentId,
                  remedialAiTarget.classId,
                  remedialAiTarget.initialScore,
                  { catatan: remedialAiPlan.catatanSingkat },
                );
                notify(`Catatan tindak lanjut ${remedialAiTarget.studentName} diisi.`, 'success');
                setRemedialAiTarget(null);
                setRemedialAiPlan(null);
              }}
            >
              Pakai ke Catatan Tindak Lanjut
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {remedialAiTarget ? (
            <div className="rounded-lg border border-[#BFD2EA] bg-[#DCE7F5] p-3 text-xs text-[#243D5C]">
              <p className="font-semibold text-[#0F2440] mb-1">Fokus {settings.labels.tujuan} yang perlu dikuatkan:</p>
              <ul className="list-disc pl-4 space-y-0.5">
                {remedialAiTarget.tpLemah.map((t, idx) => (
                  <li key={idx}>{t}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {remedialAiBusy ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-[#334E6F]">
              <Loader2 className="h-4 w-4 animate-spin text-[#D97706]" />
              Menyusun strategi &amp; latihan penguatan...
            </div>
          ) : remedialAiPlan ? (
            <div className="space-y-3 text-xs text-[#243D5C]">
              <Card className="p-4 space-y-1">
                <p className="font-semibold text-[#0F2440]">Ringkasan Materi Inti</p>
                <p className="leading-relaxed">{remedialAiPlan.ringkasanMateri}</p>
              </Card>
              <Card className="p-4 space-y-1">
                <p className="font-semibold text-[#0F2440]">Strategi Pendampingan</p>
                <p className="leading-relaxed">{remedialAiPlan.strategiPendampingan}</p>
              </Card>
              <Card className="p-4 space-y-2">
                <p className="font-semibold text-[#0F2440]">3 Latihan / Aktivitas Penguatan</p>
                <ol className="list-decimal pl-4 space-y-1.5 leading-relaxed">
                  {remedialAiPlan.latihanPenguatan.map((lat, i) => (
                    <li key={i}>{lat}</li>
                  ))}
                </ol>
              </Card>
              <Card className="border-[#EAB85D] bg-[#FCEFD2] p-4 space-y-1">
                <p className="font-semibold text-[#8A4B08]">Draf Catatan Tindak Lanjut</p>
                <p className="leading-relaxed text-[#243D5C]">{remedialAiPlan.catatanSingkat}</p>
              </Card>
            </div>
          ) : (
            <div className="py-6 text-center text-xs text-[#4F6A8C]">
              {settings.ai.apiKey.trim()
                ? 'Saran belum tersedia. Tutup lalu klik Saran AI kembali.'
                : 'Atur API key AI di Pengaturan → AI (BYOK) agar saran remedial dapat disusun otomatis.'}
            </div>
          )}
        </div>
      </Drawer>
    </div>
  );
};
