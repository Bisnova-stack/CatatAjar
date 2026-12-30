import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  Loader2,
  Printer,
  Sparkles,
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
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium text-[#4F6A8C]">Administrasi Siap Cetak &amp; Supervisi</p>
          <h2 className="text-xl font-semibold tracking-tight text-[#0F2440] mt-0.5">
            Laporan &amp; Cetak
          </h2>
          <p className="text-sm text-[#4F6A8C] mt-1">
            Seluruh dokumen ditarik otomatis dari kelas, perangkat ajar, KBM, dan nilai Anda.
          </p>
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
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Cakupan Kelas">
            <Select value={selectedClassId} onChange={(e) => setSelectedClassId(e.target.value)}>
              <option value="all">Semua Kelas ({db.classes.length})</option>
              {db.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nama} — {c.mapel}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Semester">
            <Select
              value={semester}
              onChange={(e) => handleSemesterChange(e.target.value as 'Ganjil' | 'Genap')}
            >
              <option value="Ganjil">Semester Ganjil (Jul–Des)</option>
              <option value="Genap">Semester Genap (Jan–Jun)</option>
            </Select>
          </Field>

          <Field label="Rentang Bulan (Presensi & Jurnal)">
            <Select value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)}>
              <option value="all">Semua Bulan ({semester})</option>
              {semesterMonths.map((m) => (
                <option key={m} value={String(m)}>
                  {FULL_MONTH_NAMES[m]}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Tahun Ajaran">
            <div className="flex min-h-[40px] items-center justify-between rounded-lg border border-[#BFD2EA] bg-[#DCE7F5] px-3 text-sm font-medium text-[#0F2440] tabular-nums">
              <span>{settings.profile.tahunAjaran}</span>
              <StatusBadge tone="slate">Aktif</StatusBadge>
            </div>
          </Field>
        </div>
      </Card>

      {/* SUB-TAB 1: PUSAT DOKUMEN & CETAK */}
      {activeTab === 'dokumen' ? (
        <div className="space-y-5">
          {/* Non-blocking readiness checklist */}
          {readinessIssues.length > 0 ? (
            <div className="rounded-xl border border-[#F2CA7E] bg-[#FDECC8]/45 px-4 py-3.5">
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-4 w-4 text-[#8A4B08] shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div>
                    <p className="text-sm font-semibold text-[#8A4B08]">
                      Ceklis Kesiapan Sebelum Cetak ({readinessIssues.length} catatan)
                    </p>
                    <p className="text-xs text-[#8A4B08]/85 mt-0.5">
                      Anda tetap dapat mencetak dokumen sekarang, atau lengkapi beberapa detail berikut agar hasil lebih rapi.
                    </p>
                  </div>
                  <ul className="space-y-1.5">
                    {readinessIssues.map((it) => (
                      <li
                        key={it.label}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#78350F]"
                      >
                        <span>• {it.label}</span>
                        <button
                          type="button"
                          onClick={() => onNavigate(it.route, it.tab ? { tab: it.tab } : undefined)}
                          className="font-semibold underline underline-offset-2 hover:text-[#0F2440]"
                        >
                          {it.actionLabel}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 rounded-xl border border-[#86D9B1] bg-[#D1F2E1]/50 px-4 py-3 text-sm text-[#0E5A36]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Profil sekolah, tanda tangan, jurnal, dan data nilai sudah lengkap dan siap cetak.</span>
            </div>
          )}

          {/* Print Layout Strip */}
          <Card className="p-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:w-[440px]">
                <Field label="Ukuran Kertas PDF">
                  <Select value={paperSize} onChange={(e) => setPaperSize(e.target.value as 'A4' | 'F4')}>
                    <option value="A4">A4 (210 × 297 mm)</option>
                    <option value="F4">F4 / Folio (215 × 330 mm)</option>
                  </Select>
                </Field>
                <Field label="Tanggal Pengesahan / Cetak">
                  <Input type="date" value={printDate} onChange={(e) => setPrintDate(e.target.value)} />
                </Field>
              </div>
              <div className="flex flex-wrap items-center gap-5 pb-2">
                <label className="inline-flex items-center gap-2 text-sm text-[#0F2440] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeKop}
                    onChange={(e) => setIncludeKop(e.target.checked)}
                    className="h-4 w-4 rounded border-[#94B2D8] accent-[#1D4ED8]"
                  />
                  <span>Tampilkan Kop Surat</span>
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-[#0F2440] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSignature}
                    onChange={(e) => setIncludeSignature(e.target.checked)}
                    className="h-4 w-4 rounded border-[#94B2D8] accent-[#1D4ED8]"
                  />
                  <span>Tanda Tangan Kepsek &amp; Guru</span>
                </label>
              </div>
            </div>
          </Card>

          {/* Grouped Document Catalog */}
          <div className="space-y-5">
            {/* Group 1: Perencanaan */}
            <section className="space-y-2.5">
              <div className="flex items-center gap-2 px-0.5">
                <BookOpen className="h-4 w-4 text-[#1D4ED8]" />
                <h3 className="text-sm font-semibold text-[#0F2440]">Perencanaan Pembelajaran</h3>
              </div>
              <Card className="divide-y divide-[#BFD2EA]">
                {/* Jadwal */}
                <div className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-medium text-[#0F2440]">Jadwal Mengajar &amp; Kalender Akademik</p>
                      <StatusBadge tone={db.schedules.length > 0 ? 'emerald' : 'slate'}>
                        {db.schedules.length} slot · {db.calendar.length} agenda
                      </StatusBadge>
                    </div>
                    <p className="text-xs text-[#4F6A8C] mt-0.5">
                      Daftar jadwal mingguan guru lengkap dengan rincian agenda kalender pendidikan.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button size="sm" variant="ghost" onClick={() => setPreviewKey('jadwal')}>
                      <Eye className="h-3.5 w-3.5" /> Pratinjau
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        exportScheduleXlsx(db.schedules, db.classes, db.calendar, settings);
                        notify('Excel jadwal & kalender diunduh.', 'success');
                      }}
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        exportSchedulePdf(db.schedules, db.classes, db.calendar, settings, printOpts);
                        notify('Dialog cetak PDF jadwal dibuka.', 'info');
                      }}
                    >
                      <Printer className="h-3.5 w-3.5" /> PDF
                    </Button>
                  </div>
                </div>

                {/* Prota & Promes */}
                <div className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-medium text-[#0F2440]">
                        {settings.labels.prota} &amp; {settings.labels.promes} ({settings.labels.alur})
                      </p>
                      <StatusBadge tone={scopedObjectives.length > 0 ? 'emerald' : 'amber'}>
                        {scopedObjectives.length} {settings.labels.tujuan}
                      </StatusBadge>
                    </div>
                    <p className="text-xs text-[#4F6A8C] mt-0.5">
                      Distribusi alokasi JP tahunan serta matriks minggu efektif semester {semester}.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button size="sm" variant="ghost" onClick={() => setPreviewKey('prota_promes')}>
                      <Eye className="h-3.5 w-3.5" /> Pratinjau
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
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
                    >
                      <FileText className="h-3.5 w-3.5" /> Word
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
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
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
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
                    >
                      <Printer className="h-3.5 w-3.5" /> PDF
                    </Button>
                  </div>
                </div>

                {/* Modul Ajar */}
                <div className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-medium text-[#0F2440]">{settings.labels.modulAjar}</p>
                      <StatusBadge tone={scopedPlans.length > 0 ? 'emerald' : 'slate'}>
                        {scopedPlans.length} dokumen
                      </StatusBadge>
                    </div>
                    {scopedPlans.length > 0 ? (
                      <div className="max-w-md">
                        <Select
                          value={activePlan?.id || ''}
                          onChange={(e) => setSelectedPlanId(e.target.value)}
                          aria-label={`Pilih ${settings.labels.modulAjar}`}
                        >
                          {scopedPlans.map((pl) => (
                            <option key={pl.id} value={pl.id}>
                              {pl.judul} (Pert. {pl.pertemuanKe} · {pl.durasiJP} JP)
                            </option>
                          ))}
                        </Select>
                      </div>
                    ) : (
                      <p className="text-xs text-[#4F6A8C]">
                        Belum ada {settings.labels.modulAjar} pada filter kelas ini.
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={!activePlan}
                      onClick={() => setPreviewKey('modul_ajar')}
                    >
                      <Eye className="h-3.5 w-3.5" /> Pratinjau
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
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
                    >
                      <FileText className="h-3.5 w-3.5" /> Word
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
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
                    >
                      <Printer className="h-3.5 w-3.5" /> PDF
                    </Button>
                  </div>
                </div>
              </Card>
            </section>

            {/* Group 2: Pelaksanaan KBM */}
            <section className="space-y-2.5">
              <div className="flex items-center gap-2 px-0.5">
                <CalendarDays className="h-4 w-4 text-[#1D4ED8]" />
                <h3 className="text-sm font-semibold text-[#0F2440]">Pelaksanaan KBM</h3>
              </div>
              <Card>
                <div className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-medium text-[#0F2440]">Rekap Presensi &amp; Jurnal Mengajar</p>
                      <StatusBadge tone={scopedAttendance.length + scopedJournals.length > 0 ? 'emerald' : 'amber'}>
                        {scopedAttendance.length} presensi · {scopedJournals.length} jurnal
                      </StatusBadge>
                    </div>
                    <p className="text-xs text-[#4F6A8C] mt-0.5">
                      Rekap H/S/I/A per siswa serta daftar kegiatan, kendala, dan refleksi mengajar sesuai filter bulan.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button size="sm" variant="ghost" onClick={() => setPreviewKey('presensi_jurnal')}>
                      <Eye className="h-3.5 w-3.5" /> Pratinjau
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const cls = requireClassOrNotify();
                        if (!cls) return;
                        exportAttendanceAndJournalXlsx(cls, scopedStudents, scopedAttendance, scopedJournals, db.objectives);
                        notify('Excel rekap presensi & jurnal diunduh.', 'success');
                      }}
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const cls = requireClassOrNotify();
                        if (!cls) return;
                        exportAttendanceAndJournalPdf(cls, scopedStudents, scopedAttendance, scopedJournals, settings, printOpts);
                        notify('Dialog cetak PDF presensi & jurnal dibuka.', 'info');
                      }}
                    >
                      <Printer className="h-3.5 w-3.5" /> PDF
                    </Button>
                  </div>
                </div>
              </Card>
            </section>

            {/* Group 3: Asesmen & Nilai */}
            <section className="space-y-2.5">
              <div className="flex items-center gap-2 px-0.5">
                <ClipboardCheck className="h-4 w-4 text-[#1D4ED8]" />
                <h3 className="text-sm font-semibold text-[#0F2440]">Asesmen &amp; Nilai</h3>
              </div>
              <Card className="divide-y divide-[#BFD2EA]">
                <div className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-medium text-[#0F2440]">Leger Nilai &amp; Deskripsi Rapor</p>
                      <StatusBadge tone={summary.dinilai > 0 ? 'emerald' : 'amber'}>
                        {summary.dinilai}/{summary.totalSiswa} dinilai
                      </StatusBadge>
                    </div>
                    <p className="text-xs text-[#4F6A8C] mt-0.5">
                      Format nilai bulat 0–100, {isMerdeka ? 'kategori capaian deskriptif' : 'predikat A–D'}, dan deskripsi e-Rapor.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button size="sm" variant="ghost" onClick={() => setPreviewKey('leger_nilai')}>
                      <Eye className="h-3.5 w-3.5" /> Pratinjau
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const cls = requireClassOrNotify();
                        if (!cls) return;
                        const semObjs = getParallelObjectivesForClass(db.objectives, db.classes, cls, semester);
                        exportGradesXlsx(cls, scopedStudents, scopedGrades, settings, semObjs);
                        notify('Excel leger nilai diunduh.', 'success');
                      }}
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const cls = requireClassOrNotify();
                        if (!cls) return;
                        const semObjs = getParallelObjectivesForClass(db.objectives, db.classes, cls, semester);
                        exportGradesPdf(cls, scopedStudents, scopedGrades, settings, printOpts, semObjs);
                        notify('Dialog cetak PDF leger nilai dibuka.', 'info');
                      }}
                    >
                      <Printer className="h-3.5 w-3.5" /> PDF
                    </Button>
                  </div>
                </div>

                <div className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-medium text-[#0F2440]">Kisi-Kisi, Naskah Soal &amp; Kunci Jawaban</p>
                      <StatusBadge tone={scopedQuestions.length > 0 ? 'emerald' : 'slate'}>
                        {scopedQuestions.length} butir
                      </StatusBadge>
                    </div>
                    <p className="text-xs text-[#4F6A8C] mt-0.5">
                      Dokumen Word terstruktur lengkap dengan total skor dan pemisahan halaman otomatis.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button size="sm" variant="ghost" onClick={() => setPreviewKey('bank_soal')}>
                      <Eye className="h-3.5 w-3.5" /> Pratinjau
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={scopedQuestions.length === 0}
                      onClick={() => {
                        const cls = requireClassOrNotify();
                        if (!cls) return;
                        void exportQuestionsDocx(scopedQuestions, cls, db.objectives, settings, true, printOpts);
                        notify('Berkas Word kisi-kisi & bank soal sedang diunduh.', 'success');
                      }}
                    >
                      <FileText className="h-3.5 w-3.5" /> Word
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={scopedQuestions.length === 0}
                      onClick={() => {
                        const cls = requireClassOrNotify();
                        if (!cls) return;
                        exportQuestionsPdf(scopedQuestions, cls, db.objectives, settings, true, printOpts);
                        notify('Dialog cetak PDF kisi-kisi & bank soal dibuka.', 'info');
                      }}
                    >
                      <Printer className="h-3.5 w-3.5" /> PDF
                    </Button>
                  </div>
                </div>
              </Card>
            </section>

            {/* Group 4: Blanko Siap Cetak */}
            <section className="space-y-2.5">
              <div className="flex items-center gap-2 px-0.5">
                <ClipboardList className="h-4 w-4 text-[#1D4ED8]" />
                <h3 className="text-sm font-semibold text-[#0F2440]">Blanko Siap Cetak (Manual)</h3>
              </div>
              <Card className="divide-y divide-[#BFD2EA]">
                <div className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0F2440]">Blanko Daftar Hadir Kosong (12 Pertemuan)</p>
                    <p className="text-xs text-[#4F6A8C] mt-0.5">
                      Format lanskap berisi daftar nama siswa siap isi tangan untuk cadangan di kelas.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button size="sm" variant="ghost" onClick={() => setPreviewKey('blanko_absensi')}>
                      <Eye className="h-3.5 w-3.5" /> Pratinjau
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const cls = requireClassOrNotify();
                        if (!cls) return;
                        exportBlankFormsPdf('absensi', cls, scopedStudents, settings, printOpts);
                        notify('Dialog cetak PDF blanko hadir dibuka.', 'info');
                      }}
                    >
                      <Printer className="h-3.5 w-3.5" /> PDF
                    </Button>
                  </div>
                </div>

                <div className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0F2440]">Blanko Daftar Nilai Kosong</p>
                    <p className="text-xs text-[#4F6A8C] mt-0.5">
                      Kolom Tugas, Praktik, {settings.labels.ulanganHarian}, Sumatif, dan Nilai Rapor siap cetak.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button size="sm" variant="ghost" onClick={() => setPreviewKey('blanko_nilai')}>
                      <Eye className="h-3.5 w-3.5" /> Pratinjau
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const cls = requireClassOrNotify();
                        if (!cls) return;
                        exportBlankFormsPdf('nilai', cls, scopedStudents, settings, printOpts);
                        notify('Dialog cetak PDF blanko nilai dibuka.', 'info');
                      }}
                    >
                      <Printer className="h-3.5 w-3.5" /> PDF
                    </Button>
                  </div>
                </div>
              </Card>
            </section>
          </div>
        </div>
      ) : null}

      {/* SUB-TAB 2: ANALISIS & REKAPITULASI */}
      {activeTab === 'analisis' ? (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#0F2440]">Ringkasan Hasil Belajar &amp; Keterlaksanaan KBM</h3>
              <p className="text-xs text-[#4F6A8C] mt-0.5">
                {selectedClass
                  ? `Kelas ${selectedClass.nama} · ${selectedClass.mapel} · ${settings.labels.ketuntasan}: ${selectedClass.kktpOverride ?? settings.kktp}`
                  : `Gabungan ${db.classes.length} kelas · ${settings.labels.ketuntasan} acuan: ${settings.kktp}`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="ai"
                disabled={analysisAiBusy || summary.totalSiswa === 0}
                onClick={handleGenerateClassAnalysisAI}
              >
                {analysisAiBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                Buat Analisis AI
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  const cls = requireClassOrNotify();
                  if (!cls) return;
                  exportMasteryAnalysisXlsx(cls, scopedStudents, scopedGrades, scopedAttendance, settings);
                  notify('Excel analisis ketuntasan diunduh.', 'success');
                }}
              >
                <Download className="h-3.5 w-3.5" /> Ekspor Excel
              </Button>
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  const cls = requireClassOrNotify();
                  if (!cls) return;
                  exportMasteryAnalysisPdf(cls, scopedStudents, scopedGrades, scopedAttendance, settings, printOpts);
                  notify('Dialog cetak PDF analisis dibuka.', 'info');
                }}
              >
                <Printer className="h-3.5 w-3.5" /> Cetak PDF
              </Button>
            </div>
          </div>

          {analysisAi ? (
            <Card className="border-[#EAB85D] bg-[#FCEFD2] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h4 className="text-sm font-bold text-[#8A4B08] flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4" />
                    Narasi Analisis Ketuntasan Kelas (Siap Supervisi)
                  </h4>
                  <p className="text-[11px] text-[#8A4B08]/90 mt-0.5">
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
                <div className="rounded-lg border border-[#F2CA7E] bg-[#F2F6FC] p-3">
                  <p className="font-semibold text-[#0F2440] mb-1">Ringkasan Umum</p>
                  <p className="leading-relaxed">{analysisAi.ringkasan || '—'}</p>
                </div>
                <div className="rounded-lg border border-[#F2CA7E] bg-[#F2F6FC] p-3">
                  <p className="font-semibold text-[#0F2440] mb-1">Kekuatan Utama</p>
                  <p className="leading-relaxed">{analysisAi.kekuatan || '—'}</p>
                </div>
                <div className="rounded-lg border border-[#F2CA7E] bg-[#F2F6FC] p-3">
                  <p className="font-semibold text-[#0F2440] mb-1">Area yang Perlu Dikuatkan</p>
                  <p className="leading-relaxed">{analysisAi.areaPerbaikan || '—'}</p>
                </div>
                <div className="rounded-lg border border-[#F2CA7E] bg-[#F2F6FC] p-3">
                  <p className="font-semibold text-[#0F2440] mb-1">Rekomendasi Tindak Lanjut</p>
                  <p className="leading-relaxed">{analysisAi.rekomendasi || '—'}</p>
                </div>
              </div>
            </Card>
          ) : null}

          {/* 4 KPI Cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card className="p-4">
              <div className="flex items-start justify-between">
                <span className="text-xs font-medium text-[#4F6A8C]">Total Siswa</span>
                <Users className="h-4 w-4 text-[#1D4ED8]" />
              </div>
              <p className="mt-2 text-2xl font-semibold text-[#0F2440] tabular-nums">{summary.totalSiswa}</p>
              <p className="text-xs text-[#4F6A8C] mt-1 tabular-nums">{summary.dinilai} sudah dinilai</p>
            </Card>
            <Card className="p-4">
              <div className="flex items-start justify-between">
                <span className="text-xs font-medium text-[#4F6A8C]">Rata-rata Rapor</span>
                <BarChart3 className="h-4 w-4 text-[#1D4ED8]" />
              </div>
              <p className="mt-2 text-2xl font-semibold text-[#0F2440] tabular-nums">{summary.avg ?? '-'}</p>
              <p className="text-xs text-[#4F6A8C] mt-1">
                {isMerdeka ? 'Skala bulat 0–100' : `Acuan ${settings.labels.ketuntasan} ${settings.kktp}`}
              </p>
            </Card>
            <Card className="p-4">
              <div className="flex items-start justify-between">
                <span className="text-xs font-medium text-[#4F6A8C]">Tertinggi / Terendah</span>
                <CheckCircle2 className="h-4 w-4 text-[#1D4ED8]" />
              </div>
              <p className="mt-2 text-2xl font-semibold text-[#0F2440] tabular-nums">
                {summary.high ?? '-'} <span className="text-base font-normal text-[#647E9E]">/</span> {summary.low ?? '-'}
              </p>
              <p className="text-xs text-[#4F6A8C] mt-1">Rentang capaian kelas</p>
            </Card>
            <Card className="p-4">
              <div className="flex items-start justify-between">
                <span className="text-xs font-medium text-[#4F6A8C]">% Ketuntasan</span>
                <ClipboardCheck className="h-4 w-4 text-[#1D4ED8]" />
              </div>
              <p className="mt-2 text-2xl font-semibold text-[#0F2440] tabular-nums">
                {summary.dinilai > 0 ? `${summary.tuntasPct}%` : '-'}
              </p>
              <p className="text-xs text-[#4F6A8C] mt-1 tabular-nums">
                {summary.tuntasTotal} tuntas · {summary.remedial} tindak lanjut
              </p>
            </Card>
          </div>

          {/* Distribution & KBM realization */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card className="p-5 space-y-4">
              <div>
                <h4 className="text-sm font-semibold text-[#0F2440]">Distribusi Ketuntasan Belajar</h4>
                <p className="text-xs text-[#4F6A8C] mt-0.5">
                  Proporsi capaian siswa berdasarkan batas {settings.labels.ketuntasan}.
                </p>
              </div>
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#D3E1F4]">
                {summary.totalSiswa > 0 ? (
                  <>
                    <div
                      style={{ width: `${(summary.pengayaan / summary.totalSiswa) * 100}%` }}
                      className="bg-[#1D4ED8]"
                      title={`Pengayaan: ${summary.pengayaan}`}
                    />
                    <div
                      style={{ width: `${(summary.tuntasOnly / summary.totalSiswa) * 100}%` }}
                      className="bg-[#22C55E]"
                      title={`Tuntas: ${summary.tuntasOnly}`}
                    />
                    <div
                      style={{ width: `${(summary.remedial / summary.totalSiswa) * 100}%` }}
                      className="bg-[#F59E0B]"
                      title={`${isMerdeka ? 'Perlu Bimbingan' : 'Remedial'}: ${summary.remedial}`}
                    />
                  </>
                ) : null}
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
                <div className="flex items-center justify-between rounded-lg border border-[#BFD2EA] px-3 py-2">
                  <span className="flex items-center gap-2 text-[#243D5C]">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#1D4ED8]" /> Pengayaan
                  </span>
                  <span className="font-semibold text-[#0F2440]">{summary.pengayaan}</span>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-[#BFD2EA] px-3 py-2">
                  <span className="flex items-center gap-2 text-[#243D5C]">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#22C55E]" /> Tuntas
                  </span>
                  <span className="font-semibold text-[#0F2440]">{summary.tuntasOnly}</span>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-[#BFD2EA] px-3 py-2">
                  <span className="flex items-center gap-2 text-[#243D5C]">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" />{' '}
                    {isMerdeka ? 'Perlu Bimbingan' : 'Remedial'}
                  </span>
                  <span className="font-semibold text-[#0F2440]">{summary.remedial}</span>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-[#BFD2EA] px-3 py-2">
                  <span className="flex items-center gap-2 text-[#243D5C]">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#94B2D8]" /> Belum Dinilai
                  </span>
                  <span className="font-semibold text-[#0F2440]">{summary.belumDinilai}</span>
                </div>
              </div>
            </Card>

            <Card className="p-5 space-y-4">
              <div>
                <h4 className="text-sm font-semibold text-[#0F2440]">Keterlaksanaan KBM vs Target Minggu Efektif</h4>
                <p className="text-xs text-[#4F6A8C] mt-0.5">
                  Perbandingan catatan mengajar semester {semester} terhadap estimasi minggu efektif kalender.
                </p>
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
                  <div className="space-y-3">
                    <div className="flex items-baseline justify-between tabular-nums">
                      <span className="text-2xl font-semibold text-[#0F2440]">{pct}%</span>
                      <span className="text-xs text-[#4F6A8C]">
                        {realisasi} dari {targetPertemuan} target pertemuan
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#D3E1F4]">
                      <div className="h-full rounded-full bg-[#1D4ED8]" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-1 text-center tabular-nums">
                      <div className="rounded-lg bg-[#DCE7F5] px-2 py-2">
                        <p className="text-xs text-[#4F6A8C]">Minggu Efektif</p>
                        <p className="text-sm font-semibold text-[#0F2440] mt-0.5">{effectiveWeeksSem}</p>
                      </div>
                      <div className="rounded-lg bg-[#DCE7F5] px-2 py-2">
                        <p className="text-xs text-[#4F6A8C]">Presensi Terisi</p>
                        <p className="text-sm font-semibold text-[#0F2440] mt-0.5">{scopedAttendance.length}</p>
                      </div>
                      <div className="rounded-lg bg-[#DCE7F5] px-2 py-2">
                        <p className="text-xs text-[#4F6A8C]">Jurnal Terisi</p>
                        <p className="text-sm font-semibold text-[#0F2440] mt-0.5">{scopedJournals.length}</p>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </Card>
          </div>

          {/* Sticky-header Table 1: Tindak Lanjut Remedial / Perlu Bimbingan */}
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-[#BFD2EA] px-4 py-3.5">
              <div>
                <h4 className="text-sm font-semibold text-[#0F2440]">
                  Daftar Tindak Lanjut ({isMerdeka ? 'Perlu Bimbingan' : 'Remedial'})
                </h4>
                <p className="text-xs text-[#4F6A8C] mt-0.5">
                  Siswa dengan nilai akhir di bawah batas ketuntasan kelas.
                </p>
              </div>
              <StatusBadge tone={remedialRows.length > 0 ? 'amber' : 'emerald'}>
                {remedialRows.length} siswa
              </StatusBadge>
            </div>
            {remedialRows.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-[#4F6A8C]">
                Seluruh siswa yang telah dinilai sudah mencapai batas ketuntasan.
              </div>
            ) : (
              <div className="max-h-[380px] overflow-auto">
                <table className="w-full min-w-[780px] border-collapse text-sm tabular-nums">
                  <thead className="sticky top-0 z-10 bg-[#DCE7F5] text-xs font-medium text-[#4F6A8C]">
                    <tr className="border-b border-[#BFD2EA]">
                      <th className="sticky left-0 z-20 bg-[#DCE7F5] px-3 py-2.5 text-left min-w-[180px]">
                        Nama Siswa
                      </th>
                      <th className="px-3 py-2.5 text-left">Kelas</th>
                      <th className="px-3 py-2.5 text-right">Nilai Awal</th>
                      <th className="px-3 py-2.5 text-right">{settings.labels.ketuntasan}</th>
                      <th className="px-3 py-2.5 text-left w-36">Status Remedial</th>
                      <th className="px-3 py-2.5 text-right w-28">Nilai Sesudah</th>
                      <th className="px-3 py-2.5 text-left min-w-[210px]">Catatan Tindak Lanjut</th>
                      <th className="px-3 py-2.5 text-right w-28">Bantuan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#BFD2EA]">
                    {remedialRows.map((r) => {
                      const rec = (db.remedialRecords || []).find(
                        (item) =>
                          item.studentId === r.student.id &&
                          item.classId === r.student.classId &&
                          item.semester === semester,
                      );
                      return (
                        <tr key={r.student.id} className="hover:bg-[#DCE7F5]/60">
                          <td className="sticky left-0 bg-[#F2F6FC] px-3 py-2.5 font-medium text-[#0F2440]">
                            {r.student.nama}
                          </td>
                          <td className="px-3 py-2.5 text-[#334E6F]">{r.cls?.nama || '-'}</td>
                          <td className="px-3 py-2.5 text-right font-semibold text-[#8A4B08]">{r.finalScore}</td>
                          <td className="px-3 py-2.5 text-right text-[#4F6A8C]">{r.kktp}</td>
                          <td className="px-3 py-2">
                            <Select
                              className="min-h-[34px] py-1 text-xs"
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
                          <td className="px-3 py-2">
                            <Input
                              type="number"
                              min={0}
                              max={100}
                              placeholder="0–100"
                              className="min-h-[34px] py-1 text-xs text-right tabular-nums"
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
                          <td className="px-3 py-2">
                            <Input
                              className="min-h-[34px] py-1 text-xs"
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
                          <td className="px-3 py-2 text-right">
                            <Button size="sm" variant="ai" onClick={() => handleOpenRemedialAI(r)}>
                              <Sparkles className="h-3.5 w-3.5" />
                              Saran AI
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* Sticky-header Table 2: Siswa Perlu Perhatian Kehadiran */}
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-[#BFD2EA] px-4 py-3.5">
              <div>
                <h4 className="text-sm font-semibold text-[#0F2440]">
                  Siswa Perlu Perhatian Kehadiran (&lt; 85% atau Alpa ≥ 3)
                </h4>
                <p className="text-xs text-[#4F6A8C] mt-0.5">
                  Dipantau otomatis dari catatan presensi pada rentang bulan terpilih.
                </p>
              </div>
              <StatusBadge tone={attendanceAlertRows.length > 0 ? 'rose' : 'emerald'}>
                {attendanceAlertRows.length} siswa
              </StatusBadge>
            </div>
            {attendanceAlertRows.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-[#4F6A8C]">
                Tidak ada siswa di bawah ambang perhatian kehadiran pada periode ini.
              </div>
            ) : (
              <div className="max-h-[340px] overflow-auto">
                <table className="w-full border-collapse text-sm tabular-nums">
                  <thead className="sticky top-0 z-10 bg-[#DCE7F5] text-xs font-medium text-[#4F6A8C]">
                    <tr className="border-b border-[#BFD2EA]">
                      <th className="sticky left-0 z-20 bg-[#DCE7F5] px-3 py-2.5 text-left min-w-[180px]">
                        Nama Siswa
                      </th>
                      <th className="px-3 py-2.5 text-left">Kelas</th>
                      <th className="px-3 py-2.5 text-center">H</th>
                      <th className="px-3 py-2.5 text-center">S</th>
                      <th className="px-3 py-2.5 text-center">I</th>
                      <th className="px-3 py-2.5 text-center">A</th>
                      <th className="px-3 py-2.5 text-right">% Hadir</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#BFD2EA]">
                    {attendanceAlertRows.map((r) => (
                      <tr key={r.student.id} className="hover:bg-[#DCE7F5]/60">
                        <td className="sticky left-0 bg-[#F2F6FC] px-3 py-2.5 font-medium text-[#0F2440]">
                          {r.student.nama}
                        </td>
                        <td className="px-3 py-2.5 text-[#334E6F]">{r.cls?.nama || '-'}</td>
                        <td className="px-3 py-2.5 text-center text-[#0E5A36]">{r.attCounts.H}</td>
                        <td className="px-3 py-2.5 text-center text-[#8A4B08]">{r.attCounts.S}</td>
                        <td className="px-3 py-2.5 text-center text-[#8A4B08]">{r.attCounts.I}</td>
                        <td className="px-3 py-2.5 text-center font-semibold text-[#8B1E1E]">{r.attCounts.A}</td>
                        <td className="px-3 py-2.5 text-right">
                          <StatusBadge tone="rose">{r.attPct}%</StatusBadge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : null}

      {/* SUB-TAB 3: BUNDEL SUPERVISI */}
      {activeTab === 'bundel' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
          <div className="space-y-4">
            <Card className="p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <FolderArchive className="h-4 w-4 text-[#1D4ED8]" />
                    <h3 className="text-sm font-semibold text-[#0F2440]">Pilih Isi Bundel Supervisi</h3>
                  </div>
                  <p className="text-xs text-[#4F6A8C] mt-0.5">
                    Centang dokumen yang ingin digabungkan menjadi satu berkas arsip Excel multi-sheet atau PDF siap cetak.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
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
                  >
                    Pilih Semua
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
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
                  >
                    Hanya Lengkap
                  </Button>
                </div>
              </div>

              <div className="divide-y divide-[#BFD2EA] border-t border-[#BFD2EA]">
                {bundleItems.map((item) => {
                  const checked = bundleSel[item.key];
                  return (
                    <label
                      key={item.key}
                      className={cn(
                        'flex items-start justify-between gap-3 py-3.5 cursor-pointer',
                        !checked && 'opacity-75',
                      )}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setBundleSel((prev) => ({ ...prev, [item.key]: e.target.checked }))
                          }
                          className="mt-0.5 h-4 w-4 rounded border-[#94B2D8] accent-[#1D4ED8]"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#0F2440]">{item.label}</p>
                          <p className="text-xs text-[#4F6A8C] mt-0.5">{item.description}</p>
                        </div>
                      </div>
                      <StatusBadge tone={item.count > 0 ? 'emerald' : 'slate'}>
                        {item.count > 0 ? `${item.count} ${item.unit}` : 'Kosong'}
                      </StatusBadge>
                    </label>
                  );
                })}
              </div>
            </Card>

            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <Button
                variant="secondary"
                disabled={selectedBundleCount === 0}
                onClick={() => {
                  exportSupervisionBundleXlsx(db, selectedClass, bundleSel);
                  notify('Bundel supervisi Excel multi-sheet diunduh.', 'success');
                }}
              >
                <FileSpreadsheet className="h-4 w-4" /> Unduh Excel Multi-Sheet (.xlsx)
              </Button>
              <Button
                variant="primary"
                disabled={selectedBundleCount === 0}
                onClick={() => {
                  exportSupervisionBundlePdf(db, selectedClass, bundleSel, printOpts);
                  notify('Dialog cetak PDF bundel supervisi dibuka.', 'info');
                }}
              >
                <Printer className="h-4 w-4" /> Cetak Bundel Lengkap (PDF)
              </Button>
            </div>
          </div>

          {/* Live Serif Cover & TOC Preview */}
          <Card className="p-6 font-document text-[#0F2440] h-fit bg-[#FDFDFB] border-[#94B2D8] shadow-sm">
            <div className="text-center border-b border-[#BFD2EA] pb-4">
              <p className="text-[10px] uppercase tracking-widest text-[#334E6F]">
                Pratinjau Sampul &amp; Daftar Isi
              </p>
              <p className="text-[15px] font-bold mt-2 leading-snug">
                BUKU ADMINISTRASI &amp; SUPERVISI GURU MATA PELAJARAN
              </p>
              <p className="text-[12px] text-[#243D5C] mt-1">
                {selectedClass ? `Kelas ${selectedClass.nama} — ${selectedClass.mapel}` : 'Seluruh Kelas Diampu'}
              </p>
              <p className="text-[11px] text-[#4F6A8C] tabular-nums mt-0.5">
                TA {settings.profile.tahunAjaran} · Semester {semester}
              </p>
            </div>

            <div className="py-4 text-[11px] space-y-1 border-b border-[#BFD2EA]">
              <div className="flex justify-between gap-2">
                <span className="text-[#334E6F]">Sekolah</span>
                <span className="font-semibold text-right">{settings.profile.namaSekolah || '-'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#334E6F]">Guru</span>
                <span className="font-semibold text-right">{settings.profile.namaGuru || '-'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#334E6F]">NIP / NUPTK</span>
                <span className="tabular-nums text-right">{settings.profile.nipGuru || '-'}</span>
              </div>
            </div>

            <div className="pt-4">
              <p className="text-[11px] font-bold uppercase tracking-wide mb-2">
                Daftar Isi ({selectedBundleCount} bagian)
              </p>
              {selectedBundleCount === 0 ? (
                <p className="text-xs text-[#4F6A8C] italic">Belum ada bagian yang dipilih.</p>
              ) : (
                <ol className="space-y-1.5 text-[11.5px] tabular-nums">
                  {bundleItems
                    .filter((i) => bundleSel[i.key])
                    .map((i, idx) => (
                      <li key={i.key} className="flex items-start justify-between gap-2">
                        <span>
                          {idx + 1}. {i.label}
                        </span>
                        <span className="text-[#334E6F] shrink-0">
                          {i.count > 0 ? '✓' : '—'}
                        </span>
                      </li>
                    ))}
                </ol>
              )}
            </div>
          </Card>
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
