import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  CalendarDays,
  CheckCheck,
  ClipboardCheck,
  Clock3,
  ExternalLink,
  FileSpreadsheet,
  Filter,
  GraduationCap,
  Hash,
  ImagePlus,
  Keyboard,
  Loader2,
  NotebookPen,
  Paperclip,
  Pencil,
  Printer,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TrendingUp,
  UploadCloud,
  UserCheck,
  X,
} from 'lucide-react';
import { AppDatabase, AttendanceRecord, AttendanceStatus, TeachingJournal } from '../types/app';
import { GeneratedJournalDraft, draftTeachingJournalAI } from '../services/aiService';
import { exportAttendanceAndJournalPdf, exportAttendanceAndJournalXlsx } from '../services/exportService';
import {
  compressImageToDataUrl,
  computeAttendancePercentage,
  formatTanggalID,
  getTodayISO,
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

interface KbmViewProps {
  db: AppDatabase;
  initialTab?: string;
  initialClassId?: string;
  onUpdate: (updater: (prev: AppDatabase) => AppDatabase) => void;
  notify: (title: string, tone?: 'success' | 'error' | 'info') => void;
}

const STATUS_OPTIONS: Array<{
  code: AttendanceStatus;
  label: string;
  title: string;
  activeCls: string;
  idleHoverCls: string;
}> = [
  {
    code: 'H',
    label: 'H',
    title: 'Hadir (Tekan H)',
    activeCls: 'bg-[#16A34A] text-white border-[#15803D] shadow-[0_2px_6px_rgba(22,163,74,0.3)]',
    idleHoverCls: 'hover:border-[#86EFAC] hover:bg-[#ECFDF5] hover:text-[#166534]',
  },
  {
    code: 'S',
    label: 'S',
    title: 'Sakit (Tekan S)',
    activeCls: 'bg-[#D97706] text-white border-[#B45309] shadow-[0_2px_6px_rgba(217,119,6,0.3)]',
    idleHoverCls: 'hover:border-[#FCD34D] hover:bg-[#FFFBEB] hover:text-[#9A5B0B]',
  },
  {
    code: 'I',
    label: 'I',
    title: 'Izin (Tekan I)',
    activeCls: 'bg-[#2563EB] text-white border-[#1D4ED8] shadow-[0_2px_6px_rgba(37,99,235,0.3)]',
    idleHoverCls: 'hover:border-[#93C5FD] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]',
  },
  {
    code: 'A',
    label: 'A',
    title: 'Alpa (Tekan A)',
    activeCls: 'bg-[#DC2626] text-white border-[#B91C1C] shadow-[0_2px_6px_rgba(220,38,38,0.3)]',
    idleHoverCls: 'hover:border-[#FCA5A5] hover:bg-[#FEF2F2] hover:text-[#B91C1C]',
  },
];

const MONTHS_ID = [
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

export const KbmView: React.FC<KbmViewProps> = ({ db, initialTab, initialClassId, onUpdate, notify }) => {
  const [tab, setTab] = useState<string>(initialTab || 'presensi');
  const [selectedClassId, setSelectedClassId] = useState<string>(initialClassId || db.classes[0]?.id || '');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayISO());
  const [pertemuanKe, setPertemuanKe] = useState<string>('1');
  const [attNotes, setAttNotes] = useState<string>('');
  const [draftEntries, setDraftEntries] = useState<Record<string, AttendanceStatus>>({});
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  // Spacious 2-column journal form state
  const [dragActive, setDragActive] = useState(false);
  const [editingJournalId, setEditingJournalId] = useState<string | null>(null);
  const [journalMonthFilter, setJournalMonthFilter] = useState<string>('all');
  const [journalForm, setJournalForm] = useState({
    tanggal: getTodayISO(),
    jamKe: '1–2',
    objectiveId: '',
    materiRingkas: '',
    kegiatan: '',
    kendalaRefleksi: '',
    tindakLanjut: '',
    keterlaksanaan: 'Tuntas' as 'Tuntas' | 'Sebagian' | 'Belum',
    fotoDataUrl: '',
  });
  const [pendingDeleteJournal, setPendingDeleteJournal] = useState<TeachingJournal | null>(null);
  const [confirmDeletePhoto, setConfirmDeletePhoto] = useState(false);
  const [journalAiBusy, setJournalAiBusy] = useState(false);
  const [journalAiPreview, setJournalAiPreview] = useState<GeneratedJournalDraft | null>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const attRowRefs = useRef<Record<number, HTMLTableRowElement | null>>({});

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (initialClassId) setSelectedClassId(initialClassId);
  }, [initialClassId]);

  const activeClassId = db.classes.some((c) => c.id === selectedClassId) ? selectedClassId : db.classes[0]?.id || '';
  const activeClass = db.classes.find((c) => c.id === activeClassId);

  const students = useMemo(
    () => db.students.filter((s) => s.classId === activeClassId).sort((a, b) => a.nama.localeCompare(b.nama)),
    [db.students, activeClassId],
  );
  const classAttendance = useMemo(
    () => db.attendance.filter((a) => a.classId === activeClassId).sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
    [db.attendance, activeClassId],
  );
  const classJournals = useMemo(
    () =>
      db.journals
        .filter((j) => j.classId === activeClassId)
        .filter((j) => journalMonthFilter === 'all' || j.tanggal.slice(5, 7) === journalMonthFilter)
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
    [db.journals, activeClassId, journalMonthFilter],
  );
  const allClassJournalsCount = useMemo(
    () => db.journals.filter((j) => j.classId === activeClassId).length,
    [db.journals, activeClassId],
  );

  const findCalendarAlert = (dateStr: string) =>
    db.calendar.find(
      (ev) =>
        (ev.jenis === 'Libur' || ev.jenis === 'Ujian') &&
        dateStr >= ev.tanggalMulai &&
        dateStr <= (ev.tanggalSelesai || ev.tanggalMulai),
    );

  const activeCalendarAlert = tab === 'presensi' ? findCalendarAlert(selectedDate) : findCalendarAlert(journalForm.tanggal);

  const computeAttendanceSummaryForDate = (clsId: string, dateStr: string) => {
    const rec = db.attendance.find((a) => a.classId === clsId && a.tanggal === dateStr);
    if (!rec) return undefined;
    const sum = { H: 0, S: 0, I: 0, A: 0 };
    Object.values(rec.entries).forEach((st) => {
      if (st in sum) sum[st] += 1;
    });
    return sum;
  };
  const classObjectives = useMemo(() => {
    if (!activeClass) return [];
    const parallelIds = new Set(
      db.classes
        .filter(
          (c) =>
            c.id === activeClassId ||
            (c.mapel.toLowerCase() === activeClass.mapel.toLowerCase() &&
              c.tingkat.toLowerCase() === activeClass.tingkat.toLowerCase()),
        )
        .map((c) => c.id),
    );
    return db.objectives.filter((o) => parallelIds.has(o.classId));
  }, [db.objectives, db.classes, activeClass, activeClassId]);
  const selectedTpResources = useMemo(() => {
    if (!journalForm.objectiveId) return [];
    const linkedPlanIds = new Set(
      db.lessonPlans.filter((p) => p.objectiveId === journalForm.objectiveId).map((p) => p.id),
    );
    return (db.teachingResources || []).filter(
      (r) => r.tpId === journalForm.objectiveId || (r.lessonPlanId && linkedPlanIds.has(r.lessonPlanId)),
    );
  }, [db.teachingResources, db.lessonPlans, journalForm.objectiveId]);

  useEffect(() => {
    const existing = db.attendance.find((a) => a.classId === activeClassId && a.tanggal === selectedDate);
    if (existing) {
      setDraftEntries({ ...existing.entries });
      setPertemuanKe(String(existing.pertemuanKe));
      setAttNotes(existing.catatan);
    } else {
      const nextMeeting = db.attendance.filter((a) => a.classId === activeClassId).length + 1;
      setDraftEntries({});
      setPertemuanKe(String(nextMeeting));
      setAttNotes('');
    }
  }, [activeClassId, selectedDate, db.attendance]);

  const persistAttendanceSnapshot = (
    nextEntries: Record<string, AttendanceStatus>,
    nextPertemuan = pertemuanKe,
    nextCatatan = attNotes,
  ) => {
    if (!activeClassId || students.length === 0) return;
    const existing = db.attendance.find((a) => a.classId === activeClassId && a.tanggal === selectedDate);
    const payload: AttendanceRecord = {
      id: existing?.id || uid('att'),
      classId: activeClassId,
      tanggal: selectedDate,
      pertemuanKe: Math.max(1, Number(nextPertemuan) || 1),
      entries: { ...nextEntries },
      catatan: nextCatatan.trim(),
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    onUpdate((prev) => ({
      ...prev,
      attendance: existing
        ? prev.attendance.map((a) => (a.id === existing.id ? payload : a))
        : [...prev.attendance, payload],
    }));
  };

  const markAllPresent = () => {
    const next: Record<string, AttendanceStatus> = {};
    students.forEach((s) => {
      next[s.id] = 'H';
    });
    setDraftEntries(next);
    persistAttendanceSnapshot(next);
    notify('Seluruh siswa ditandai Hadir.', 'success');
  };

  const setStudentStatus = (studentId: string, status: AttendanceStatus) => {
    const next = { ...draftEntries, [studentId]: status };
    setDraftEntries(next);
    persistAttendanceSnapshot(next);
  };

  const handleAttendanceRowKeyDown = (e: React.KeyboardEvent<HTMLTableRowElement>, studentId: string, rowIdx: number) => {
    const key = e.key.toUpperCase();
    if (key === 'H' || key === 'S' || key === 'I' || key === 'A') {
      e.preventDefault();
      setStudentStatus(studentId, key as AttendanceStatus);
      if (rowIdx < students.length - 1) attRowRefs.current[rowIdx + 1]?.focus();
    } else if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      if (rowIdx < students.length - 1) attRowRefs.current[rowIdx + 1]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (rowIdx > 0) attRowRefs.current[rowIdx - 1]?.focus();
    }
  };

  const saveAttendance = () => {
    if (!activeClassId || students.length === 0) {
      notify('Pilih kelas yang sudah memiliki daftar siswa.', 'error');
      return;
    }
    persistAttendanceSnapshot(draftEntries, pertemuanKe, attNotes);
    notify('Presensi berhasil disimpan.', 'success');
  };

  const counts = useMemo(() => {
    const c = { H: 0, S: 0, I: 0, A: 0 };
    students.forEach((s) => {
      const st = draftEntries[s.id];
      if (st) c[st] += 1;
    });
    return c;
  }, [students, draftEntries]);

  const filledCount = counts.H + counts.S + counts.I + counts.A;

  const processPhotoFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('Pilih berkas gambar (JPG/PNG).', 'error');
      return;
    }
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setJournalForm((prev) => ({ ...prev, fotoDataUrl: dataUrl }));
      notify('Foto dokumentasi ditambahkan.', 'info');
    } catch {
      notify('Gagal memproses foto dokumentasi.', 'error');
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    await processPhotoFile(file);
  };

  const resetJournalForm = () => {
    setEditingJournalId(null);
    setJournalForm({
      tanggal: selectedDate,
      jamKe: '1–2',
      objectiveId: '',
      materiRingkas: '',
      kegiatan: '',
      kendalaRefleksi: '',
      tindakLanjut: '',
      keterlaksanaan: 'Tuntas',
      fotoDataUrl: '',
    });
  };

  const startEditJournal = (j: TeachingJournal) => {
    setEditingJournalId(j.id);
    setJournalForm({
      tanggal: j.tanggal,
      jamKe: j.jamKe,
      objectiveId: j.objectiveId,
      materiRingkas: j.materiRingkas,
      kegiatan: j.kegiatan,
      kendalaRefleksi: j.kendalaRefleksi,
      tindakLanjut: j.tindakLanjut,
      keterlaksanaan: j.keterlaksanaan || 'Tuntas',
      fotoDataUrl: j.fotoDataUrl,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const saveJournal = () => {
    if (!activeClassId || !journalForm.materiRingkas.trim()) {
      notify('Isi ringkasan materi atau topik yang diajarkan.', 'error');
      return;
    }
    const autoSummary = computeAttendanceSummaryForDate(activeClassId, journalForm.tanggal);
    const existing = editingJournalId ? db.journals.find((j) => j.id === editingJournalId) : undefined;
    const payload: TeachingJournal = {
      id: editingJournalId || uid('jrn'),
      classId: activeClassId,
      tanggal: journalForm.tanggal,
      jamKe: journalForm.jamKe.trim() || '-',
      objectiveId: journalForm.objectiveId,
      materiRingkas: journalForm.materiRingkas.trim(),
      kegiatan: journalForm.kegiatan.trim(),
      kendalaRefleksi: journalForm.kendalaRefleksi.trim(),
      tindakLanjut: journalForm.tindakLanjut.trim(),
      keterlaksanaan: journalForm.keterlaksanaan,
      attendanceSummary: autoSummary ?? existing?.attendanceSummary,
      fotoDataUrl: journalForm.fotoDataUrl,
      createdAt: existing?.createdAt || new Date().toISOString().slice(0, 10),
    };
    onUpdate((prev) => ({
      ...prev,
      journals: editingJournalId
        ? prev.journals.map((j) => (j.id === editingJournalId ? payload : j))
        : [...prev.journals, payload],
      lessonPlans: payload.objectiveId
        ? prev.lessonPlans.map((lp) =>
            lp.objectiveId === payload.objectiveId && (lp.status === 'Siap Pakai' || lp.status === 'Draf')
              ? { ...lp, status: 'Dipakai di Kelas', updatedAt: payload.tanggal }
              : lp,
          )
        : prev.lessonPlans,
    }));
    resetJournalForm();
    notify(editingJournalId ? 'Jurnal mengajar diperbarui.' : 'Jurnal mengajar disimpan.', 'success');
  };

  const runJournalAI = async () => {
    if (!activeClass) return;
    if (!db.settings.ai.apiKey.trim()) {
      notify('Atur API key AI terlebih dahulu di Pengaturan → AI (BYOK).', 'info');
      return;
    }
    const obj = classObjectives.find((o) => o.id === journalForm.objectiveId);
    const catatan = [journalForm.kegiatan, journalForm.kendalaRefleksi, journalForm.tindakLanjut]
      .filter((s) => s.trim())
      .join(' | ');
    setJournalAiBusy(true);
    try {
      const draft = await draftTeachingJournalAI(db.settings.ai, {
        jenjang: db.settings.jenjang,
        tingkat: activeClass.tingkat,
        mapel: activeClass.mapel,
        materiRingkas: journalForm.materiRingkas.trim() || obj?.tujuanText || 'Materi pertemuan ini',
        catatanSingkat: catatan,
        keterlaksanaan: journalForm.keterlaksanaan,
        tujuanText: obj?.tujuanText,
        jamKe: journalForm.jamKe,
      });
      setJournalAiPreview(draft);
      notify('Draf jurnal & refleksi AI siap ditinjau.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyusun draf jurnal AI.', 'error');
    } finally {
      setJournalAiBusy(false);
    }
  };

  const classAvgPct = computeAttendancePercentage(classAttendance);

  return (
    <div className="space-y-5 font-sans">
      {/* Vibrant Page Header */}
      <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
        <div className="flex items-center gap-3.5 sm:gap-4">
          <div className="flex h-12 w-12 sm:h-14 sm:w-14 shrink-0 items-center justify-center rounded-2xl bg-[#2563EB] text-white shadow-[0_6px_16px_rgba(37,99,235,0.28)]">
            <ClipboardCheck className="h-6 w-6 sm:h-7 sm:w-7" strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F2440]">KBM &amp; Presensi</h1>
            <p className="mt-0.5 text-xs sm:text-sm text-[#4F6A8C] line-clamp-2 sm:line-clamp-none">
              Catat kehadiran cepat per pertemuan, isi jurnal mengajar digital, dan ekspor rekap.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center shrink-0">
          <button
            type="button"
            disabled={!activeClass}
            onClick={() =>
              activeClass &&
              exportAttendanceAndJournalXlsx(activeClass, students, classAttendance, classJournals, classObjectives)
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#BBE5C9] bg-white px-3.5 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold text-[#14532D] transition-colors hover:bg-[#ECFDF5] disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#16A34A]" />
            Excel
          </button>

          <button
            type="button"
            disabled={!activeClass}
            onClick={() =>
              activeClass &&
              exportAttendanceAndJournalPdf(activeClass, students, classAttendance, classJournals, db.settings)
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#F5C2C0] bg-[#FEF2F2] px-3.5 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Printer className="h-4 w-4" />
            PDF
          </button>

          {tab === 'presensi' ? (
            <button
              type="button"
              onClick={markAllPresent}
              disabled={!activeClassId || students.length === 0}
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm sm:text-sm font-semibold text-white shadow-[0_4px_12px_rgba(37,99,235,0.24)] transition-all hover:bg-[#1D4ED8] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <CheckCheck className="h-4 w-4" />
              Tandai Semua Hadir
            </button>
          ) : (
            <button
              type="button"
              onClick={saveJournal}
              disabled={!activeClassId}
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(37,99,235,0.24)] transition-all hover:bg-[#1D4ED8] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <NotebookPen className="h-4 w-4" />
              {editingJournalId ? 'Perbarui Jurnal' : 'Simpan Jurnal'}
            </button>
          )}
        </div>
      </div>

      {/* 4 KPI Summary Cards — calm white on mobile (< md), pastel gradients on md: */}
      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
        <div className="flex items-center justify-between gap-2 md:gap-3 rounded-2xl border border-slate-200/80 bg-white md:border-[#D4E3FA] md:bg-gradient-to-br md:from-[#F0F6FF] md:to-[#E2EEFF] p-3.5 md:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-[0_2px_8px_rgba(37,99,235,0.06)]">
          <div className="min-w-0">
            <p className="text-[11px] md:text-xs font-medium md:font-semibold text-slate-500 md:text-[#3B5980] leading-tight">Rata-rata Hadir</p>
            <p className="mt-1 text-2xl md:text-3xl font-bold md:font-extrabold leading-none tracking-tight tabular-nums text-slate-900 md:text-[#0F2440]">
              {classAvgPct !== null ? `${classAvgPct}%` : '—'}
            </p>
            <p className="mt-1 hidden md:block text-[11px] font-medium tabular-nums text-[#4F6A8C]">
              {classAttendance.length} pertemuan tercatat
            </p>
          </div>
          <div className="hidden md:flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#D6E7FF] text-[#2563EB]">
            <TrendingUp className="h-6 w-6" />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 md:gap-3 rounded-2xl border border-slate-200/80 bg-white md:border-[#BFEBD2] md:bg-gradient-to-br md:from-[#F0FDF4] md:to-[#DCFCE7] p-3.5 md:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-[0_2px_8px_rgba(22,163,74,0.06)]">
          <div className="min-w-0">
            <p className="text-[11px] md:text-xs font-medium md:font-semibold text-slate-500 md:text-[#166534] leading-tight">Hadir Hari Ini</p>
            <p className="mt-1 text-2xl md:text-3xl font-bold md:font-extrabold leading-none tracking-tight tabular-nums text-slate-900 md:text-[#0F2440]">
              {counts.H}
            </p>
            <p className="mt-1 text-[11px] font-medium tabular-nums text-slate-500 md:text-[#166534]/80">
              dari {students.length} siswa
            </p>
          </div>
          <div className="hidden md:flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#C9F5DB] text-[#16A34A]">
            <UserCheck className="h-6 w-6" />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 md:gap-3 rounded-2xl border border-slate-200/80 bg-white md:border-[#F6D7A8] md:bg-gradient-to-br md:from-[#FFF9EE] md:to-[#FFEFD5] p-3.5 md:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-[0_2px_8px_rgba(217,119,6,0.06)]">
          <div className="min-w-0">
            <p className="text-[11px] md:text-xs font-medium md:font-semibold text-slate-500 md:text-[#9A5B0B] leading-tight">Sakit &amp; Izin</p>
            <p className="mt-1 text-2xl md:text-3xl font-bold md:font-extrabold leading-none tracking-tight tabular-nums text-slate-900 md:text-[#0F2440]">
              {counts.S + counts.I}
            </p>
            <p className="mt-1 text-[11px] font-medium tabular-nums text-slate-500 md:text-[#9A5B0B]/85">
              S {counts.S} · I {counts.I}
            </p>
          </div>
          <div className="hidden md:flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#FDE4B8] text-[#D97706]">
            <CalendarClock className="h-6 w-6" />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 md:gap-3 rounded-2xl border border-slate-200/80 bg-white md:border-[#DDD0FA] md:bg-gradient-to-br md:from-[#F7F3FF] md:to-[#EDE5FF] p-3.5 md:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-[0_2px_8px_rgba(124,58,237,0.06)]">
          <div className="min-w-0">
            <p className="text-[11px] md:text-xs font-medium md:font-semibold text-slate-500 md:text-[#5B21B6] leading-tight">Jurnal Kelas</p>
            <p className="mt-1 text-2xl md:text-3xl font-bold md:font-extrabold leading-none tracking-tight tabular-nums text-slate-900 md:text-[#0F2440]">
              {allClassJournalsCount}
            </p>
            <p className="mt-1 text-[11px] font-medium tabular-nums text-slate-500 md:text-[#5B21B6]/80">
              Alpa hari ini: {counts.A}
            </p>
          </div>
          <div className="hidden md:flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#E2D6FC] text-[#7C3AED]">
            <NotebookPen className="h-6 w-6" />
          </div>
        </div>
      </div>

      {/* Control Bar: Mobile Bottom Sheet Trigger (< md) & Desktop Inline Filters (md:) */}
      <div className="rounded-2xl border border-slate-200/80 md:border-[#DCE6F3] bg-white p-3.5 md:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-[0_2px_10px_rgba(15,41,74,0.04)] space-y-3 md:space-y-4">
        {/* Mobile compact filter trigger button */}
        <button
          type="button"
          onClick={() => setFilterSheetOpen(true)}
          className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 min-h-[44px] text-left active:scale-[0.99] md:hidden"
        >
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 truncate">
              {activeClass ? `Kelas ${activeClass.nama} — ${activeClass.mapel}` : 'Pilih Kelas'}
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums truncate">
              {tab === 'presensi'
                ? `${formatTanggalID(selectedDate)} · Pertemuan ke-${pertemuanKe}`
                : journalMonthFilter === 'all'
                  ? 'Semua Bulan Riwayat Jurnal'
                  : `Bulan ${MONTHS_ID[Number(journalMonthFilter) - 1] || ''}`}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filter
          </span>
        </button>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="hidden md:grid md:grid-cols-2 lg:flex lg:flex-wrap lg:items-end gap-3 flex-1">
            <label className="block space-y-1.5 sm:min-w-[240px]">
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

            {tab === 'presensi' ? (
              <>
                <label className="block space-y-1.5 sm:w-44">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[#183153]">
                    <CalendarDays className="h-3.5 w-3.5 text-[#2563EB]" />
                    Tanggal Presensi
                  </span>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    aria-label="Tanggal presensi"
                    className="w-full rounded-xl border border-[#D5E1F0] bg-[#F8FBFF] px-3 py-2 text-sm font-medium tabular-nums text-[#0F2440] transition-colors hover:border-[#93B8EA] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                </label>

                <label className="block space-y-1.5 sm:w-32">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[#183153]">
                    <Hash className="h-3.5 w-3.5 text-[#2563EB]" />
                    Pertemuan ke-
                  </span>
                  <input
                    type="number"
                    min={1}
                    value={pertemuanKe}
                    onChange={(e) => {
                      setPertemuanKe(e.target.value);
                      persistAttendanceSnapshot(draftEntries, e.target.value, attNotes);
                    }}
                    className="w-full rounded-xl border border-[#D5E1F0] bg-[#F8FBFF] px-3 py-2 text-center text-sm font-bold tabular-nums text-[#0F2440] transition-colors hover:border-[#93B8EA] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                </label>
              </>
            ) : (
              <label className="block space-y-1.5 sm:w-48">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#183153]">
                  <Filter className="h-3.5 w-3.5 text-[#2563EB]" />
                  Filter Bulan Riwayat
                </span>
                <select
                  value={journalMonthFilter}
                  onChange={(e) => setJournalMonthFilter(e.target.value)}
                  aria-label="Filter bulan jurnal"
                  className="w-full rounded-xl border border-[#D5E1F0] bg-[#F8FBFF] px-3 py-2 text-sm font-medium text-[#0F2440] transition-colors hover:border-[#93B8EA] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                >
                  <option value="all">Semua Bulan</option>
                  {MONTHS_ID.map((name, idx) => {
                    const mm = String(idx + 1).padStart(2, '0');
                    return (
                      <option key={mm} value={mm}>
                        {name}
                      </option>
                    );
                  })}
                </select>
              </label>
            )}
          </div>

          <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 rounded-xl border border-[#E2EBF6] bg-[#F2F6FC] p-1 shrink-0 w-full sm:w-fit">
            <button
              type="button"
              onClick={() => setTab('presensi')}
              className={cn(
                'inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-lg px-2.5 sm:px-3.5 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap',
                tab === 'presensi'
                  ? 'bg-[#2563EB] text-white shadow-[0_3px_8px_rgba(37,99,235,0.24)]'
                  : 'text-[#3B5980] hover:bg-white hover:text-[#0F2440]',
              )}
            >
              <ClipboardCheck className={cn('h-4 w-4 shrink-0', tab === 'presensi' ? 'text-white' : 'text-[#2563EB]')} />
              <span>Presensi</span>
              <span className="hidden sm:inline">Pertemuan</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('jurnal')}
              className={cn(
                'inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-lg px-2.5 sm:px-3.5 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap',
                tab === 'jurnal'
                  ? 'bg-[#2563EB] text-white shadow-[0_3px_8px_rgba(37,99,235,0.24)]'
                  : 'text-[#3B5980] hover:bg-white hover:text-[#0F2440]',
              )}
            >
              <NotebookPen className={cn('h-4 w-4 shrink-0', tab === 'jurnal' ? 'text-white' : 'text-[#2563EB]')} />
              <span>Jurnal</span>
              <span className="hidden sm:inline">Mengajar</span>
              <span
                className={cn(
                  'inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums leading-none',
                  tab === 'jurnal' ? 'bg-white/25 text-white' : 'bg-[#E2EEFF] text-[#1D4ED8]',
                )}
              >
                {classJournals.length}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Bottom Sheet: Filter Kelas, Tanggal, Pertemuan / Bulan */}
      <Drawer
        open={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        title="Filter Presensi & Jurnal"
        subtitle="Pilih kelas, tanggal pertemuan, atau filter bulan riwayat."
        footer={
          <Button variant="primary" onClick={() => setFilterSheetOpen(false)}>
            Terapkan Filter
          </Button>
        }
      >
        <div className="space-y-4">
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

          {tab === 'presensi' ? (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tanggal Presensi">
                <Input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                />
              </Field>
              <Field label="Pertemuan ke-">
                <Input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={pertemuanKe}
                  onChange={(e) => {
                    setPertemuanKe(e.target.value);
                    persistAttendanceSnapshot(draftEntries, e.target.value, attNotes);
                  }}
                />
              </Field>
            </div>
          ) : (
            <Field label="Filter Bulan Riwayat Jurnal">
              <Select
                value={journalMonthFilter}
                onChange={(e) => setJournalMonthFilter(e.target.value)}
              >
                <option value="all">Semua Bulan</option>
                {MONTHS_ID.map((name, idx) => {
                  const mm = String(idx + 1).padStart(2, '0');
                  return (
                    <option key={mm} value={mm}>
                      {name}
                    </option>
                  );
                })}
              </Select>
            </Field>
          )}
        </div>
      </Drawer>

      {activeCalendarAlert ? (
        <div className="flex items-start gap-3 rounded-2xl border border-[#F6D7A8] bg-[#FFF8EB] px-4 py-3 text-xs sm:text-sm text-[#9A5B0B] shadow-[0_2px_8px_rgba(217,119,6,0.06)]">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FDE4B8] text-[#D97706]">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <p className="leading-relaxed pt-0.5">
            Tanggal yang dipilih bertepatan dengan agenda{' '}
            <strong className="text-[#0F2440]">
              {activeCalendarAlert.jenis}: {activeCalendarAlert.judul}
            </strong>{' '}
            pada Kalender Akademik.
          </p>
        </div>
      ) : null}

      {tab === 'presensi' ? (
        students.length === 0 ? (
          <div className="rounded-2xl border border-[#DCE6F3] bg-white p-4 shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
            <EmptyState
              icon={<ClipboardCheck className="h-5 w-5 text-[#2563EB]" />}
              title="Belum ada siswa untuk presensi"
              description="Tambahkan atau impor daftar siswa di menu Kelas & Jadwal terlebih dahulu."
            />
          </div>
        ) : (
          <div className="space-y-4 pb-20 md:pb-0">
            {/* Main Attendance Card */}
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 md:border-[#DCE6F3] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 md:border-[#D7E6FA] bg-slate-50/70 md:bg-[#EDF4FF] px-4 md:px-5 py-3.5">
                <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 md:bg-[#2563EB] text-white">
                    <ClipboardCheck className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-slate-900 md:text-[#0F2440] truncate">
                      Daftar Hadir {activeClass ? `Kelas ${activeClass.nama}` : ''}
                    </h2>
                    <p className="text-[11px] font-medium tabular-nums text-slate-500 md:text-[#4F6A8C]">
                      {formatTanggalID(selectedDate)} · Pertemuan ke-{pertemuanKe}
                    </p>
                  </div>
                </div>

                {/* Desktop count badges + quick mobile "Hadir Semua" button */}
                <button
                  type="button"
                  onClick={markAllPresent}
                  disabled={!activeClassId || students.length === 0}
                  className="md:hidden inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 active:scale-[0.97] disabled:opacity-50"
                >
                  <CheckCheck className="h-3.5 w-3.5 text-emerald-600" />
                  Hadir Semua
                </button>

                <div className="hidden md:flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-full border border-[#BBF7D0] bg-[#DCFCE7] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#166534]">
                    H: {counts.H}
                  </span>
                  <span className="inline-flex items-center rounded-full border border-[#F2C97D] bg-[#FEF3C7] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#9A5B0B]">
                    S: {counts.S}
                  </span>
                  <span className="inline-flex items-center rounded-full border border-[#BFDBFE] bg-[#DBEAFE] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#1D4ED8]">
                    I: {counts.I}
                  </span>
                  <span className="inline-flex items-center rounded-full border border-[#FECACA] bg-[#FEE2E2] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#B91C1C]">
                    A: {counts.A}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#CBD8EA] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#4F6A8C]">
                    <Keyboard className="h-3 w-3 text-[#2563EB]" />
                    Tekan H / S / I / A
                  </span>
                </div>
              </div>

              {/* Mobile One-Hand Attendance Rows (< md) — 4 inline quick-toggle pills (H/S/I/A) on the right */}
              <div className="divide-y divide-slate-100 bg-white md:hidden">
                {students.map((s, idx) => {
                  const current = draftEntries[s.id];
                  const pct = computeAttendancePercentage(classAttendance, s.id);
                  const activeColors: Record<AttendanceStatus, string> = {
                    H: 'bg-emerald-600 text-white border-emerald-700',
                    S: 'bg-amber-500 text-white border-amber-600',
                    I: 'bg-blue-600 text-white border-blue-700',
                    A: 'bg-rose-600 text-white border-rose-700',
                  };
                  return (
                    <div key={s.id} className="flex items-center justify-between gap-2.5 px-3.5 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900 leading-tight truncate">
                          <span className="mr-1.5 font-mono text-xs font-medium text-slate-400 tabular-nums">
                            {idx + 1}.
                          </span>
                          {s.nama}
                        </p>
                        <p className="mt-0.5 text-[11px] font-medium tabular-nums text-slate-500">
                          {pct !== null ? `Hadir ${pct}%` : s.nis || 'Belum direkap'}
                        </p>
                      </div>

                      <div
                        className="flex shrink-0 items-center gap-1"
                        role="radiogroup"
                        aria-label={`Status ${s.nama}`}
                      >
                        {STATUS_OPTIONS.map((opt) => {
                          const active = current === opt.code;
                          return (
                            <button
                              key={opt.code}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              title={opt.title}
                              onClick={() => setStudentStatus(s.id, opt.code)}
                              className={cn(
                                'inline-flex min-w-[36px] h-9 items-center justify-center rounded-lg border text-xs font-bold transition-colors active:scale-[0.94]',
                                active
                                  ? activeColors[opt.code]
                                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100',
                              )}
                            >
                              {opt.code}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Spreadsheet Table (>= md) */}
              <div className="hidden md:block overflow-auto max-h-[calc(100vh-300px)]">
                <table className="w-full min-w-[640px] border-collapse text-sm tabular-nums">
                  <thead className="sticky top-0 z-20 bg-[#F2F6FC]">
                    <tr className="border-b border-[#E2EBF6] text-left text-xs font-semibold text-[#4F6A8C]">
                      <th className="w-12 px-4 py-3 text-center">No</th>
                      <th className="sticky left-0 z-30 min-w-[230px] border-r border-[#E2EBF6] bg-[#F2F6FC] px-4 py-3">
                        Nama Siswa
                      </th>
                      <th className="w-28 px-4 py-3 text-center">Rekap Hadir</th>
                      <th className="w-60 px-5 py-3 text-right">Status Kehadiran</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF2F8] bg-white">
                    {students.map((s, idx) => {
                      const current = draftEntries[s.id];
                      const pct = computeAttendancePercentage(classAttendance, s.id);
                      const pctBadge =
                        pct === null
                          ? 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
                          : pct >= 85
                            ? 'border-[#BBF7D0] bg-[#DCFCE7] text-[#166534]'
                            : pct >= 70
                              ? 'border-[#F2C97D] bg-[#FEF3C7] text-[#9A5B0B]'
                              : 'border-[#FECACA] bg-[#FEE2E2] text-[#B91C1C]';
                      return (
                        <tr
                          key={s.id}
                          ref={(el) => {
                            attRowRefs.current[idx] = el;
                          }}
                          tabIndex={0}
                          onKeyDown={(e) => handleAttendanceRowKeyDown(e, s.id, idx)}
                          className={cn(
                            'group h-14 transition-colors hover:bg-[#F8FBFF] focus:bg-[#EFF6FF] focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#2563EB]/30',
                          )}
                        >
                          <td className="px-4 py-2 text-center text-xs font-semibold tabular-nums text-[#647E9E]">
                            {idx + 1}
                          </td>
                          <td className="sticky left-0 z-10 border-r border-[#EDF2F8] bg-white px-4 py-2 transition-colors group-hover:bg-[#F8FBFF] group-focus:bg-[#EFF6FF]">
                            <p className="max-w-[240px] truncate text-sm font-bold leading-tight text-[#0F2440]">
                              {s.nama}
                            </p>
                            <p className="mt-0.5 text-[11px] font-medium tabular-nums leading-tight text-[#647E9E]">
                              {s.nis || s.nisn || 'Tanpa NIS/NISN'}
                            </p>
                          </td>
                          <td className="px-4 py-2 text-center">
                            <span
                              className={cn(
                                'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold tabular-nums',
                                pctBadge,
                              )}
                            >
                              {pct !== null ? `${pct}%` : '—'}
                            </span>
                          </td>
                          <td className="px-5 py-2 text-right">
                            <div
                              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE6F3] bg-[#F2F6FC] p-1"
                              role="radiogroup"
                              aria-label={`Status ${s.nama}`}
                            >
                              {STATUS_OPTIONS.map((opt) => {
                                const active = current === opt.code;
                                return (
                                  <button
                                    key={opt.code}
                                    type="button"
                                    role="radio"
                                    aria-checked={active}
                                    title={opt.title}
                                    onClick={() => setStudentStatus(s.id, opt.code)}
                                    className={cn(
                                      'h-8 min-w-[38px] rounded-lg border px-2 text-xs font-extrabold transition-all',
                                      active
                                        ? opt.activeCls
                                        : cn('border-[#DCE6F3] bg-white text-[#4F6A8C]', opt.idleHoverCls),
                                    )}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Meeting Note Card */}
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 md:border-[#DCE6F3] bg-white p-4 md:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-[0_2px_10px_rgba(15,41,74,0.04)] sm:flex-row sm:items-end">
              <Field label="Catatan Kehadiran Pertemuan Ini" className="flex-1">
                <Input
                  value={attNotes}
                  onChange={(e) => {
                    setAttNotes(e.target.value);
                    persistAttendanceSnapshot(draftEntries, pertemuanKe, e.target.value);
                  }}
                  placeholder="Misal: 1 siswa izin mengikuti lomba kabupaten..."
                />
              </Field>
              <button
                type="button"
                onClick={saveAttendance}
                className="hidden md:inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-[0_4px_12px_rgba(37,99,235,0.24)] transition-all hover:bg-[#1D4ED8] shrink-0"
              >
                <CheckCheck className="h-4 w-4" />
                Konfirmasi Catatan
              </button>
            </div>

            {/* Mobile Sticky "Simpan Presensi" Bar above Bottom Nav */}
            <div className="fixed bottom-[calc(60px+env(safe-area-inset-bottom))] left-0 right-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md px-4 py-2.5 md:hidden shadow-[0_-4px_16px_rgba(15,23,42,0.06)]">
              <div className="flex items-center justify-between gap-3 max-w-screen-sm mx-auto">
                <div className="min-w-0 text-xs tabular-nums text-slate-600 font-semibold">
                  <span className="text-emerald-700">H:{counts.H}</span>
                  <span className="mx-1 text-slate-300">·</span>
                  <span className="text-amber-700">S:{counts.S}</span>
                  <span className="mx-1 text-slate-300">·</span>
                  <span className="text-blue-700">I:{counts.I}</span>
                  <span className="mx-1 text-slate-300">·</span>
                  <span className="text-rose-700">A:{counts.A}</span>
                </div>
                <button
                  type="button"
                  onClick={saveAttendance}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white active:scale-[0.98]"
                >
                  <CheckCheck className="h-4 w-4" />
                  Simpan Presensi
                </button>
              </div>
            </div>
          </div>
        )
      ) : (
        <div className="space-y-6">
          {/* Spacious 2-Column Journal Form Card */}
          <div className="overflow-hidden rounded-2xl border border-[#DCE6F3] bg-white shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D7E6FA] bg-[#EDF4FF] px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2563EB] text-white">
                  <NotebookPen className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-[#0F2440]">
                    {editingJournalId ? 'Edit Jurnal Mengajar' : 'Catat Jurnal Mengajar Baru'}
                  </h2>
                  <p className="text-xs text-[#4F6A8C]">
                    {activeClass ? `Kelas ${activeClass.nama} — ${activeClass.mapel}` : 'Pilih kelas terlebih dahulu'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {editingJournalId ? (
                  <button
                    type="button"
                    onClick={resetJournalForm}
                    className="rounded-xl border border-[#CBD8EA] bg-white px-3 py-2 text-xs font-semibold text-[#4F6A8C] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F2440]"
                  >
                    Batal Edit
                  </button>
                ) : null}

                <button
                  type="button"
                  disabled={journalAiBusy || !activeClass || (!journalForm.materiRingkas.trim() && !journalForm.objectiveId)}
                  onClick={() => void runJournalAI()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#F2C97D] bg-[#FFFBEB] px-3.5 py-2 text-xs font-semibold text-[#9A5B0B] transition-colors hover:bg-[#FEF3C7] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {journalAiBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D97706]" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-[#D97706]" />
                  )}
                  Rapikan dengan AI
                </button>

                <button
                  type="button"
                  onClick={saveJournal}
                  disabled={!activeClassId}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(37,99,235,0.24)] transition-all hover:bg-[#1D4ED8] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {editingJournalId ? 'Perbarui Jurnal' : 'Simpan Jurnal'}
                </button>
              </div>
            </div>

            <div className="p-6">
              {journalAiPreview ? (
                <div className="mb-6 space-y-3 rounded-2xl border border-[#F6D7A8] bg-[#FFF9EE] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-[#9A5B0B]">
                      <Sparkles className="h-4 w-4 text-[#D97706]" />
                      Pratinjau Draf Jurnal &amp; Refleksi AI (Belum Mengubah Formulir)
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setJournalAiPreview(null)}
                        className="rounded-lg px-2.5 py-1 text-xs font-semibold text-[#9A5B0B] hover:bg-[#FEF3C7]"
                      >
                        Tutup
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setJournalForm((prev) => ({
                            ...prev,
                            kegiatan: journalAiPreview.kegiatan || prev.kegiatan,
                            kendalaRefleksi: journalAiPreview.kendalaRefleksi || prev.kendalaRefleksi,
                            tindakLanjut: journalAiPreview.tindakLanjut || prev.tindakLanjut,
                          }));
                          setJournalAiPreview(null);
                          notify('Draf AI diterapkan ke formulir jurnal.', 'success');
                        }}
                        className="rounded-xl bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[#1D4ED8]"
                      >
                        Terapkan ke Formulir
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 text-xs text-[#243D5C] md:grid-cols-3">
                    <div className="rounded-xl border border-[#F6D7A8] bg-white p-3.5">
                      <p className="mb-1 font-bold text-[#0F2440]">Kegiatan Belajar</p>
                      <p className="leading-relaxed">{journalAiPreview.kegiatan || '—'}</p>
                    </div>
                    <div className="rounded-xl border border-[#F6D7A8] bg-white p-3.5">
                      <p className="mb-1 font-bold text-[#0F2440]">Kendala / Refleksi</p>
                      <p className="leading-relaxed">{journalAiPreview.kendalaRefleksi || '—'}</p>
                    </div>
                    <div className="rounded-xl border border-[#F6D7A8] bg-white p-3.5">
                      <p className="mb-1 font-bold text-[#0F2440]">Tindak Lanjut</p>
                      <p className="leading-relaxed">{journalAiPreview.tindakLanjut || '—'}</p>
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Tanggal">
                      <Input
                        type="date"
                        value={journalForm.tanggal}
                        onChange={(e) => setJournalForm({ ...journalForm, tanggal: e.target.value })}
                      />
                    </Field>
                    <Field label="Jam ke-">
                      <Input
                        value={journalForm.jamKe}
                        onChange={(e) => setJournalForm({ ...journalForm, jamKe: e.target.value })}
                        placeholder="1–2"
                      />
                    </Field>
                  </div>

                  <Field label={`Materi / ${db.settings.labels.tujuan} (dari Perangkat Ajar)`}>
                    <Select
                      value={journalForm.objectiveId}
                      onChange={(e) => {
                        const obj = classObjectives.find((o) => o.id === e.target.value);
                        setJournalForm((prev) => ({
                          ...prev,
                          objectiveId: e.target.value,
                          materiRingkas: obj ? obj.tujuanText.slice(0, 100) : prev.materiRingkas,
                        }));
                      }}
                    >
                      <option value="">— Pilih atau isi manual —</option>
                      {classObjectives.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.kode} — {o.tujuanText.slice(0, 60)}
                        </option>
                      ))}
                    </Select>
                  </Field>

                  {selectedTpResources.length > 0 ? (
                    <div className="space-y-2 rounded-xl border border-[#D4E3FA] bg-[#F0F6FF] p-3.5">
                      <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#1D4ED8]">
                        <Paperclip className="h-3.5 w-3.5" />
                        Bahan Ajar Terkait Siap Pakai ({selectedTpResources.length})
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {selectedTpResources.map((res) => {
                          const isOpenable = /^https?:\/\//i.test(res.urlOrDriveId) || res.urlOrDriveId.startsWith('data:');
                          return isOpenable ? (
                            <a
                              key={res.id}
                              href={res.urlOrDriveId}
                              target="_blank"
                              rel="noopener noreferrer"
                              download={res.urlOrDriveId.startsWith('data:') ? res.fileName || res.title : undefined}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#BFDBFE] bg-white px-2.5 py-1 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-[#DBEAFE]"
                            >
                              {res.title}
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            <span
                              key={res.id}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#DCE6F3] bg-white px-2.5 py-1 text-xs font-medium text-[#334E6F]"
                            >
                              {res.title}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  <Field label="Ringkasan Materi / Topik" required>
                    <Input
                      value={journalForm.materiRingkas}
                      onChange={(e) => setJournalForm({ ...journalForm, materiRingkas: e.target.value })}
                      placeholder="Pokok bahasan pertemuan ini"
                    />
                  </Field>

                  <Field label="Ringkasan Kegiatan Belajar">
                    <Textarea
                      rows={4}
                      value={journalForm.kegiatan}
                      onChange={(e) => setJournalForm({ ...journalForm, kegiatan: e.target.value })}
                      placeholder="Jelaskan alur singkat aktivitas siswa di kelas..."
                    />
                  </Field>
                </div>

                <div className="space-y-4">
                  <Field label="Catatan Kendala / Refleksi Kelas">
                    <Textarea
                      rows={3}
                      value={journalForm.kendalaRefleksi}
                      onChange={(e) => setJournalForm({ ...journalForm, kendalaRefleksi: e.target.value })}
                      placeholder="Kendala siswa, pemahaman materi, atau dinamika kelas..."
                    />
                  </Field>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label="Tindak Lanjut">
                      <Input
                        value={journalForm.tindakLanjut}
                        onChange={(e) => setJournalForm({ ...journalForm, tindakLanjut: e.target.value })}
                        placeholder="Rencana penguatan pertemuan berikutnya"
                      />
                    </Field>
                    <Field label="Keterlaksanaan">
                      <Select
                        value={journalForm.keterlaksanaan}
                        onChange={(e) =>
                          setJournalForm({
                            ...journalForm,
                            keterlaksanaan: e.target.value as 'Tuntas' | 'Sebagian' | 'Belum',
                          })
                        }
                      >
                        <option value="Tuntas">Tuntas Sesuai Rencana</option>
                        <option value="Sebagian">Sebagian (Lanjut Pertemuan Berikut)</option>
                        <option value="Belum">Belum Terlaksana</option>
                      </Select>
                    </Field>
                  </div>

                  {/* Drag-and-Drop Photo Zone */}
                  <div className="space-y-1.5">
                    <span className="block text-xs font-semibold text-[#183153]">Foto Dokumentasi Kelas (Opsional)</span>
                    <input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
                    {journalForm.fotoDataUrl ? (
                      <div className="relative flex flex-wrap items-center gap-4 rounded-2xl border border-[#DCE6F3] bg-[#F8FBFF] p-3.5">
                        <img
                          src={journalForm.fotoDataUrl}
                          alt="Pratinjau dokumentasi"
                          className="h-24 w-32 shrink-0 rounded-xl border border-[#DCE6F3] object-cover shadow-xs"
                        />
                        <div className="min-w-0 space-y-2">
                          <p className="text-xs font-bold text-[#0F2440]">Foto siap disimpan ke jurnal</p>
                          <div className="flex items-center gap-2">
                            <Button size="sm" variant="secondary" onClick={() => photoRef.current?.click()}>
                              <ImagePlus className="h-3.5 w-3.5" />
                              Ganti
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => setConfirmDeletePhoto(true)}
                            >
                              <X className="h-3.5 w-3.5" />
                              Hapus
                            </Button>
                          </div>
                        </div>
                        {confirmDeletePhoto ? (
                          <ConfirmBar
                            title="Hapus Foto Jurnal"
                            message="Hapus lampiran foto dari formulir jurnal ini?"
                            onCancel={() => setConfirmDeletePhoto(false)}
                            onConfirm={() => {
                              setJournalForm((prev) => ({ ...prev, fotoDataUrl: '' }));
                              setConfirmDeletePhoto(false);
                            }}
                          />
                        ) : null}
                      </div>
                    ) : (
                      <div
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDragActive(true);
                        }}
                        onDragLeave={() => setDragActive(false)}
                        onDrop={async (e) => {
                          e.preventDefault();
                          setDragActive(false);
                          await processPhotoFile(e.dataTransfer.files?.[0]);
                        }}
                        onClick={() => photoRef.current?.click()}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') photoRef.current?.click();
                        }}
                        className={cn(
                          'flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-4 py-8 text-center transition-colors',
                          dragActive
                            ? 'border-[#2563EB] bg-[#EFF6FF]'
                            : 'border-[#93B8EA] bg-[#F8FBFF] hover:border-[#2563EB] hover:bg-[#EFF6FF]',
                        )}
                      >
                        <div className="mb-2.5 flex h-11 w-11 items-center justify-center rounded-xl bg-[#D6E7FF] text-[#2563EB]">
                          <UploadCloud className="h-5 w-5" />
                        </div>
                        <p className="text-xs font-bold text-[#0F2440]">
                          Tarik &amp; lepas foto di sini, atau klik untuk memilih
                        </p>
                        <p className="mt-1 text-[11px] text-[#647E9E]">JPG / PNG otomatis dikompresi agar ringan</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {pendingDeleteJournal ? (
            <ConfirmBar
              message={`Hapus jurnal tanggal ${formatTanggalID(pendingDeleteJournal.tanggal)}?`}
              onConfirm={() => {
                onUpdate((prev) => ({
                  ...prev,
                  journals: prev.journals.filter((j) => j.id !== pendingDeleteJournal.id),
                }));
                setPendingDeleteJournal(null);
                notify('Entri jurnal dihapus.', 'info');
              }}
              onCancel={() => setPendingDeleteJournal(null)}
            />
          ) : null}

          {/* Journal History List */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-[#2563EB]" />
                <h2 className="text-sm sm:text-base font-bold text-[#0F2440]">
                  Riwayat Jurnal Mengajar
                </h2>
                <span className="inline-flex items-center rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#1D4ED8]">
                  {classJournals.length}
                </span>
              </div>
            </div>

            {classJournals.length === 0 ? (
              <div className="rounded-2xl border border-[#DCE6F3] bg-white p-4 shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
                <EmptyState
                  icon={<ClipboardCheck className="h-5 w-5 text-[#2563EB]" />}
                  title="Belum ada riwayat jurnal"
                  description="Isi formulir di atas untuk menyimpan catatan pembelajaran pertama kelas ini."
                />
              </div>
            ) : (
              <div className="space-y-3">
                {classJournals.map((j) => {
                  const obj = db.objectives.find((o) => o.id === j.objectiveId);
                  const attSum = computeAttendanceSummaryForDate(j.classId, j.tanggal) || j.attendanceSummary;
                  const statusBadgeCls =
                    j.keterlaksanaan === 'Tuntas'
                      ? 'border-[#BBF7D0] bg-[#DCFCE7] text-[#166534]'
                      : j.keterlaksanaan === 'Sebagian'
                        ? 'border-[#F2C97D] bg-[#FEF3C7] text-[#9A5B0B]'
                        : 'border-[#FECACA] bg-[#FEE2E2] text-[#B91C1C]';

                  return (
                    <div
                      key={j.id}
                      className="flex flex-col gap-3.5 md:gap-4 rounded-2xl border border-slate-200/80 md:border-[#DCE6F3] bg-white p-4 md:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-[0_2px_10px_rgba(15,41,74,0.04)] transition-all hover:border-slate-300 md:hover:border-[#BBD4F7] sm:flex-row sm:justify-between"
                    >
                      <div className="min-w-0 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-[#334E6F]">
                            <CalendarDays className="h-3 w-3 text-[#2563EB]" />
                            {formatTanggalID(j.tanggal)}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-white px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#4F6A8C]">
                            <Clock3 className="h-3 w-3 text-[#647E9E]" />
                            Jam ke-{j.jamKe}
                          </span>
                          {obj ? (
                            <span className="inline-flex items-center rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-[#1D4ED8]">
                              {obj.kode}
                            </span>
                          ) : null}
                          {j.keterlaksanaan ? (
                            <span
                              className={cn(
                                'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold',
                                statusBadgeCls,
                              )}
                            >
                              {j.keterlaksanaan}
                            </span>
                          ) : null}
                          {attSum ? (
                            <span className="inline-flex items-center rounded-full border border-[#DDD0FA] bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-[#5B21B6]">
                              H:{attSum.H} · S:{attSum.S} · I:{attSum.I} · A:{attSum.A}
                            </span>
                          ) : null}
                        </div>

                        <h3 className="text-sm sm:text-[15px] font-bold text-[#0F2440]">{j.materiRingkas}</h3>

                        {j.kegiatan ? (
                          <p className="text-xs sm:text-sm leading-relaxed text-[#334E6F]">{j.kegiatan}</p>
                        ) : null}

                        {j.kendalaRefleksi || j.tindakLanjut ? (
                          <div className="space-y-1 rounded-xl border border-[#EDF2F8] bg-[#F8FBFF] px-3.5 py-2.5 text-xs text-[#4F6A8C]">
                            {j.kendalaRefleksi ? (
                              <p>
                                <strong className="text-[#183153]">Refleksi:</strong> {j.kendalaRefleksi}
                              </p>
                            ) : null}
                            {j.tindakLanjut ? (
                              <p>
                                <strong className="text-[#183153]">Tindak lanjut:</strong> {j.tindakLanjut}
                              </p>
                            ) : null}
                          </div>
                        ) : null}

                        {j.objectiveId
                          ? (() => {
                              const linkedPlanIds = new Set(
                                db.lessonPlans.filter((p) => p.objectiveId === j.objectiveId).map((p) => p.id),
                              );
                              const linked = (db.teachingResources || []).filter(
                                (r) => r.tpId === j.objectiveId || (r.lessonPlanId && linkedPlanIds.has(r.lessonPlanId)),
                              );
                              if (linked.length === 0) return null;
                              return (
                                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                  {linked.map((res) => {
                                    const isOpenable =
                                      /^https?:\/\//i.test(res.urlOrDriveId) || res.urlOrDriveId.startsWith('data:');
                                    return isOpenable ? (
                                      <a
                                        key={res.id}
                                        href={res.urlOrDriveId}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        download={res.urlOrDriveId.startsWith('data:') ? res.fileName || res.title : undefined}
                                        className="inline-flex items-center gap-1 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8] transition-colors hover:bg-[#DBEAFE]"
                                      >
                                        <Paperclip className="h-3 w-3" />
                                        {res.title}
                                      </a>
                                    ) : (
                                      <span
                                        key={res.id}
                                        className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]"
                                      >
                                        {res.title}
                                      </span>
                                    );
                                  })}
                                </div>
                              );
                            })()
                          : null}

                        {j.fotoDataUrl ? (
                          <img
                            src={j.fotoDataUrl}
                            alt={`Dokumentasi kelas ${activeClass?.nama || ''}`}
                            referrerPolicy="no-referrer"
                            className="mt-2 h-28 w-auto rounded-xl border border-[#DCE6F3] object-cover shadow-xs"
                          />
                        ) : null}
                      </div>

                      <div className="flex shrink-0 items-center md:items-start gap-2 md:gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEditJournal(j)}
                          aria-label="Edit jurnal"
                          className="inline-flex h-10 w-10 md:h-auto md:w-auto items-center justify-center rounded-xl border border-slate-200 md:border-[#DCE6F3] bg-slate-50 md:bg-[#F8FBFF] md:p-2 text-slate-600 md:text-[#4F6A8C] transition-colors hover:bg-slate-100 md:hover:border-[#BFDBFE] md:hover:bg-[#EFF6FF] md:hover:text-[#1D4ED8]"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteJournal(j)}
                          aria-label="Hapus jurnal"
                          className="inline-flex h-10 w-10 md:h-auto md:w-auto items-center justify-center rounded-xl border border-slate-200 md:border-[#DCE6F3] bg-slate-50 md:bg-[#F8FBFF] md:p-2 text-slate-500 md:text-[#647E9E] transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 md:hover:border-[#FECACA] md:hover:bg-[#FEE2E2] md:hover:text-[#B91C1C]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
