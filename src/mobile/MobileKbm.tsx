import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCheck,
  Edit3,
  FileSpreadsheet,
  Printer,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AppDatabase,
  AttendanceRecord,
  AttendanceStatus,
  TeachingJournal,
  ToastMessage,
} from '../types/app';
import {
  compressImageToDataUrl,
  computeAttendancePercentage,
  formatTanggalID,
  getParallelObjectivesForClass,
  getTodayISO,
  uid,
} from '../utils/grades';
import {
  exportAttendanceAndJournalPdf,
  exportAttendanceAndJournalXlsx,
} from '../services/exportService';
import { draftTeachingJournalAI } from '../services/aiService';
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
  mIconBtnCls,
  mIconDangerBtnCls,
  mInputCls,
  mLabelCls,
  mSelectCls,
  mTextareaCls,
} from './ui';

interface MobileKbmProps {
  db: AppDatabase;
  initialTab?: string;
  initialClassId?: string;
  onSelectClass?: (classId: string) => void;
  onTabChange?: (tab: string) => void;
  onUpdate: (updater: (prev: AppDatabase) => AppDatabase) => void;
  notify: (title: string, tone?: ToastMessage['tone']) => void;
}

const STATUS_OPTS: Array<{ code: AttendanceStatus; activeCls: string }> = [
  { code: 'H', activeCls: 'border-emerald-600 bg-emerald-600 text-white' },
  { code: 'S', activeCls: 'border-sky-600 bg-sky-600 text-white' },
  { code: 'I', activeCls: 'border-amber-500 bg-amber-500 text-white' },
  { code: 'A', activeCls: 'border-red-600 bg-red-600 text-white' },
];

export const MobileKbm: React.FC<MobileKbmProps> = ({
  db,
  initialTab,
  initialClassId,
  onSelectClass,
  onTabChange,
  onUpdate,
  notify,
}) => {
  const [tab, setTab] = useState<'presensi' | 'jurnal'>(
    initialTab === 'jurnal' ? 'jurnal' : 'presensi',
  );
  const [journalMode, setJournalMode] = useState<'riwayat' | 'form'>('riwayat');
  const [classId, setClassId] = useState<string>(
    initialClassId && db.classes.some((c) => c.id === initialClassId)
      ? initialClassId
      : db.classes[0]?.id || '',
  );
  const [tanggal, setTanggal] = useState<string>(getTodayISO());
  const [pertemuanKe, setPertemuanKe] = useState<number>(1);
  const [catatan, setCatatan] = useState<string>('');
  const [entries, setEntries] = useState<Record<string, AttendanceStatus>>({});
  const [filterOpen, setFilterOpen] = useState(false);
  const [confirmUnmarkedOpen, setConfirmUnmarkedOpen] = useState(false);

  // Journal form state
  const [editingJournalId, setEditingJournalId] = useState<string | null>(null);
  const [jForm, setJForm] = useState({
    jamKe: '1-2',
    objectiveId: '',
    materiRingkas: '',
    kegiatan: '',
    kendalaRefleksi: '',
    tindakLanjut: '',
    keterlaksanaan: 'Tuntas' as 'Tuntas' | 'Sebagian' | 'Belum',
    fotoDataUrl: '',
  });
  const [aiBusy, setAiBusy] = useState(false);
  const [deleteJournalId, setDeleteJournalId] = useState<string | null>(null);
  const photoRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialTab === 'jurnal' || initialTab === 'presensi') {
      setTab(initialTab);
      if (initialTab === 'jurnal') setJournalMode('riwayat');
    }
  }, [initialTab]);

  useEffect(() => {
    if (initialClassId && db.classes.some((c) => c.id === initialClassId)) {
      setClassId(initialClassId);
    }
  }, [initialClassId, db.classes]);

  const handleTabChange = (next: 'presensi' | 'jurnal') => {
    setTab(next);
    if (next === 'jurnal') setJournalMode('riwayat');
    onTabChange?.(next);
  };

  const handleClassChange = (nextId: string) => {
    setClassId(nextId);
    onSelectClass?.(nextId);
  };

  const activeClassId =
    db.classes.some((c) => c.id === classId) ? classId : db.classes[0]?.id || '';
  const activeClass = useMemo(
    () => db.classes.find((c) => c.id === activeClassId),
    [db.classes, activeClassId],
  );

  const students = useMemo(
    () =>
      db.students
        .filter((s) => s.classId === activeClassId)
        .sort((a, b) => a.nama.localeCompare(b.nama)),
    [db.students, activeClassId],
  );

  const classAttendance = useMemo(
    () => db.attendance.filter((a) => a.classId === activeClassId),
    [db.attendance, activeClassId],
  );

  const classJournals = useMemo(
    () =>
      db.journals
        .filter((j) => j.classId === activeClassId)
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
    [db.journals, activeClassId],
  );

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

  const objMap = useMemo(() => new Map(db.objectives.map((o) => [o.id, o])), [db.objectives]);

  // Sync draft attendance when class/date changes
  useEffect(() => {
    const existing = db.attendance.find(
      (a) => a.classId === activeClassId && a.tanggal === tanggal,
    );
    if (existing) {
      setEntries({ ...existing.entries });
      setPertemuanKe(existing.pertemuanKe || 1);
      setCatatan(existing.catatan || '');
    } else {
      setEntries({});
      setPertemuanKe(classAttendance.length + 1);
      setCatatan('');
    }
  }, [activeClassId, tanggal, db.attendance, classAttendance.length]);

  const counts = useMemo(() => {
    const c = { H: 0, S: 0, I: 0, A: 0 };
    students.forEach((s) => {
      const st = entries[s.id];
      if (st) c[st] += 1;
    });
    return c;
  }, [students, entries]);

  const setStatus = (studentId: string, status: AttendanceStatus) => {
    setEntries((prev) => ({ ...prev, [studentId]: status }));
  };

  const markAllPresent = () => {
    const next: Record<string, AttendanceStatus> = {};
    students.forEach((s) => {
      next[s.id] = 'H';
    });
    setEntries(next);
    notify('Semua siswa ditandai Hadir.', 'info');
  };

  const unmarkedCount = useMemo(
    () => students.filter((s) => !entries[s.id]).length,
    [students, entries],
  );

  const commitSaveAttendance = () => {
    if (!activeClassId) return;
    const filled: Record<string, AttendanceStatus> = { ...entries };
    students.forEach((s) => {
      if (!filled[s.id]) filled[s.id] = 'H';
    });
    const existing = db.attendance.find(
      (a) => a.classId === activeClassId && a.tanggal === tanggal,
    );
    const payload: AttendanceRecord = {
      id: existing?.id || uid('att'),
      classId: activeClassId,
      tanggal,
      pertemuanKe: Math.max(1, pertemuanKe),
      entries: filled,
      catatan: catatan.trim(),
      updatedAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({
      ...prev,
      attendance: existing
        ? prev.attendance.map((a) => (a.id === existing.id ? payload : a))
        : [...prev.attendance, payload],
    }));
    setEntries(filled);
    setConfirmUnmarkedOpen(false);
    notify('Presensi berhasil disimpan.', 'success');
  };

  const saveAttendance = () => {
    if (!activeClassId) return;
    if (unmarkedCount > 0) {
      setConfirmUnmarkedOpen(true);
      return;
    }
    commitSaveAttendance();
  };

  const openNewJournal = () => {
    setEditingJournalId(null);
    setJForm({
      jamKe: '1-2',
      objectiveId: classObjectives[0]?.id || '',
      materiRingkas: '',
      kegiatan: '',
      kendalaRefleksi: '',
      tindakLanjut: '',
      keterlaksanaan: 'Tuntas',
      fotoDataUrl: '',
    });
    setJournalMode('form');
  };

  const openEditJournal = (j: TeachingJournal) => {
    setEditingJournalId(j.id);
    setTanggal(j.tanggal);
    setJForm({
      jamKe: j.jamKe,
      objectiveId: j.objectiveId,
      materiRingkas: j.materiRingkas,
      kegiatan: j.kegiatan,
      kendalaRefleksi: j.kendalaRefleksi,
      tindakLanjut: j.tindakLanjut,
      keterlaksanaan: j.keterlaksanaan || 'Tuntas',
      fotoDataUrl: j.fotoDataUrl || '',
    });
    setJournalMode('form');
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 900, 0.7);
      setJForm((prev) => ({ ...prev, fotoDataUrl: dataUrl }));
      notify('Foto bukti siap disimpan.', 'success');
    } catch {
      notify('Gagal memproses foto.', 'error');
    }
  };

  const handleAiDraftJournal = async () => {
    if (!activeClass || !jForm.materiRingkas.trim()) {
      notify('Isi materi ringkas terlebih dahulu.', 'error');
      return;
    }
    setAiBusy(true);
    try {
      const obj = classObjectives.find((o) => o.id === jForm.objectiveId);
      const draft = await draftTeachingJournalAI(db.settings.ai, {
        jenjang: db.settings.jenjang,
        tingkat: activeClass.tingkat,
        mapel: activeClass.mapel,
        materiRingkas: jForm.materiRingkas,
        catatanSingkat: jForm.kegiatan,
        keterlaksanaan: jForm.keterlaksanaan,
        tujuanText: obj?.tujuanText,
        jamKe: jForm.jamKe,
      });
      setJForm((prev) => ({
        ...prev,
        kegiatan: draft.kegiatan || prev.kegiatan,
        kendalaRefleksi: draft.kendalaRefleksi || prev.kendalaRefleksi,
        tindakLanjut: draft.tindakLanjut || prev.tindakLanjut,
      }));
      notify('Draf jurnal dirapikan dengan AI.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal membuat draf AI.', 'error');
    } finally {
      setAiBusy(false);
    }
  };

  const saveJournal = () => {
    if (!activeClassId || !jForm.materiRingkas.trim()) {
      notify('Materi ringkas wajib diisi.', 'error');
      return;
    }
    const existingAtt = db.attendance.find(
      (a) => a.classId === activeClassId && a.tanggal === tanggal,
    );
    const attSummary = existingAtt
      ? Object.values(existingAtt.entries).reduce(
          (acc, st) => {
            if (st) acc[st] += 1;
            return acc;
          },
          { H: 0, S: 0, I: 0, A: 0 },
        )
      : undefined;

    const payload: TeachingJournal = {
      id: editingJournalId || uid('jrn'),
      classId: activeClassId,
      tanggal,
      jamKe: jForm.jamKe.trim() || '1-2',
      objectiveId: jForm.objectiveId,
      materiRingkas: jForm.materiRingkas.trim(),
      kegiatan: jForm.kegiatan.trim(),
      kendalaRefleksi: jForm.kendalaRefleksi.trim(),
      tindakLanjut: jForm.tindakLanjut.trim(),
      keterlaksanaan: jForm.keterlaksanaan,
      attendanceSummary: attSummary,
      fotoDataUrl: jForm.fotoDataUrl,
      createdAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({
      ...prev,
      journals: editingJournalId
        ? prev.journals.map((j) => (j.id === editingJournalId ? payload : j))
        : [...prev.journals, payload],
    }));
    setJournalMode('riwayat');
    setEditingJournalId(null);
    notify(editingJournalId ? 'Jurnal diperbarui.' : 'Jurnal disimpan.', 'success');
  };

  if (db.classes.length === 0) {
    return (
      <MobileEmpty
        title="Belum ada kelas"
        description="Buat kelas dan tambahkan siswa terlebih dahulu di menu Kelas."
      />
    );
  }

  return (
    <div className={cn('space-y-2.5', tab === 'presensi' && 'pb-24')}>
      {/* Segmented Switch */}
      <MobileSegmented
        active={tab}
        onChange={handleTabChange}
        items={[
          { id: 'presensi', label: 'Presensi' },
          { id: 'jurnal', label: 'Jurnal', count: classJournals.length },
        ]}
      />

      {/* Compact Filter Bar */}
      <MobileFilterTrigger
        label={`${activeClass?.nama || 'Kelas'} · ${tanggal.slice(5)} · P${pertemuanKe}`}
        onClick={() => setFilterOpen(true)}
        icon={<SlidersHorizontal className="h-4 w-4 text-[#1D4ED8] shrink-0" />}
        rightSlot={
          <span className="text-[11.5px] font-semibold text-[#1D4ED8] shrink-0">Ubah</span>
        }
      />

      {/* TAB: PRESENSI */}
      {tab === 'presensi' ? (
        students.length === 0 ? (
          <MobileEmpty
            title="Belum ada siswa di kelas ini"
            description="Tambahkan siswa melalui menu Kelas & Jadwal."
          />
        ) : (
          <>
            {/* Compact Status Summary + Mark All */}
            <div className="flex items-center justify-between gap-2 px-0.5">
              <div className="min-w-0">
                <p className="text-[11.5px] font-semibold text-[#334E6F] tabular-nums">
                  <span className="text-[#0E5A36]">H {counts.H}</span> ·{' '}
                  <span className="text-[#1D4ED8]">S {counts.S}</span> ·{' '}
                  <span className="text-[#8A4B08]">I {counts.I}</span> ·{' '}
                  <span className="text-[#8B1E1E]">A {counts.A}</span>
                </p>
                {unmarkedCount > 0 ? (
                  <p className="text-[10.5px] font-medium text-[#8A4B08]">
                    {unmarkedCount} siswa belum dipilih statusnya
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={markAllPresent}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-[#B2C8E4] bg-[#F2F6FC] px-2.5 text-[11.5px] font-semibold text-[#0F294A] active:bg-[#DCE7F5] shrink-0"
              >
                <CheckCheck className="h-3.5 w-3.5 text-[#0E8A55]" />
                <span>Hadir Semua</span>
              </button>
            </div>

            {/* Vertical Compact Student Attendance List */}
            <div className={cn(mCardCls, 'overflow-hidden divide-y divide-[#DCE7F5]')}>
              {students.map((st, idx) => {
                const current = entries[st.id];
                const pct = computeAttendancePercentage(classAttendance, st.id);
                return (
                  <div
                    key={st.id}
                    className="flex flex-col gap-2 px-3 py-2.5"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-[13px] font-semibold text-[#0F2440] truncate">
                        <span className="mr-1.5 text-[11px] text-[#6C88AA] tabular-nums">
                          {idx + 1}.
                        </span>
                        {st.nama}
                      </p>
                      <span className="text-[10.5px] text-[#5A7496] tabular-nums shrink-0">
                        {st.jenisKelamin}
                        {pct !== null ? ` · Hadir ${pct}%` : ''}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {STATUS_OPTS.map((opt) => {
                        const isActive = current === opt.code;
                        return (
                          <button
                            key={opt.code}
                            type="button"
                            onClick={() => setStatus(st.id, opt.code)}
                            aria-pressed={isActive}
                            aria-label={`${st.nama} ${opt.code}`}
                            className={cn(
                              'flex h-9.5 items-center justify-center rounded-lg border text-[12px] font-bold transition-colors active:scale-95',
                              isActive
                                ? opt.activeCls
                                : 'border-[#BFD2EA] bg-[#EBF2FB] text-[#334E6F]',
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

            {/* Compact Notes */}
            <div className={cn(mCardCls, 'p-3')}>
              <label className={mLabelCls}>Catatan Pertemuan (opsional)</label>
              <input
                className={mInputCls}
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Mis. 2 siswa izin lomba"
              />
            </div>

            {/* Sticky Save Bar right above 60px Bottom Nav */}
            <div className="fixed bottom-[calc(61px+max(0.5rem,env(safe-area-inset-bottom)))] left-0 right-0 z-30 border-t border-[#BFD2EA] bg-[#F2F6FC]/95 px-3 py-2.5 backdrop-blur-md">
              <button
                type="button"
                onClick={saveAttendance}
                className={cn(mBtnPrimaryCls, 'h-10 w-full text-[13px]')}
              >
                <Save className="h-4 w-4" />
                <span>
                  {unmarkedCount > 0
                    ? `Simpan Presensi (${students.length - unmarkedCount}/${students.length} terisi)`
                    : `Simpan Presensi (${students.length} siswa)`}
                </span>
              </button>
            </div>
          </>
        )
      ) : null}

      {/* TAB: JURNAL */}
      {tab === 'jurnal' ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <MobileSegmented
              className="w-44"
              active={journalMode}
              onChange={(m) => {
                if (m === 'form' && journalMode !== 'form') openNewJournal();
                else setJournalMode(m);
              }}
              items={[
                { id: 'riwayat', label: 'Riwayat' },
                { id: 'form', label: editingJournalId ? 'Edit' : 'Tulis' },
              ]}
            />
            {journalMode === 'riwayat' ? (
              <button type="button" onClick={openNewJournal} className={mBtnPrimaryCls}>
                Tulis Baru
              </button>
            ) : null}
          </div>

          {journalMode === 'form' ? (
            <div className={cn(mCardCls, 'p-3 space-y-2.5')}>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={mLabelCls}>Jam Ke-</label>
                  <input
                    className={mInputCls}
                    value={jForm.jamKe}
                    onChange={(e) => setJForm({ ...jForm, jamKe: e.target.value })}
                    placeholder="1-2"
                  />
                </div>
                <div>
                  <label className={mLabelCls}>Status</label>
                  <select
                    className={mSelectCls}
                    value={jForm.keterlaksanaan}
                    onChange={(e) =>
                      setJForm({
                        ...jForm,
                        keterlaksanaan: e.target.value as 'Tuntas' | 'Sebagian' | 'Belum',
                      })
                    }
                  >
                    <option value="Tuntas">Tuntas</option>
                    <option value="Sebagian">Sebagian</option>
                    <option value="Belum">Belum</option>
                  </select>
                </div>
              </div>

              {classObjectives.length > 0 ? (
                <div>
                  <label className={mLabelCls}>Rujukan {db.settings.labels.tujuan}</label>
                  <select
                    className={mSelectCls}
                    value={jForm.objectiveId}
                    onChange={(e) => setJForm({ ...jForm, objectiveId: e.target.value })}
                  >
                    <option value="">— Tanpa rujukan —</option>
                    {classObjectives.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.kode} — {o.tujuanText.slice(0, 50)}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11.5px] font-semibold text-[#334E6F]">Materi Ringkas</label>
                  <button
                    type="button"
                    onClick={() => void handleAiDraftJournal()}
                    disabled={aiBusy}
                    className="inline-flex h-9 items-center gap-1 rounded-md px-2.5 text-[11.5px] font-semibold text-[#1D4ED8] active:bg-[#D5E5FA] disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{aiBusy ? 'Menyusun...' : 'Asisten AI'}</span>
                  </button>
                </div>
                <input
                  className={mInputCls}
                  value={jForm.materiRingkas}
                  onChange={(e) => setJForm({ ...jForm, materiRingkas: e.target.value })}
                  placeholder="Topik pembelajaran hari ini"
                />
              </div>

              <div>
                <label className={mLabelCls}>Kegiatan Pembelajaran</label>
                <textarea
                  rows={3}
                  className={mTextareaCls}
                  value={jForm.kegiatan}
                  onChange={(e) => setJForm({ ...jForm, kegiatan: e.target.value })}
                  placeholder="Ringkasan alur kegiatan di kelas"
                />
              </div>

              <div>
                <label className={mLabelCls}>Kendala &amp; Refleksi</label>
                <textarea
                  rows={2}
                  className={mTextareaCls}
                  value={jForm.kendalaRefleksi}
                  onChange={(e) => setJForm({ ...jForm, kendalaRefleksi: e.target.value })}
                />
              </div>

              <div>
                <label className={mLabelCls}>Tindak Lanjut</label>
                <input
                  className={mInputCls}
                  value={jForm.tindakLanjut}
                  onChange={(e) => setJForm({ ...jForm, tindakLanjut: e.target.value })}
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => photoRef.current?.click()}
                  className={mBtnSecondaryCls}
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>{jForm.fotoDataUrl ? 'Ganti Foto' : 'Foto Bukti'}</span>
                </button>
                {jForm.fotoDataUrl ? (
                  <button
                    type="button"
                    onClick={() => setJForm({ ...jForm, fotoDataUrl: '' })}
                    className="text-[11px] font-medium text-red-600"
                  >
                    Hapus Foto
                  </button>
                ) : null}
                <input
                  ref={photoRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handlePhotoUpload(e)}
                />
              </div>
              {jForm.fotoDataUrl ? (
                <img
                  src={jForm.fotoDataUrl}
                  alt="Foto bukti mengajar"
                  className="h-32 w-full rounded-lg object-cover border border-[#BFD2EA]"
                />
              ) : null}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditingJournalId(null);
                    setJournalMode('riwayat');
                  }}
                  className={mBtnSecondaryCls}
                >
                  Batal
                </button>
                <button type="button" onClick={saveJournal} className={mBtnPrimaryCls}>
                  <Save className="h-3.5 w-3.5" />
                  <span>Simpan Jurnal</span>
                </button>
              </div>
            </div>
          ) : classJournals.length === 0 ? (
            <MobileEmpty
              title="Belum ada jurnal mengajar"
              description="Catat kegiatan pembelajaran dan foto bukti setiap pertemuan."
              action={
                <button type="button" onClick={openNewJournal} className={mBtnPrimaryCls}>
                  Tulis Jurnal Pertama
                </button>
              }
            />
          ) : (
            <div className="space-y-2">
              {classJournals.map((j) => {
                const obj = objMap.get(j.objectiveId);
                return (
                  <div key={j.id} className={cn(mCardCls, 'p-3')}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] text-[#4F6A8C] tabular-nums">
                          {formatTanggalID(j.tanggal)} · Jam {j.jamKe} ·{' '}
                          {j.keterlaksanaan || 'Tuntas'}
                          {obj ? ` · ${obj.kode}` : ''}
                        </p>
                        <h3 className="mt-0.5 text-[13px] font-bold text-[#0F2440]">
                          {j.materiRingkas}
                        </h3>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditJournal(j)}
                          aria-label="Edit jurnal"
                          className={mIconBtnCls}
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteJournalId(j.id)}
                          aria-label="Hapus jurnal"
                          className={mIconDangerBtnCls}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    {j.kegiatan ? (
                      <p className="mt-1.5 text-[12px] leading-relaxed text-[#334E6F]">
                        {j.kegiatan}
                      </p>
                    ) : null}
                    {j.attendanceSummary ? (
                      <p className="mt-1.5 text-[11px] font-medium text-[#5A7496] tabular-nums">
                        H {j.attendanceSummary.H} · S {j.attendanceSummary.S} · I{' '}
                        {j.attendanceSummary.I} · A {j.attendanceSummary.A}
                      </p>
                    ) : null}
                    {j.fotoDataUrl ? (
                      <img
                        src={j.fotoDataUrl}
                        alt={j.materiRingkas}
                        className="mt-2 h-28 w-full rounded-lg object-cover border border-[#BFD2EA]"
                      />
                    ) : null}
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
        title="Filter & Ekspor KBM"
      >
        <div className="space-y-3">
          <div>
            <label className={mLabelCls}>Pilih Kelas</label>
            <select
              className={mSelectCls}
              value={activeClassId}
              onChange={(e) => handleClassChange(e.target.value)}
            >
              {db.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nama} — {c.mapel}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={mLabelCls}>Tanggal</label>
              <input
                type="date"
                className={mInputCls}
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
              />
            </div>
            <div>
              <label className={mLabelCls}>Pertemuan Ke-</label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                className={mInputCls}
                value={pertemuanKe}
                onChange={(e) => setPertemuanKe(Math.max(1, Number(e.target.value) || 1))}
              />
            </div>
          </div>

          {activeClass ? (
            <div className="border-t border-[#DCE7F5] pt-3">
              <p className="mb-2 text-[11px] font-medium text-[#4F6A8C]">Ekspor Rekap Kelas</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    exportAttendanceAndJournalXlsx(
                      activeClass,
                      students,
                      classAttendance,
                      classJournals,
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
                    exportAttendanceAndJournalPdf(
                      activeClass,
                      students,
                      classAttendance,
                      classJournals,
                      db.settings,
                    );
                    setFilterOpen(false);
                  }}
                  className={cn(mBtnSecondaryCls, 'w-full')}
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Cetak PDF</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </MobileSheet>

      <MobileConfirm
        open={confirmUnmarkedOpen}
        tone="primary"
        title="Sebagian siswa belum diabsen"
        message={`${unmarkedCount} siswa belum dipilih status kehadirannya. Tandai otomatis sebagai Hadir (H) lalu simpan presensi?`}
        confirmLabel="Tandai Hadir & Simpan"
        cancelLabel="Periksa Lagi"
        onConfirm={commitSaveAttendance}
        onCancel={() => setConfirmUnmarkedOpen(false)}
      />

      <MobileConfirm
        open={Boolean(deleteJournalId)}
        title="Hapus jurnal mengajar?"
        message="Catatan jurnal yang dihapus tidak dapat dikembalikan."
        onConfirm={() => {
          if (deleteJournalId) {
            onUpdate((prev) => ({
              ...prev,
              journals: prev.journals.filter((j) => j.id !== deleteJournalId),
            }));
            notify('Jurnal dihapus.', 'info');
          }
          setDeleteJournalId(null);
        }}
        onCancel={() => setDeleteJournalId(null)}
      />
    </div>
  );
};
