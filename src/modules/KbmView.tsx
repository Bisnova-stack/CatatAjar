import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCheck, ClipboardCheck, ExternalLink, ImagePlus, Loader2, Paperclip, Pencil, Sparkles, Trash2, UploadCloud, X } from 'lucide-react';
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
  ActionMenu,
  Button,
  Card,
  ConfirmBar,
  EmptyState,
  Field,
  Input,
  SegmentedTabs,
  Select,
  StatusBadge,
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

const STATUS_OPTIONS: Array<{ code: AttendanceStatus; label: string; title: string; activeCls: string }> = [
  { code: 'H', label: 'H', title: 'Hadir (Tekan H)', activeCls: 'bg-[#0E8A55] text-[#F0F6FF] border-[#0E6B40] shadow-2xs' },
  { code: 'S', label: 'S', title: 'Sakit (Tekan S)', activeCls: 'bg-[#D97706] text-[#F0F6FF] border-[#B45309] shadow-2xs' },
  { code: 'I', label: 'I', title: 'Izin (Tekan I)', activeCls: 'bg-[#1D4ED8] text-[#F0F6FF] border-[#1E40AF] shadow-2xs' },
  { code: 'A', label: 'A', title: 'Alfa (Tekan A)', activeCls: 'bg-[#B91C1C] text-[#F0F6FF] border-[#991B1B] shadow-2xs' },
];

export const KbmView: React.FC<KbmViewProps> = ({ db, initialTab, initialClassId, onUpdate, notify }) => {
  const [tab, setTab] = useState<string>(initialTab || 'presensi');
  const [selectedClassId, setSelectedClassId] = useState<string>(initialClassId || db.classes[0]?.id || '');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayISO());
  const [pertemuanKe, setPertemuanKe] = useState<string>('1');
  const [attNotes, setAttNotes] = useState<string>('');
  const [draftEntries, setDraftEntries] = useState<Record<string, AttendanceStatus>>({});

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
      // Automatically mark linked Modul Ajar/RPP as 'Dipakai di Kelas' when a journal uses its TP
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

  const classAvgPct = computeAttendancePercentage(classAttendance);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F2440]">KBM &amp; Presensi</h1>
          <p className="mt-1 text-sm text-[#4F6A8C]">
            Catat kehadiran cepat per pertemuan, isi jurnal mengajar digital, dan ekspor rekap.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <ActionMenu
            items={[
              {
                label: 'Ekspor Rekap Excel (.xlsx)',
                onClick: () =>
                  activeClass &&
                  exportAttendanceAndJournalXlsx(activeClass, students, classAttendance, classJournals, classObjectives),
                disabled: !activeClass,
              },
              {
                label: 'Cetak Rekap PDF',
                onClick: () =>
                  activeClass &&
                  exportAttendanceAndJournalPdf(activeClass, students, classAttendance, classJournals, db.settings),
                disabled: !activeClass,
              },
            ]}
          />
          {tab === 'presensi' ? (
            <Button variant="primary" onClick={markAllPresent} disabled={!activeClassId || students.length === 0}>
              <CheckCheck className="h-4 w-4" />
              Tandai Semua Hadir
            </Button>
          ) : (
            <Button variant="primary" onClick={saveJournal} disabled={!activeClassId}>
              {editingJournalId ? 'Perbarui Jurnal' : 'Simpan Jurnal'}
            </Button>
          )}
        </div>
      </div>

      {/* Quick Control Header */}
      <Card className="p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedTabs
            tabs={[
              { id: 'presensi', label: 'Presensi Pertemuan' },
              { id: 'jurnal', label: 'Jurnal Mengajar', count: classJournals.length },
            ]}
            active={tab}
            onChange={setTab}
          />
          <div className="w-52">
            <Select value={activeClassId} onChange={(e) => setSelectedClassId(e.target.value)} aria-label="Pilih kelas">
              {db.classes.length === 0 ? <option value="">Belum ada kelas</option> : null}
              {db.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  Kelas {c.nama} — {c.mapel}
                </option>
              ))}
            </Select>
          </div>
          {tab === 'presensi' ? (
            <div className="w-40">
              <Input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                aria-label="Tanggal presensi"
              />
            </div>
          ) : null}
        </div>
        {tab === 'presensi' && students.length > 0 ? (
          <span className="text-xs text-[#4F6A8C] whitespace-nowrap">
            Tekan H / S / I / A di baris siswa · Tersimpan otomatis
          </span>
        ) : null}
      </Card>

      {activeCalendarAlert ? (
        <div className="flex items-start gap-2.5 rounded-lg border border-[#F2CA7E] bg-[#FDECC8]/70 px-4 py-2.5 text-xs text-[#8A4B08]">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            Tanggal yang dipilih bertepatan dengan agenda{' '}
            <strong>{activeCalendarAlert.jenis}: {activeCalendarAlert.judul}</strong> pada Kalender Akademik.
          </span>
        </div>
      ) : null}

      {tab === 'presensi' ? (
        students.length === 0 ? (
          <EmptyState
            icon={<ClipboardCheck className="h-5 w-5" />}
            title="Belum ada siswa untuk presensi"
            description="Tambahkan atau impor daftar siswa di menu Kelas & Jadwal terlebih dahulu."
          />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <StatusBadge tone="emerald">Hadir: {counts.H}</StatusBadge>
                <StatusBadge tone="amber">Sakit: {counts.S}</StatusBadge>
                <StatusBadge tone="amber">Izin: {counts.I}</StatusBadge>
                <StatusBadge tone="rose">Alpa: {counts.A}</StatusBadge>
                {classAvgPct !== null ? (
                  <StatusBadge tone="slate">Rata-rata Kelas: {classAvgPct}%</StatusBadge>
                ) : null}
              </div>
              <div className="flex items-center gap-2 text-xs text-[#334E6F]">
                <span>Pertemuan ke-</span>
                <Input
                  type="number"
                  min={1}
                  value={pertemuanKe}
                  onChange={(e) => {
                    setPertemuanKe(e.target.value);
                    persistAttendanceSnapshot(draftEntries, e.target.value, attNotes);
                  }}
                  className="sheet-input w-20 min-h-[34px] py-1 text-center font-mono tabular-nums"
                />
              </div>
            </div>

            <Card className="overflow-hidden">
              <div className="overflow-auto max-h-[calc(100vh-300px)]">
                <table className="w-full min-w-[640px] text-sm border-collapse tabular-nums">
                  <thead className="sticky top-0 z-20 bg-[#DCE7F5]">
                    <tr className="border-b border-[#BFD2EA] text-left text-xs font-medium text-[#4F6A8C]">
                      <th className="px-3 py-2.5 w-12 text-center">No</th>
                      <th className="sticky left-0 z-30 bg-[#DCE7F5] px-3 py-2.5 border-r border-[#BFD2EA] min-w-[220px]">
                        Nama Siswa
                      </th>
                      <th className="px-3 py-2.5 w-28 text-right">Rekap Hadir</th>
                      <th className="px-3 py-2.5 w-56 text-right">Status Kehadiran</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#BFD2EA] bg-[#F2F6FC]">
                    {students.map((s, idx) => {
                      const current = draftEntries[s.id];
                      const pct = computeAttendancePercentage(classAttendance, s.id);
                      return (
                        <tr
                          key={s.id}
                          ref={(el) => {
                            attRowRefs.current[idx] = el;
                          }}
                          tabIndex={0}
                          onKeyDown={(e) => handleAttendanceRowKeyDown(e, s.id, idx)}
                          className={cn(
                            'group h-12 hover:bg-[#D5E5FA]/80 focus:bg-[#CFE1F9] focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#1D4ED8]/35 transition-colors',
                            idx % 2 === 1 ? 'bg-[#E9F0FA]' : 'bg-[#F2F6FC]',
                          )}
                        >
                          <td className="px-3 py-2 text-center font-mono tabular-nums text-xs text-[#4F6A8C]">
                            {idx + 1}
                          </td>
                          <td
                            className={cn(
                              'sticky left-0 z-10 group-hover:bg-[#D5E5FA] group-focus:bg-[#CFE1F9] px-3 py-2 border-r border-[#BFD2EA]',
                              idx % 2 === 1 ? 'bg-[#E9F0FA]' : 'bg-[#F2F6FC]',
                            )}
                          >
                            <p className="font-medium text-[#0F2440] leading-tight truncate max-w-[220px]">{s.nama}</p>
                            <p className="text-[11px] text-[#4F6A8C] font-mono tabular-nums leading-tight mt-0.5">
                              {s.nis || s.nisn || '-'}
                            </p>
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-xs font-medium text-[#243D5C]">
                            {pct !== null ? `${pct}%` : '—'}
                          </td>
                          <td className="px-3 py-1.5 text-right">
                            <div
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D3E1F4] p-1 border border-[#94B2D8]"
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
                                      'h-7 min-w-[36px] px-2 rounded-md border text-xs font-bold transition-colors',
                                      active
                                        ? opt.activeCls
                                        : 'border-[#94B2D8] bg-[#EBF2FB] text-[#334E6F] hover:border-[#1D4ED8] hover:bg-[#D5E5FA] hover:text-[#1E40AF]',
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
            </Card>

            <Card className="p-4 flex flex-col gap-3 sm:flex-row sm:items-end">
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
              <Button variant="secondary" onClick={saveAttendance}>
                Konfirmasi Catatan
              </Button>
            </Card>
          </div>
        )
      ) : (
        <div className="space-y-6">
          {/* Spacious 2-Column Journal Form */}
          <Card className="p-6">
            <div className="flex items-center justify-between border-b border-[#BFD2EA] pb-3.5 mb-5">
              <div>
                <h2 className="text-sm font-semibold text-[#0F2440]">
                  {editingJournalId ? 'Edit Jurnal Mengajar' : 'Catat Jurnal Mengajar Baru'}
                </h2>
                <p className="text-xs text-[#4F6A8C] mt-0.5">
                  {activeClass ? `Kelas ${activeClass.nama} — ${activeClass.mapel}` : 'Pilih kelas terlebih dahulu'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {editingJournalId ? (
                  <Button size="sm" variant="ghost" onClick={resetJournalForm}>
                    Batal Edit
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="ai"
                  disabled={journalAiBusy || !activeClass || (!journalForm.materiRingkas.trim() && !journalForm.objectiveId)}
                  onClick={async () => {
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
                  }}
                >
                  {journalAiBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                  Rapikan dengan AI
                </Button>
                <Button size="sm" variant="secondary" onClick={saveJournal} disabled={!activeClassId}>
                  {editingJournalId ? 'Perbarui Jurnal' : 'Simpan Jurnal'}
                </Button>
              </div>
            </div>

            {journalAiPreview ? (
              <div className="mb-5 rounded-xl border border-[#EAB85D] bg-[#FCEFD2] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="text-xs font-bold text-[#8A4B08] flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5" />
                    Pratinjau Draf Jurnal &amp; Refleksi AI (Belum Mengubah Formulir)
                  </p>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setJournalAiPreview(null)}>
                      Tutup
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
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
                    >
                      Terapkan ke Formulir
                    </Button>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs text-[#243D5C]">
                  <div className="rounded-lg border border-[#F2CA7E] bg-[#F2F6FC] p-3">
                    <p className="font-semibold text-[#0F2440] mb-1">Kegiatan Belajar</p>
                    <p className="leading-relaxed">{journalAiPreview.kegiatan || '—'}</p>
                  </div>
                  <div className="rounded-lg border border-[#F2CA7E] bg-[#F2F6FC] p-3">
                    <p className="font-semibold text-[#0F2440] mb-1">Kendala / Refleksi</p>
                    <p className="leading-relaxed">{journalAiPreview.kendalaRefleksi || '—'}</p>
                  </div>
                  <div className="rounded-lg border border-[#F2CA7E] bg-[#F2F6FC] p-3">
                    <p className="font-semibold text-[#0F2440] mb-1">Tindak Lanjut</p>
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
                  <div className="rounded-lg border border-[#93B8EA]/80 bg-[#D5E5FA]/40 p-3 space-y-2">
                    <p className="text-[11px] font-semibold text-[#1E40AF] flex items-center gap-1.5">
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
                            className="inline-flex items-center gap-1 rounded-md border border-[#93B8EA] bg-[#F2F6FC] px-2.5 py-1 text-xs font-medium text-[#1E40AF] hover:bg-[#D5E5FA]"
                          >
                            {res.title}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span
                            key={res.id}
                            className="inline-flex items-center gap-1 rounded-md border border-[#BFD2EA] bg-[#F2F6FC] px-2.5 py-1 text-xs text-[#243D5C]"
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

                {/* Minimal Drag-and-Drop Photo Zone */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-[#243D5C]">Foto Dokumentasi Kelas (Opsional)</span>
                  <input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
                  {journalForm.fotoDataUrl ? (
                    <div className="relative rounded-xl border border-[#BFD2EA] bg-[#DCE7F5] p-3 flex items-center gap-4">
                      <img
                        src={journalForm.fotoDataUrl}
                        alt="Pratinjau dokumentasi"
                        className="h-24 w-32 rounded-lg border border-[#BFD2EA] object-cover shrink-0"
                      />
                      <div className="space-y-2 min-w-0">
                        <p className="text-xs font-medium text-[#243D5C]">Foto siap disimpan ke jurnal</p>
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
                        'flex flex-col items-center justify-center rounded-xl border border-dashed px-4 py-8 text-center cursor-pointer',
                        dragActive
                          ? 'border-[#1D4ED8] bg-[#D5E5FA]/60'
                          : 'border-[#94B2D8] bg-[#DCE7F5]/60 hover:bg-[#DCE7F5] hover:border-[#647E9E]',
                      )}
                    >
                      <UploadCloud className="h-6 w-6 text-[#647E9E] mb-2" />
                      <p className="text-xs font-medium text-[#243D5C]">
                        Tarik &amp; lepas foto di sini, atau klik untuk memilih
                      </p>
                      <p className="text-[11px] text-[#647E9E] mt-1">JPG / PNG otomatis dikompresi agar ringan</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </Card>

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

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#0F2440]">Riwayat Jurnal Mengajar ({classJournals.length})</h2>
              <div className="w-44">
                <Select
                  value={journalMonthFilter}
                  onChange={(e) => setJournalMonthFilter(e.target.value)}
                  className="min-h-[34px] py-1 text-xs"
                  aria-label="Filter bulan jurnal"
                >
                  <option value="all">Semua Bulan</option>
                  {['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'].map((mm, idx) => (
                    <option key={mm} value={mm}>
                      {['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'][idx]}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            {classJournals.length === 0 ? (
              <EmptyState
                icon={<ClipboardCheck className="h-5 w-5" />}
                title="Belum ada riwayat jurnal"
                description="Isi formulir di atas untuk menyimpan catatan pembelajaran pertama kelas ini."
              />
            ) : (
              <div className="space-y-3">
                {classJournals.map((j) => {
                  const obj = db.objectives.find((o) => o.id === j.objectiveId);
                  const attSum = computeAttendanceSummaryForDate(j.classId, j.tanggal) || j.attendanceSummary;
                  return (
                    <Card key={j.id} className="p-5 flex flex-col gap-3 sm:flex-row sm:justify-between">
                      <div className="space-y-2 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge tone="slate">{formatTanggalID(j.tanggal)}</StatusBadge>
                          <span className="text-xs text-[#4F6A8C] font-mono tabular-nums">Jam ke-{j.jamKe}</span>
                          {obj ? <StatusBadge tone="emerald">{obj.kode}</StatusBadge> : null}
                          {j.keterlaksanaan ? (
                            <StatusBadge tone={j.keterlaksanaan === 'Tuntas' ? 'emerald' : j.keterlaksanaan === 'Sebagian' ? 'amber' : 'rose'}>
                              {j.keterlaksanaan}
                            </StatusBadge>
                          ) : null}
                          {attSum ? (
                            <StatusBadge tone="blue">
                              H:{attSum.H} S:{attSum.S} I:{attSum.I} A:{attSum.A}
                            </StatusBadge>
                          ) : null}
                        </div>
                        <h3 className="text-sm font-semibold text-[#0F2440]">{j.materiRingkas}</h3>
                        {j.kegiatan ? <p className="text-sm text-[#334E6F] leading-relaxed">{j.kegiatan}</p> : null}
                        {j.kendalaRefleksi ? (
                          <p className="text-xs text-[#4F6A8C]">
                            <strong className="text-[#243D5C]">Refleksi:</strong> {j.kendalaRefleksi}
                          </p>
                        ) : null}
                        {j.tindakLanjut ? (
                          <p className="text-xs text-[#4F6A8C]">
                            <strong className="text-[#243D5C]">Tindak lanjut:</strong> {j.tindakLanjut}
                          </p>
                        ) : null}
                        {j.objectiveId ? (() => {
                          const linkedPlanIds = new Set(
                            db.lessonPlans.filter((p) => p.objectiveId === j.objectiveId).map((p) => p.id),
                          );
                          const linked = (db.teachingResources || []).filter(
                            (r) => r.tpId === j.objectiveId || (r.lessonPlanId && linkedPlanIds.has(r.lessonPlanId)),
                          );
                          if (linked.length === 0) return null;
                          return (
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              {linked.map((res) => {
                                const isOpenable = /^https?:\/\//i.test(res.urlOrDriveId) || res.urlOrDriveId.startsWith('data:');
                                return isOpenable ? (
                                  <a
                                    key={res.id}
                                    href={res.urlOrDriveId}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    download={res.urlOrDriveId.startsWith('data:') ? res.fileName || res.title : undefined}
                                    className="inline-flex items-center gap-1 rounded-full border border-[#93B8EA] bg-[#D5E5FA] px-2.5 py-0.5 text-[11px] font-medium text-[#1E40AF] hover:bg-[#C4DCFA]"
                                  >
                                    <Paperclip className="h-3 w-3" />
                                    {res.title}
                                  </a>
                                ) : (
                                  <StatusBadge key={res.id} tone="slate">
                                    {res.title}
                                  </StatusBadge>
                                );
                              })}
                            </div>
                          );
                        })() : null}
                        {j.fotoDataUrl ? (
                          <img
                            src={j.fotoDataUrl}
                            alt={`Dokumentasi kelas ${activeClass?.nama || ''}`}
                            referrerPolicy="no-referrer"
                            className="mt-2 h-28 w-auto rounded-lg border border-[#BFD2EA] object-cover"
                          />
                        ) : null}
                      </div>
                      <div className="flex items-start gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditJournal(j)}
                          aria-label="Edit jurnal"
                          className="rounded-lg p-1.5 text-[#4F6A8C] hover:bg-[#D3E1F4] hover:text-[#0F2440]"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteJournal(j)}
                          aria-label="Hapus jurnal"
                          className="rounded-lg p-1.5 text-[#647E9E] hover:bg-[#FADAD8] hover:text-[#8B1E1E]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </Card>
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
