import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarCheck2,
  CalendarDays,
  Clock,
  Download,
  FileSpreadsheet,
  GraduationCap,
  MapPin,
  Plus,
  Search,
  SlidersHorizontal,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  AppDatabase,
  CalendarEvent,
  ClassRoom,
  DAYS_ORDER,
  DayName,
  ScheduleSlot,
  Student,
} from '../types/app';
import { downloadStudentTemplateCsv, parseStudentsFile } from '../services/exportService';
import { buildLockedWeeksMap } from '../hooks/useTeachingMaterialsData';
import { formatTanggalID, getSemesterMonths, getTodayISO, getWeeksCountForMonth, uid } from '../utils/grades';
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
} from '../components/ui/primitives';

interface ClassesViewProps {
  db: AppDatabase;
  initialTab?: string;
  onUpdate: (updater: (prev: AppDatabase) => AppDatabase) => void;
  notify: (title: string, tone?: 'success' | 'error' | 'info') => void;
}

export const ClassesView: React.FC<ClassesViewProps> = ({ db, initialTab, onUpdate, notify }) => {
  const [tab, setTab] = useState<string>(initialTab || 'rombel');
  const [selectedClassId, setSelectedClassId] = useState<string>(db.classes[0]?.id || '');
  const [search, setSearch] = useState('');
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{
    kind: 'class' | 'student' | 'schedule' | 'calendar';
    id: string;
    label: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [classDrawer, setClassDrawer] = useState(false);
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [classForm, setClassForm] = useState({
    nama: '',
    tingkat: 'Kelas 7',
    mapel: '',
    jpPerMinggu: '4',
    kktpOverride: '',
    ruang: '',
    waliKelas: '',
  });

  const [studentDrawer, setStudentDrawer] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [studentForm, setStudentForm] = useState({
    classId: '',
    nis: '',
    nisn: '',
    nama: '',
    jenisKelamin: 'L' as 'L' | 'P',
    catatan: '',
  });

  const [scheduleDrawer, setScheduleDrawer] = useState(false);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);
  const [scheduleForm, setScheduleForm] = useState({
    day: 'Senin' as DayName,
    jamKe: '1–2',
    mulai: '07:00',
    selesai: '08:20',
    classId: '',
    ruang: '',
  });

  const [calendarDrawer, setCalendarDrawer] = useState(false);
  const [editingCalendarId, setEditingCalendarId] = useState<string | null>(null);
  const [calendarForm, setCalendarForm] = useState({
    tanggalMulai: getTodayISO(),
    tanggalSelesai: getTodayISO(),
    judul: '',
    jenis: 'Kegiatan' as CalendarEvent['jenis'],
    semester: db.settings.profile.semester,
  });

  const activeClassId = db.classes.some((c) => c.id === selectedClassId) ? selectedClassId : db.classes[0]?.id || '';
  const classMap = useMemo(() => new Map(db.classes.map((c) => [c.id, c])), [db.classes]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.students
      .filter((s) => (!activeClassId ? true : s.classId === activeClassId))
      .filter((s) => (!q ? true : s.nama.toLowerCase().includes(q) || s.nis.includes(q) || s.nisn.includes(q)))
      .sort((a, b) => a.nama.localeCompare(b.nama));
  }, [db.students, activeClassId, search]);

  const openNewClass = () => {
    setEditingClassId(null);
    setClassForm({ nama: '', tingkat: 'Kelas 7', mapel: '', jpPerMinggu: '4', kktpOverride: '', ruang: '', waliKelas: '' });
    setClassDrawer(true);
  };

  const openEditClass = (c: ClassRoom) => {
    setEditingClassId(c.id);
    setClassForm({
      nama: c.nama,
      tingkat: c.tingkat,
      mapel: c.mapel,
      jpPerMinggu: String(c.jpPerMinggu),
      kktpOverride: c.kktpOverride !== null ? String(c.kktpOverride) : '',
      ruang: c.ruang,
      waliKelas: c.waliKelas || '',
    });
    setClassDrawer(true);
  };

  const saveClass = () => {
    if (!classForm.nama.trim() || !classForm.mapel.trim()) {
      notify('Nama kelas dan mata pelajaran wajib diisi.', 'error');
      return;
    }
    const payload: ClassRoom = {
      id: editingClassId || uid('cls'),
      nama: classForm.nama.trim(),
      tingkat: classForm.tingkat.trim() || 'Umum',
      mapel: classForm.mapel.trim(),
      jpPerMinggu: Math.max(1, Number(classForm.jpPerMinggu) || 2),
      kktpOverride: classForm.kktpOverride.trim() ? Number(classForm.kktpOverride) : null,
      ruang: classForm.ruang.trim(),
      waliKelas: classForm.waliKelas.trim() || undefined,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    onUpdate((prev) => ({
      ...prev,
      classes: editingClassId
        ? prev.classes.map((c) => (c.id === editingClassId ? payload : c))
        : [...prev.classes, payload],
    }));
    if (!editingClassId) setSelectedClassId(payload.id);
    setClassDrawer(false);
    notify(editingClassId ? 'Data kelas diperbarui.' : 'Kelas baru ditambahkan.', 'success');
  };

  const openNewStudent = () => {
    setEditingStudentId(null);
    setStudentForm({ classId: activeClassId || db.classes[0]?.id || '', nis: '', nisn: '', nama: '', jenisKelamin: 'L', catatan: '' });
    setStudentDrawer(true);
  };

  const openEditStudent = (s: Student) => {
    setEditingStudentId(s.id);
    setStudentForm({
      classId: s.classId,
      nis: s.nis,
      nisn: s.nisn,
      nama: s.nama,
      jenisKelamin: s.jenisKelamin,
      catatan: s.catatan,
    });
    setStudentDrawer(true);
  };

  const saveStudent = () => {
    if (!studentForm.nama.trim() || !studentForm.classId) {
      notify('Pilih kelas dan isi nama siswa.', 'error');
      return;
    }
    const payload: Student = {
      id: editingStudentId || uid('st'),
      classId: studentForm.classId,
      nis: studentForm.nis.trim(),
      nisn: studentForm.nisn.trim(),
      nama: studentForm.nama.trim(),
      jenisKelamin: studentForm.jenisKelamin,
      catatan: studentForm.catatan.trim(),
    };
    onUpdate((prev) => ({
      ...prev,
      students: editingStudentId
        ? prev.students.map((s) => (s.id === editingStudentId ? payload : s))
        : [...prev.students, payload],
    }));
    setStudentDrawer(false);
    notify(editingStudentId ? 'Data siswa diperbarui.' : 'Siswa ditambahkan.', 'success');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!activeClassId) {
      notify('Pilih kelas tujuan sebelum mengimpor siswa.', 'error');
      return;
    }
    try {
      const imported = await parseStudentsFile(file, activeClassId);
      if (imported.length === 0) {
        notify('Tidak ditemukan baris siswa dengan kolom "Nama".', 'error');
        return;
      }
      onUpdate((prev) => ({
        ...prev,
        students: [...prev.students, ...imported.map((item) => ({ ...item, id: uid('st') }))],
      }));
      notify(`${imported.length} siswa berhasil diimpor.`, 'success');
    } catch {
      notify('Gagal membaca berkas Excel/CSV.', 'error');
    }
  };

  const openNewSchedule = (day: DayName = 'Senin') => {
    setEditingScheduleId(null);
    setScheduleForm({
      day,
      jamKe: '1–2',
      mulai: '07:00',
      selesai: '08:20',
      classId: activeClassId || db.classes[0]?.id || '',
      ruang: classMap.get(activeClassId)?.ruang || '',
    });
    setScheduleDrawer(true);
  };

  const openEditSchedule = (slot: ScheduleSlot) => {
    setEditingScheduleId(slot.id);
    setScheduleForm({
      day: slot.day,
      jamKe: slot.jamKe,
      mulai: slot.mulai,
      selesai: slot.selesai,
      classId: slot.classId,
      ruang: slot.ruang,
    });
    setScheduleDrawer(true);
  };

  const saveSchedule = () => {
    if (!scheduleForm.classId) {
      notify('Pilih kelas terlebih dahulu.', 'error');
      return;
    }
    const payload: ScheduleSlot = {
      id: editingScheduleId || uid('sch'),
      ...scheduleForm,
    };
    const conflict = db.schedules.find(
      (s) =>
        s.id !== payload.id &&
        s.day === payload.day &&
        payload.mulai < s.selesai &&
        payload.selesai > s.mulai,
    );
    onUpdate((prev) => ({
      ...prev,
      schedules: editingScheduleId
        ? prev.schedules.map((s) => (s.id === editingScheduleId ? payload : s))
        : [...prev.schedules, payload],
    }));
    setScheduleDrawer(false);
    if (conflict) {
      notify(
        `Jadwal disimpan, namun bentrok waktu dengan slot ${conflict.mulai}–${conflict.selesai} di hari ${conflict.day}.`,
        'info',
      );
    } else {
      notify(editingScheduleId ? 'Jadwal diperbarui.' : 'Jadwal mengajar ditambahkan.', 'success');
    }
  };

  const openNewCalendar = () => {
    setEditingCalendarId(null);
    setCalendarForm({
      tanggalMulai: getTodayISO(),
      tanggalSelesai: getTodayISO(),
      judul: '',
      jenis: 'Kegiatan',
      semester: db.settings.profile.semester,
    });
    setCalendarDrawer(true);
  };

  const openEditCalendar = (ev: CalendarEvent) => {
    setEditingCalendarId(ev.id);
    setCalendarForm({
      tanggalMulai: ev.tanggalMulai,
      tanggalSelesai: ev.tanggalSelesai,
      judul: ev.judul,
      jenis: ev.jenis,
      semester: ev.semester,
    });
    setCalendarDrawer(true);
  };

  const saveCalendar = () => {
    if (!calendarForm.judul.trim()) {
      notify('Judul agenda/libur wajib diisi.', 'error');
      return;
    }
    const payload: CalendarEvent = {
      id: editingCalendarId || uid('cal'),
      ...calendarForm,
      tanggalSelesai: calendarForm.tanggalSelesai || calendarForm.tanggalMulai,
    };
    onUpdate((prev) => ({
      ...prev,
      calendar: editingCalendarId
        ? prev.calendar.map((c) => (c.id === editingCalendarId ? payload : c))
        : [...prev.calendar, payload],
    }));
    setCalendarDrawer(false);
    setEditingCalendarId(null);
    setCalendarForm({
      tanggalMulai: getTodayISO(),
      tanggalSelesai: getTodayISO(),
      judul: '',
      jenis: 'Kegiatan',
      semester: db.settings.profile.semester,
    });
    notify(editingCalendarId ? 'Agenda kalender diperbarui.' : 'Agenda kalender ditambahkan.', 'success');
  };

  const confirmDelete = () => {
    if (!pendingDelete) return;
    const { kind, id } = pendingDelete;
    onUpdate((prev) => {
      if (kind === 'class') {
        const removedTpIds = new Set(prev.objectives.filter((o) => o.classId === id).map((o) => o.id));
        const removedLpIds = new Set(prev.lessonPlans.filter((l) => l.classId === id).map((l) => l.id));
        return {
          ...prev,
          classes: prev.classes.filter((c) => c.id !== id),
          students: prev.students.filter((s) => s.classId !== id),
          schedules: prev.schedules.filter((s) => s.classId !== id),
          capaianList: (prev.capaianList || []).filter((cp) => cp.classId !== id),
          objectives: prev.objectives.filter((o) => o.classId !== id),
          promesMappings: prev.promesMappings.filter((m) => !removedTpIds.has(m.tpId)),
          lessonPlans: prev.lessonPlans
            .filter((l) => l.classId !== id)
            .map((l) => (l.classIds ? { ...l, classIds: l.classIds.filter((cid) => cid !== id) } : l)),
          teachingResources: prev.teachingResources.filter(
            (r) => !removedTpIds.has(r.tpId) && !removedLpIds.has(r.lessonPlanId),
          ),
          attendance: prev.attendance.filter((a) => a.classId !== id),
          journals: prev.journals.filter((j) => j.classId !== id),
          questions: prev.questions.filter((q) => q.classId !== id),
          grades: prev.grades.filter((g) => g.classId !== id),
        };
      }
      if (kind === 'student') {
        return {
          ...prev,
          students: prev.students.filter((s) => s.id !== id),
          grades: prev.grades.filter((g) => g.studentId !== id),
          attendance: prev.attendance.map((a) => {
            if (!(id in a.entries)) return a;
            const nextEntries = { ...a.entries };
            delete nextEntries[id];
            return { ...a, entries: nextEntries };
          }),
        };
      }
      if (kind === 'schedule') return { ...prev, schedules: prev.schedules.filter((s) => s.id !== id) };
      return { ...prev, calendar: prev.calendar.filter((c) => c.id !== id) };
    });
    setPendingDelete(null);
    notify('Data dan relasi terkait berhasil dihapus.', 'info');
  };

  // Real calendar week count (4 or 5 weeks per month) synchronized with Prota/Promes
  const effectiveWeeksEstimate = useMemo(() => {
    const sem = db.settings.profile.semester;
    const months = getSemesterMonths(sem);
    const locked = buildLockedWeeksMap(db.calendar, sem);
    const academicYear = db.settings.profile.tahunAjaran;
    let eff = 0;
    for (const m of months) {
      const wc = getWeeksCountForMonth(m, academicYear);
      for (let w = 1; w <= wc; w++) {
        if (!locked.has(`${m}-M${w}`)) eff += 1;
      }
    }
    return eff;
  }, [db.calendar, db.settings.profile.semester, db.settings.profile.tahunAjaran]);

  const overlappingScheduleIds = useMemo(() => {
    const ids = new Set<string>();
    for (let i = 0; i < db.schedules.length; i++) {
      for (let j = i + 1; j < db.schedules.length; j++) {
        const a = db.schedules[i];
        const b = db.schedules[j];
        if (a.day === b.day && a.mulai < b.selesai && a.selesai > b.mulai) {
          ids.add(a.id);
          ids.add(b.id);
        }
      }
    }
    return ids;
  }, [db.schedules]);

  const activeClassObj = activeClassId ? classMap.get(activeClassId) : undefined;
  const studentGenderCounts = useMemo(() => {
    let l = 0;
    let p = 0;
    for (const s of filteredStudents) {
      if (s.jenisKelamin === 'P') p += 1;
      else l += 1;
    }
    return { l, p };
  }, [filteredStudents]);

  const conflictCount = overlappingScheduleIds.size;

  return (
    <div className="space-y-5">
      {/* Header & Primary Action */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#2563EB] text-white shadow-[0_6px_16px_rgba(37,99,235,0.28)]">
            <GraduationCap className="h-7 w-7" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-[#0F2440]">
              Kelas, Siswa &amp; Jadwal
            </h1>
            <p className="mt-0.5 text-sm text-[#4F6A8C]">
              Kelola rombel lintas tingkat, database siswa, jadwal mingguan, dan kalender akademik.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {tab === 'siswa' ? (
            <>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={!activeClassId}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#BBE5C9] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#14532D] shadow-xs transition-colors hover:border-[#86D9B1] hover:bg-[#ECFDF5] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5 text-[#16A34A]" />
                Import Excel
              </button>
              <button
                type="button"
                onClick={downloadStudentTemplateCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD8EA] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#1E3A5F] shadow-xs transition-colors hover:border-[#93B8EA] hover:bg-[#EFF6FF] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 text-[#2563EB]" />
                Unduh Template
              </button>
              <button
                type="button"
                onClick={openNewStudent}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(37,99,235,0.26)] transition-colors hover:bg-[#1D4ED8] whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                Tambah Siswa
              </button>
            </>
          ) : tab === 'rombel' ? (
            <button
              type="button"
              onClick={openNewClass}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(37,99,235,0.26)] transition-colors hover:bg-[#1D4ED8] whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Tambah Kelas
            </button>
          ) : tab === 'jadwal' ? (
            <button
              type="button"
              onClick={() => openNewSchedule('Senin')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(37,99,235,0.26)] transition-colors hover:bg-[#1D4ED8] whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Tambah Jadwal
            </button>
          ) : (
            <button
              type="button"
              onClick={openNewCalendar}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(37,99,235,0.26)] transition-colors hover:bg-[#1D4ED8] whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Tambah Agenda
            </button>
          )}
          <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleImportFile} />
        </div>
      </div>

      {/* 4 Pastel Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#D4E3FA] bg-gradient-to-br from-[#F0F6FF] to-[#E2EEFF] p-4 shadow-[0_2px_8px_rgba(37,99,235,0.06)]">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#D6E7FF] text-[#2563EB]">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#1E3A5F]">Rombel / Kelas</p>
              <p className="mt-0.5 text-2xl font-extrabold tracking-tight text-[#0F2440] tabular-nums leading-tight">
                {db.classes.length}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-[#4F6A8C]">
                Semester {db.settings.profile.semester}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#BFEBD2] bg-gradient-to-br from-[#F0FDF4] to-[#DCFCE7] p-4 shadow-[0_2px_8px_rgba(22,163,74,0.06)]">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#C9F5DB] text-[#16A34A]">
              <Users className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#14532D]">Total Siswa</p>
              <p className="mt-0.5 text-2xl font-extrabold tracking-tight text-[#0F2440] tabular-nums leading-tight">
                {db.students.length}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-[#15803D]/85">
                Tercatat di semua kelas
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#F6D7A8] bg-gradient-to-br from-[#FFF9EE] to-[#FFEFD5] p-4 shadow-[0_2px_8px_rgba(217,119,6,0.06)]">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FDE4B8] text-[#D97706]">
              <Clock className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#78350F]">Slot Jadwal</p>
              <p className="mt-0.5 text-2xl font-extrabold tracking-tight text-[#0F2440] tabular-nums leading-tight">
                {db.schedules.length}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-[#9A5B0B]">
                {conflictCount > 0 ? `${conflictCount} slot bentrok` : 'Jadwal aman'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#DDD0FA] bg-gradient-to-br from-[#F7F3FF] to-[#EDE5FF] p-4 shadow-[0_2px_8px_rgba(124,58,237,0.06)]">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E2D6FC] text-[#7C3AED]">
              <CalendarCheck2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#4C1D95]">Minggu Efektif</p>
              <p className="mt-0.5 text-2xl font-extrabold tracking-tight text-[#0F2440] tabular-nums leading-tight">
                {effectiveWeeksEstimate}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-[#6D28D9]">
                {db.calendar.length} agenda kalender
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Segmented Navigation Tabs */}
      <SegmentedTabs
        tabs={[
          { id: 'rombel', label: 'Rombel / Kelas', count: db.classes.length },
          { id: 'siswa', label: 'Data Siswa', count: db.students.length },
          { id: 'jadwal', label: 'Jadwal Mengajar', count: db.schedules.length },
          { id: 'kalender', label: 'Kalender Akademik', count: db.calendar.length },
        ]}
        active={tab}
        onChange={setTab}
      />

      {pendingDelete ? (
        <ConfirmBar
          message={`Yakin ingin menghapus "${pendingDelete.label}"? Tindakan ini tidak bisa dibatalkan.`}
          onConfirm={confirmDelete}
          onCancel={() => setPendingDelete(null)}
        />
      ) : null}

      {/* Tab 1: Rombel Card Grid */}
      {tab === 'rombel' ? (
        db.classes.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="Belum ada kelas yang diampu"
            description="Tambahkan kelas pertama lengkap dengan mata pelajaran dan alokasi JP per minggu."
            actionLabel="Tambah Kelas"
            onAction={openNewClass}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {db.classes.map((cls) => {
              const studentCount = db.students.filter((s) => s.classId === cls.id).length;
              const classDays = Array.from(
                new Set(db.schedules.filter((s) => s.classId === cls.id).map((s) => s.day)),
              );
              return (
                <div
                  key={cls.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[#DCE6F3] bg-white shadow-[0_2px_10px_rgba(15,41,74,0.04)] transition-colors hover:border-[#BFD4F2]"
                >
                  <div className="flex items-center justify-between border-b border-[#E2EBF6] bg-[#F0F6FF] px-5 py-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#DCEAFF] text-[#2563EB]">
                        <BookOpen className="h-4 w-4" />
                      </span>
                      <span className="inline-flex items-center rounded-full border border-[#BBF7D0] bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-bold text-[#166534]">
                        {cls.tingkat}
                      </span>
                    </div>
                    <ActionMenu
                      compact
                      items={[
                        { label: 'Edit Kelas', onClick: () => openEditClass(cls) },
                        {
                          label: 'Hapus Kelas',
                          danger: true,
                          onClick: () => setPendingDelete({ kind: 'class', id: cls.id, label: `Kelas ${cls.nama}` }),
                        },
                      ]}
                    />
                  </div>
                  <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                    <div className="space-y-3.5">
                      <div>
                        <h3 className="text-lg font-extrabold tracking-tight text-[#0F2440]">
                          Kelas {cls.nama}
                        </h3>
                        <p className="mt-0.5 text-sm font-medium text-[#4F6A8C]">{cls.mapel}</p>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 tabular-nums">
                        <div className="rounded-xl border border-[#E5EEF8] bg-[#F8FBFF] px-3 py-2.5">
                          <p className="text-[11px] font-medium text-[#5B7290]">Jumlah Siswa</p>
                          <p className="mt-0.5 text-sm font-extrabold text-[#0F2440]">
                            {studentCount} siswa
                          </p>
                        </div>
                        <div className="rounded-xl border border-[#E5EEF8] bg-[#F8FBFF] px-3 py-2.5">
                          <p className="text-[11px] font-medium text-[#5B7290]">
                            JP &amp; {db.settings.labels.ketuntasan}
                          </p>
                          <p className="mt-0.5 text-sm font-extrabold text-[#0F2440]">
                            {cls.jpPerMinggu} JP · {cls.kktpOverride ?? db.settings.kktp}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1.5 text-xs text-[#334E6F]">
                        <p className="flex items-center gap-2">
                          <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                          <span className="font-medium truncate">
                            {classDays.length > 0 ? classDays.join(', ') : 'Belum dijadwalkan'}
                          </span>
                        </p>
                        {cls.ruang ? (
                          <p className="flex items-center gap-2">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#647E9E]" />
                            <span className="truncate">{cls.ruang}</span>
                          </p>
                        ) : null}
                        {cls.waliKelas ? (
                          <p className="flex items-center gap-2">
                            <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
                            <span className="truncate">Wali: {cls.waliKelas}</span>
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedClassId(cls.id);
                        setTab('siswa');
                      }}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#8CB9F5] bg-white px-4 py-2 text-xs font-semibold text-[#1D4ED8] shadow-xs transition-colors hover:border-[#2563EB] hover:bg-[#EFF6FF]"
                    >
                      <span>Buka Daftar Siswa</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : null}

      {/* Tab 2: Data Siswa */}
      {tab === 'siswa' ? (
        <div className="space-y-4">
          {/* Filter Strip: Bottom Sheet trigger on mobile (< md), 2-col on md: */}
          <div className="rounded-2xl border border-slate-200/80 md:border-[#DCE6F3] bg-white p-4 md:px-5 md:py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
            {/* Mobile compact search + Bottom Sheet filter button */}
            <div className="flex flex-col gap-2.5 md:hidden">
              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari nama, NIS, atau NISN..."
                    className="rounded-xl border-slate-200 bg-slate-50 pl-9 focus:bg-white min-h-[42px]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setFilterSheetOpen(true)}
                  className="inline-flex h-[42px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 active:scale-[0.98]"
                >
                  <SlidersHorizontal className="h-4 w-4 text-slate-600" />
                  <span>{activeClassObj ? activeClassObj.nama : 'Kelas'}</span>
                </button>
              </div>
              {filteredStudents.length > 0 ? (
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="truncate font-medium">
                    {activeClassObj ? `Kelas ${activeClassObj.nama} · ${activeClassObj.mapel}` : 'Semua Kelas'}
                  </span>
                  <div className="flex items-center gap-1.5 font-semibold tabular-nums shrink-0">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-700">L: {studentGenderCounts.l}</span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-700">P: {studentGenderCounts.p}</span>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Desktop Filter Grid (md:) */}
            <div className="hidden md:flex md:flex-row md:items-end md:justify-between gap-3">
              <div className="grid flex-1 grid-cols-2 gap-3 lg:max-w-2xl">
                <label className="block space-y-1.5">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1E3A5F]">
                    <Users className="h-3.5 w-3.5 text-[#2563EB]" />
                    <span>Pilih Rombel / Kelas</span>
                  </span>
                  <Select
                    value={activeClassId}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                    aria-label="Filter kelas"
                    className="rounded-xl border-[#D5E1F0] bg-[#F8FBFF] hover:border-[#93B8EA] focus:bg-white"
                  >
                    {db.classes.length === 0 ? <option value="">Belum ada kelas</option> : null}
                    {db.classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        Kelas {c.nama} — {c.mapel}
                      </option>
                    ))}
                  </Select>
                </label>

                <label className="block space-y-1.5">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1E3A5F]">
                    <Search className="h-3.5 w-3.5 text-[#2563EB]" />
                    <span>Cari Siswa</span>
                  </span>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647E9E]" />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Nama, NIS, atau NISN..."
                      className="rounded-xl border-[#D5E1F0] bg-[#F8FBFF] pl-9 hover:border-[#93B8EA] focus:bg-white"
                    />
                  </div>
                </label>
              </div>

              {filteredStudents.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tabular-nums">
                  <span className="inline-flex items-center rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-1 text-[#1D4ED8]">
                    L: {studentGenderCounts.l}
                  </span>
                  <span className="inline-flex items-center rounded-full border border-[#FBCFE8] bg-[#FDF2F8] px-3 py-1 text-[#BE185D]">
                    P: {studentGenderCounts.p}
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          {/* Mobile Bottom Sheet: Pilih Kelas */}
          <Drawer
            open={filterSheetOpen}
            onClose={() => setFilterSheetOpen(false)}
            title="Pilih Rombel / Kelas"
            subtitle="Tampilkan daftar siswa berdasarkan kelas yang diampu."
            footer={
              <Button variant="secondary" onClick={() => setFilterSheetOpen(false)}>
                Selesai
              </Button>
            }
          >
            <div className="space-y-2">
              {db.classes.length === 0 ? (
                <p className="text-sm text-slate-500 py-4 text-center">Belum ada kelas terdaftar.</p>
              ) : (
                db.classes.map((c) => {
                  const active = c.id === activeClassId;
                  const count = db.students.filter((st) => st.classId === c.id).length;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setSelectedClassId(c.id);
                        setFilterSheetOpen(false);
                      }}
                      className={cn(
                        'flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors min-h-[52px]',
                        active
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-900 hover:bg-slate-50',
                      )}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">Kelas {c.nama}</p>
                        <p className={cn('text-xs truncate', active ? 'text-slate-300' : 'text-slate-500')}>
                          {c.mapel} · {c.tingkat}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums',
                          active ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-600',
                        )}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </Drawer>

          {filteredStudents.length === 0 ? (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title={db.classes.length === 0 ? 'Belum ada data kelas' : 'Belum ada data siswa'}
              description={
                db.classes.length === 0
                  ? 'Belum ada data kelas. Tambah kelas manual terlebih dahulu untuk mulai mengimpor atau menambahkan siswa.'
                  : 'Impor daftar siswa sekaligus dari Excel/CSV atau tambahkan satu per satu secara manual.'
              }
              actionLabel={db.classes.length > 0 ? 'Impor dari Excel' : 'Tambah Kelas'}
              onAction={db.classes.length > 0 ? () => fileInputRef.current?.click() : openNewClass}
            />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 md:border-[#DCE6F3] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 md:border-[#DFE2FA] bg-slate-50/70 md:bg-[#F4F5FF] px-4 md:px-5 py-3.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-200/70 text-slate-700 md:bg-[#E0E4FE] md:text-[#4F46E5]">
                    <FileSpreadsheet className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 md:text-[#0F2440] truncate">
                      {activeClassObj
                        ? `Daftar Siswa — Kelas ${activeClassObj.nama} (${activeClassObj.mapel})`
                        : 'Daftar Siswa'}
                    </h3>
                  </div>
                </div>
                <span className="inline-flex items-center rounded-full border border-slate-200 bg-white md:border-[#C7D2FE] md:bg-[#E0E7FF] px-2.5 md:px-3 py-0.5 text-xs font-bold text-slate-700 md:text-[#4338CA] tabular-nums">
                  {filteredStudents.length} siswa
                </span>
              </div>

              {/* Mobile Vertical Student Card List (< md) — Zero horizontal scroll */}
              <div className="divide-y divide-slate-100 bg-white md:hidden">
                {filteredStudents.map((s, idx) => (
                  <div key={s.id} className="flex items-start justify-between gap-3 px-4 py-3.5">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-semibold tabular-nums text-slate-600">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900 leading-snug truncate">{s.nama}</p>
                          <span
                            className={cn(
                              'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold',
                              s.jenisKelamin === 'P'
                                ? 'bg-pink-50 text-pink-700 border border-pink-200/70'
                                : 'bg-blue-50 text-blue-700 border border-blue-200/70',
                            )}
                          >
                            {s.jenisKelamin}
                          </span>
                        </div>
                        <p className="text-xs font-mono text-slate-500 tabular-nums">
                          NIS: {s.nis || '-'} · NISN: {s.nisn || '-'}
                        </p>
                        {s.catatan ? (
                          <p className="text-xs text-slate-500 leading-relaxed pt-0.5">{s.catatan}</p>
                        ) : null}
                      </div>
                    </div>
                    <ActionMenu
                      items={[
                        { label: 'Edit Siswa', onClick: () => openEditStudent(s) },
                        {
                          label: 'Hapus Siswa',
                          danger: true,
                          onClick: () => setPendingDelete({ kind: 'student', id: s.id, label: s.nama }),
                        },
                      ]}
                    />
                  </div>
                ))}
              </div>

              {/* Desktop Table (md:) */}
              <div className="hidden md:block max-h-[calc(100vh-300px)] overflow-auto">
                <table className="w-full min-w-[680px] border-collapse text-sm tabular-nums">
                  <thead className="sticky top-0 z-20 bg-[#F2F6FC]">
                    <tr className="border-b border-[#E2EBF6] text-left text-xs font-semibold text-[#4F6A8C]">
                      <th className="w-12 px-3 py-3 text-center">No</th>
                      <th className="min-w-[160px] px-3 py-3">NIS / NISN</th>
                      <th className="sticky left-0 z-30 min-w-[220px] border-r border-[#E2EBF6] bg-[#F2F6FC] px-4 py-3">
                        Nama Lengkap
                      </th>
                      <th className="w-16 px-3 py-3 text-center">JK</th>
                      <th className="px-3 py-3">Catatan</th>
                      <th className="w-16 px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF2F8] bg-white">
                    {filteredStudents.map((s, idx) => (
                      <tr key={s.id} className="group h-12 bg-white transition-colors hover:bg-[#F8FBFF]">
                        <td className="px-3 py-2.5 text-center font-mono text-xs text-[#5B7290]">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-xs text-[#334E6F]">
                          {s.nis || '-'} / {s.nisn || '-'}
                        </td>
                        <td className="sticky left-0 z-10 border-r border-[#EDF2F8] bg-inherit px-4 py-2.5 font-semibold text-[#0F2440]">
                          {s.nama}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span
                            className={cn(
                              'inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold',
                              s.jenisKelamin === 'P'
                                ? 'bg-[#FCE7F3] text-[#BE185D]'
                                : 'bg-[#DBEAFE] text-[#1D4ED8]',
                            )}
                          >
                            {s.jenisKelamin}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-[#5B7290]">{s.catatan || '—'}</td>
                        <td className="px-4 py-2.5 text-right">
                          <ActionMenu
                            compact
                            items={[
                              { label: 'Edit Siswa', onClick: () => openEditStudent(s) },
                              {
                                label: 'Hapus Siswa',
                                danger: true,
                                onClick: () => setPendingDelete({ kind: 'student', id: s.id, label: s.nama }),
                              },
                            ]}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* Tab 3: Jadwal */}
      {tab === 'jadwal' ? (
        db.schedules.length === 0 ? (
          <EmptyState
            icon={<CalendarDays className="h-5 w-5" />}
            title="Jadwal mengajar masih kosong"
            description="Atur jam mengajar Senin sampai Sabtu agar tampil otomatis di Beranda Harian."
            actionLabel="Tambah Jadwal"
            onAction={() => openNewSchedule('Senin')}
          />
        ) : (
          <div className="space-y-4">
            {conflictCount > 0 ? (
              <div className="flex items-center gap-3 rounded-2xl border border-[#F5CE87] bg-[#FEF6E6] px-5 py-3.5 text-sm text-[#78350F]">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FDE7BA] text-[#D97706]">
                  <AlertTriangle className="h-4 w-4" />
                </div>
                <p className="text-xs font-semibold">
                  Ditemukan {conflictCount} slot jadwal yang saling bentrok waktu. Silakan periksa label &quot;Bentrok&quot; di bawah ini.
                </p>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {DAYS_ORDER.map((day) => {
                const slots = db.schedules
                  .filter((s) => s.day === day)
                  .sort((a, b) => a.mulai.localeCompare(b.mulai));
                return (
                  <div
                    key={day}
                    className="overflow-hidden rounded-2xl border border-[#DCE6F3] bg-white shadow-[0_2px_10px_rgba(15,41,74,0.04)]"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-[#D7E6FA] bg-[#EDF4FF] px-4 py-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#2563EB] text-white">
                          <CalendarDays className="h-3.5 w-3.5" />
                        </span>
                        <span className="text-sm font-bold text-[#0F2440]">{day}</span>
                        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#1D4ED8] tabular-nums">
                          {slots.length}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openNewSchedule(day)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#BFD4F2] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1D4ED8] transition-colors hover:bg-[#EFF6FF] whitespace-nowrap"
                      >
                        <Plus className="h-3 w-3" />
                        Tambah
                      </button>
                    </div>
                    {slots.length === 0 ? (
                      <p className="px-4 py-7 text-center text-xs text-[#647E9E]">
                        Tidak ada jadwal mengajar.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#EDF2F8]">
                        {slots.map((slot) => {
                          const cls = classMap.get(slot.classId);
                          const isConflict = overlappingScheduleIds.has(slot.id);
                          return (
                            <div
                              key={slot.id}
                              className={cn(
                                'flex items-start justify-between gap-2 px-4 py-3.5 transition-colors',
                                isConflict ? 'bg-[#FFF9EC] hover:bg-[#FEF3C7]/60' : 'bg-white hover:bg-[#F8FBFF]',
                              )}
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="inline-flex items-center gap-1 rounded-md bg-[#EDF4FF] px-2 py-0.5 font-mono text-[11px] font-bold text-[#1D4ED8] tabular-nums">
                                    <Clock className="h-3 w-3" />
                                    {slot.mulai}–{slot.selesai}
                                  </span>
                                  <span className="text-[11px] font-medium text-[#5B7290]">
                                    Jam {slot.jamKe}
                                  </span>
                                  {isConflict ? (
                                    <span className="inline-flex items-center gap-0.5 rounded-full border border-[#F2C97D] bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold text-[#9A5B0B]">
                                      <AlertTriangle className="h-3 w-3" />
                                      Bentrok
                                    </span>
                                  ) : null}
                                </div>
                                <p className="text-sm font-bold text-[#0F2440] truncate">
                                  {cls ? `Kelas ${cls.nama} — ${cls.mapel}` : 'Kelas terhapus'}
                                </p>
                                <p className="flex items-center gap-1 text-xs text-[#5B7290]">
                                  <MapPin className="h-3 w-3 shrink-0 text-[#647E9E]" />
                                  <span className="truncate">{slot.ruang || cls?.ruang || '-'}</span>
                                </p>
                              </div>
                              <ActionMenu
                                compact
                                items={[
                                  { label: 'Edit Jadwal', onClick: () => openEditSchedule(slot) },
                                  {
                                    label: 'Hapus Jadwal',
                                    danger: true,
                                    onClick: () =>
                                      setPendingDelete({
                                        kind: 'schedule',
                                        id: slot.id,
                                        label: `${day} jam ${slot.jamKe}`,
                                      }),
                                  },
                                ]}
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )
      ) : null}

      {/* Tab 4: Kalender Akademik */}
      {tab === 'kalender' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#86D9B1] bg-[#ECFDF5] px-5 py-3.5 shadow-[0_1px_3px_rgba(22,163,74,0.06)]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#CCF5DE] text-[#16A34A]">
                <CalendarCheck2 className="h-4.5 w-4.5" />
              </div>
              <span className="text-sm text-[#0E5A36]">
                Semester aktif <strong className="font-bold">{db.settings.profile.semester}</strong> · Tersinkron ke{' '}
                {db.settings.labels.prota}/{db.settings.labels.promes}
              </span>
            </div>
            <span className="inline-flex items-center rounded-full border border-[#86D9B1] bg-white px-3.5 py-1 text-xs font-bold text-[#15803D] tabular-nums shadow-xs">
              Estimasi {effectiveWeeksEstimate} minggu efektif
            </span>
          </div>

          {db.calendar.length === 0 ? (
            <EmptyState
              icon={<CalendarDays className="h-5 w-5" />}
              title="Kalender akademik belum diisi"
              description="Tandai hari libur, jadwal ujian, atau kegiatan sekolah untuk menghitung alokasi minggu efektif."
              actionLabel="Tambah Agenda"
              onAction={openNewCalendar}
            />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 md:border-[#DCE6F3] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
              {/* Mobile Vertical Calendar Card List (< md) */}
              <div className="divide-y divide-slate-100 bg-white md:hidden">
                {db.calendar
                  .slice()
                  .sort((a, b) => a.tanggalMulai.localeCompare(b.tanggalMulai))
                  .map((ev) => (
                    <div key={ev.id} className="flex items-start justify-between gap-3 px-4 py-3.5">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={cn(
                              'inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold',
                              ev.jenis === 'Libur' && 'border-red-200 bg-red-50 text-red-700',
                              ev.jenis === 'Ujian' && 'border-amber-200 bg-amber-50 text-amber-700',
                              ev.jenis === 'Efektif' && 'border-emerald-200 bg-emerald-50 text-emerald-700',
                              ev.jenis === 'Kegiatan' && 'border-slate-200 bg-slate-100 text-slate-700',
                            )}
                          >
                            {ev.jenis}
                          </span>
                          <span className="text-[11px] font-medium text-slate-500">Sem. {ev.semester}</span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900 leading-snug">{ev.judul}</p>
                        <p className="text-xs font-mono text-slate-500 tabular-nums">
                          {formatTanggalID(ev.tanggalMulai)}
                          {ev.tanggalSelesai !== ev.tanggalMulai ? ` – ${formatTanggalID(ev.tanggalSelesai)}` : ''}
                        </p>
                      </div>
                      <ActionMenu
                        items={[
                          { label: 'Edit Agenda', onClick: () => openEditCalendar(ev) },
                          {
                            label: 'Hapus Agenda',
                            danger: true,
                            onClick: () => setPendingDelete({ kind: 'calendar', id: ev.id, label: ev.judul }),
                          },
                        ]}
                      />
                    </div>
                  ))}
              </div>

              {/* Desktop Table (md:) */}
              <div className="hidden md:block max-h-[calc(100vh-280px)] overflow-auto">
                <table className="w-full min-w-[600px] border-collapse text-sm tabular-nums">
                  <thead className="sticky top-0 z-20 bg-[#F2F6FC]">
                    <tr className="border-b border-[#E2EBF6] text-left text-xs font-semibold text-[#4F6A8C]">
                      <th className="px-4 py-3">Tanggal</th>
                      <th className="px-3 py-3">Agenda / Keterangan</th>
                      <th className="px-3 py-3">Kategori</th>
                      <th className="px-3 py-3">Semester</th>
                      <th className="w-16 px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF2F8] bg-white">
                    {db.calendar
                      .slice()
                      .sort((a, b) => a.tanggalMulai.localeCompare(b.tanggalMulai))
                      .map((ev) => (
                        <tr key={ev.id} className="h-12 bg-white transition-colors hover:bg-[#F8FBFF]">
                          <td className="px-4 py-2.5 font-mono text-xs font-medium text-[#334E6F] whitespace-nowrap">
                            {formatTanggalID(ev.tanggalMulai)}
                            {ev.tanggalSelesai !== ev.tanggalMulai ? ` – ${formatTanggalID(ev.tanggalSelesai)}` : ''}
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-[#0F2440]">{ev.judul}</td>
                          <td className="px-3 py-2.5">
                            <span
                              className={cn(
                                'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold',
                                ev.jenis === 'Libur' && 'border-[#FECACA] bg-[#FEE2E2] text-[#B91C1C]',
                                ev.jenis === 'Ujian' && 'border-[#F2C97D] bg-[#FEF3C7] text-[#9A5B0B]',
                                ev.jenis === 'Efektif' && 'border-[#BBF7D0] bg-[#DCFCE7] text-[#166534]',
                                ev.jenis === 'Kegiatan' && 'border-[#C7D2FE] bg-[#E0E7FF] text-[#4338CA]',
                              )}
                            >
                              {ev.jenis}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-xs font-medium text-[#5B7290]">{ev.semester}</td>
                          <td className="px-4 py-2.5 text-right">
                            <ActionMenu
                              compact
                              items={[
                                { label: 'Edit Agenda', onClick: () => openEditCalendar(ev) },
                                {
                                  label: 'Hapus Agenda',
                                  danger: true,
                                  onClick: () => setPendingDelete({ kind: 'calendar', id: ev.id, label: ev.judul }),
                                },
                              ]}
                            />
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* Drawers */}
      <Drawer
        open={classDrawer}
        onClose={() => setClassDrawer(false)}
        title={editingClassId ? 'Edit Rombel / Kelas' : 'Tambah Rombel / Kelas'}
        subtitle="Mendukung guru dengan beberapa mata pelajaran atau lintas tingkat."
        footer={
          <>
            <Button variant="secondary" onClick={() => setClassDrawer(false)}>
              Batal
            </Button>
            <Button variant="primary" onClick={saveClass}>
              Simpan Kelas
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Nama Kelas / Rombel" required>
              <Input
                value={classForm.nama}
                onChange={(e) => setClassForm({ ...classForm, nama: e.target.value })}
                placeholder="Misal: VII-A"
              />
            </Field>
            <Field label="Tingkat">
              <Input
                value={classForm.tingkat}
                onChange={(e) => setClassForm({ ...classForm, tingkat: e.target.value })}
                placeholder="Misal: Kelas 7"
              />
            </Field>
          </div>
          <Field label="Mata Pelajaran" required>
            <Input
              value={classForm.mapel}
              onChange={(e) => setClassForm({ ...classForm, mapel: e.target.value })}
              placeholder="Misal: Matematika"
            />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="JP / Minggu">
              <Input
                type="number"
                min={1}
                value={classForm.jpPerMinggu}
                onChange={(e) => setClassForm({ ...classForm, jpPerMinggu: e.target.value })}
              />
            </Field>
            <Field label={`${db.settings.labels.ketuntasan} Khusus`} hint={`Default ${db.settings.kktp}`}>
              <Input
                type="number"
                min={0}
                max={100}
                value={classForm.kktpOverride}
                onChange={(e) => setClassForm({ ...classForm, kktpOverride: e.target.value })}
                placeholder={String(db.settings.kktp)}
              />
            </Field>
            <Field label="Ruang">
              <Input
                value={classForm.ruang}
                onChange={(e) => setClassForm({ ...classForm, ruang: e.target.value })}
                placeholder="R. 102"
              />
            </Field>
          </div>
          <Field label="Wali Kelas (Opsional)" hint="Untuk koordinasi siswa yang perlu bimbingan atau remedial">
            <Input
              value={classForm.waliKelas}
              onChange={(e) => setClassForm({ ...classForm, waliKelas: e.target.value })}
              placeholder="Misal: Dra. Siti Aminah"
            />
          </Field>
        </div>
      </Drawer>

      <Drawer
        open={studentDrawer}
        onClose={() => setStudentDrawer(false)}
        title={editingStudentId ? 'Edit Data Siswa' : 'Tambah Siswa'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setStudentDrawer(false)}>
              Batal
            </Button>
            <Button variant="primary" onClick={saveStudent}>
              Simpan Siswa
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Kelas" required>
            <Select value={studentForm.classId} onChange={(e) => setStudentForm({ ...studentForm, classId: e.target.value })}>
              <option value="">Pilih kelas...</option>
              {db.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nama} — {c.mapel}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Nama Lengkap" required>
            <Input
              value={studentForm.nama}
              onChange={(e) => setStudentForm({ ...studentForm, nama: e.target.value })}
              placeholder="Nama sesuai dapodik/emis"
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="NIS">
              <Input value={studentForm.nis} onChange={(e) => setStudentForm({ ...studentForm, nis: e.target.value })} />
            </Field>
            <Field label="NISN">
              <Input value={studentForm.nisn} onChange={(e) => setStudentForm({ ...studentForm, nisn: e.target.value })} />
            </Field>
          </div>
          <Field label="Jenis Kelamin">
            <Select
              value={studentForm.jenisKelamin}
              onChange={(e) => setStudentForm({ ...studentForm, jenisKelamin: e.target.value as 'L' | 'P' })}
            >
              <option value="L">Laki-laki (L)</option>
              <option value="P">Perempuan (P)</option>
            </Select>
          </Field>
          <Field label="Catatan Guru">
            <Textarea
              rows={3}
              value={studentForm.catatan}
              onChange={(e) => setStudentForm({ ...studentForm, catatan: e.target.value })}
              placeholder="Opsional (kebutuhan belajar, peran kelas, dll.)"
            />
          </Field>
        </div>
      </Drawer>

      <Drawer
        open={scheduleDrawer}
        onClose={() => setScheduleDrawer(false)}
        title={editingScheduleId ? 'Edit Jadwal Mengajar' : 'Tambah Jadwal Mengajar'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setScheduleDrawer(false)}>
              Batal
            </Button>
            <Button variant="primary" onClick={saveSchedule}>
              Simpan Jadwal
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Hari">
              <Select
                value={scheduleForm.day}
                onChange={(e) => setScheduleForm({ ...scheduleForm, day: e.target.value as DayName })}
              >
                {DAYS_ORDER.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Jam ke-">
              <Input
                value={scheduleForm.jamKe}
                onChange={(e) => setScheduleForm({ ...scheduleForm, jamKe: e.target.value })}
                placeholder="1–2"
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Mulai">
              <Input
                type="time"
                value={scheduleForm.mulai}
                onChange={(e) => setScheduleForm({ ...scheduleForm, mulai: e.target.value })}
              />
            </Field>
            <Field label="Selesai">
              <Input
                type="time"
                value={scheduleForm.selesai}
                onChange={(e) => setScheduleForm({ ...scheduleForm, selesai: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Kelas & Mata Pelajaran" required>
            <Select value={scheduleForm.classId} onChange={(e) => setScheduleForm({ ...scheduleForm, classId: e.target.value })}>
              <option value="">Pilih kelas...</option>
              {db.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nama} — {c.mapel}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Ruang">
            <Input
              value={scheduleForm.ruang}
              onChange={(e) => setScheduleForm({ ...scheduleForm, ruang: e.target.value })}
              placeholder="R. 102"
            />
          </Field>
        </div>
      </Drawer>

      <Drawer
        open={calendarDrawer}
        onClose={() => setCalendarDrawer(false)}
        title={editingCalendarId ? 'Edit Agenda Kalender Akademik' : 'Tambah Agenda Kalender Akademik'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCalendarDrawer(false)}>
              Batal
            </Button>
            <Button variant="primary" onClick={saveCalendar}>
              Simpan Agenda
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Judul Agenda / Hari Libur" required>
            <Input
              value={calendarForm.judul}
              onChange={(e) => setCalendarForm({ ...calendarForm, judul: e.target.value })}
              placeholder="Misal: Libur Awal Ramadan"
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Tanggal Mulai">
              <Input
                type="date"
                value={calendarForm.tanggalMulai}
                onChange={(e) => setCalendarForm({ ...calendarForm, tanggalMulai: e.target.value })}
              />
            </Field>
            <Field label="Tanggal Selesai">
              <Input
                type="date"
                value={calendarForm.tanggalSelesai}
                onChange={(e) => setCalendarForm({ ...calendarForm, tanggalSelesai: e.target.value })}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Kategori">
              <Select
                value={calendarForm.jenis}
                onChange={(e) => setCalendarForm({ ...calendarForm, jenis: e.target.value as CalendarEvent['jenis'] })}
              >
                <option value="Efektif">Hari Efektif</option>
                <option value="Libur">Libur</option>
                <option value="Ujian">Ujian ({db.settings.labels.ujianTengah}/{db.settings.labels.ujianAkhir})</option>
                <option value="Kegiatan">Kegiatan Sekolah</option>
              </Select>
            </Field>
            <Field label="Semester">
              <Select
                value={calendarForm.semester}
                onChange={(e) => setCalendarForm({ ...calendarForm, semester: e.target.value as 'Ganjil' | 'Genap' })}
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </Select>
            </Field>
          </div>
        </div>
      </Drawer>
    </div>
  );
};
