import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CalendarDays, Download, Plus, Search, Upload, Users } from 'lucide-react';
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F2440]">Kelas, Siswa &amp; Jadwal</h1>
          <p className="mt-1 text-sm text-[#4F6A8C]">
            Kelola rombel lintas tingkat, database siswa, jadwal mingguan, dan kalender akademik.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {tab === 'siswa' ? (
            <>
              <Button variant="secondary" onClick={() => fileInputRef.current?.click()} disabled={!activeClassId}>
                <Upload className="h-4 w-4" />
                Import Excel
              </Button>
              <Button variant="secondary" onClick={downloadStudentTemplateCsv}>
                <Download className="h-4 w-4" />
                Unduh Template Excel
              </Button>
              <Button variant="primary" onClick={openNewStudent}>
                <Plus className="h-4 w-4" />
                Tambah Siswa
              </Button>
            </>
          ) : tab === 'rombel' ? (
            <Button variant="primary" onClick={openNewClass}>
              <Plus className="h-4 w-4" />
              Tambah Kelas
            </Button>
          ) : tab === 'jadwal' ? (
            <Button variant="primary" onClick={() => openNewSchedule('Senin')}>
              <Plus className="h-4 w-4" />
              Tambah Jadwal
            </Button>
          ) : (
            <Button variant="primary" onClick={openNewCalendar}>
              <Plus className="h-4 w-4" />
              Tambah Agenda
            </Button>
          )}
          <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleImportFile} />
        </div>
      </div>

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
                <Card key={cls.id} className="overflow-hidden flex flex-col">
                  <div className="flex items-center justify-between border-b border-[#BFD2EA]/80 bg-[#DCE7F5]/70 px-5 py-3">
                    <StatusBadge tone="emerald">{cls.tingkat}</StatusBadge>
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
                  <div className="p-5 flex-1 flex flex-col justify-between gap-5">
                    <div className="space-y-3">
                      <div>
                        <h3 className="text-lg font-semibold text-[#0F2440]">Kelas {cls.nama}</h3>
                        <p className="text-sm text-[#334E6F] mt-0.5">{cls.mapel}</p>
                      </div>
                      <dl className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-[#D3E1F4]">
                        <div>
                          <dt className="text-[#4F6A8C]">Jumlah Siswa</dt>
                          <dd className="mt-0.5 font-mono tabular-nums font-semibold text-[#0F2440]">{studentCount} siswa</dd>
                        </div>
                        <div>
                          <dt className="text-[#4F6A8C]">Alokasi &amp; {db.settings.labels.ketuntasan}</dt>
                          <dd className="mt-0.5 font-mono tabular-nums font-semibold text-[#0F2440]">
                            {cls.jpPerMinggu} JP · {cls.kktpOverride ?? db.settings.kktp}
                          </dd>
                        </div>
                        <div className="col-span-2">
                          <dt className="text-[#4F6A8C]">Hari Mengajar</dt>
                          <dd className="mt-0.5 font-medium text-[#243D5C]">
                            {classDays.length > 0 ? classDays.join(', ') : 'Belum dijadwalkan'}
                          </dd>
                        </div>
                        {cls.waliKelas ? (
                          <div className="col-span-2">
                            <dt className="text-[#4F6A8C]">Wali Kelas</dt>
                            <dd className="mt-0.5 font-medium text-[#243D5C]">{cls.waliKelas}</dd>
                          </div>
                        ) : null}
                      </dl>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="w-full"
                      onClick={() => {
                        setSelectedClassId(cls.id);
                        setTab('siswa');
                      }}
                    >
                      Buka Kelas
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )
      ) : null}

      {/* Tab 2: Data Siswa */}
      {tab === 'siswa' ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="w-full sm:w-56">
              <Select value={activeClassId} onChange={(e) => setSelectedClassId(e.target.value)} aria-label="Filter kelas">
                {db.classes.length === 0 ? <option value="">Belum ada kelas</option> : null}
                {db.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    Kelas {c.nama} — {c.mapel}
                  </option>
                ))}
              </Select>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647E9E]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama / NIS / NISN"
                className="pl-9"
              />
            </div>
          </div>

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
            <Card className="overflow-hidden">
              <div className="overflow-auto max-h-[calc(100vh-280px)]">
                <table className="w-full min-w-[680px] text-sm border-collapse tabular-nums">
                  <thead className="sticky top-0 z-20 bg-[#DCE7F5]">
                    <tr className="border-b border-[#BFD2EA] text-left text-xs font-medium text-[#4F6A8C]">
                      <th className="px-3 py-2.5 w-12 text-center">No</th>
                      <th className="px-3 py-2.5 min-w-[160px]">NIS / NISN</th>
                      <th className="sticky left-0 z-30 bg-[#DCE7F5] px-3 py-2.5 border-r border-[#BFD2EA] min-w-[220px]">
                        Nama Lengkap
                      </th>
                      <th className="px-3 py-2.5 w-16 text-center">JK</th>
                      <th className="px-3 py-2.5">Catatan</th>
                      <th className="px-3 py-2.5 w-16 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#BFD2EA] bg-[#F2F6FC]">
                    {filteredStudents.map((s, idx) => (
                      <tr
                        key={s.id}
                        className={cn(
                          'group h-11 hover:bg-[#D5E5FA]/80 transition-colors',
                          idx % 2 === 1 ? 'bg-[#E9F0FA]' : 'bg-[#F2F6FC]',
                        )}
                      >
                        <td className="px-3 py-2 text-center font-mono tabular-nums text-xs text-[#4F6A8C]">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2 font-mono tabular-nums text-xs text-[#334E6F]">
                          {s.nis || '-'} / {s.nisn || '-'}
                        </td>
                        <td
                          className={cn(
                            'sticky left-0 z-10 group-hover:bg-[#D5E5FA] px-3 py-2 border-r border-[#BFD2EA] font-medium text-[#0F2440]',
                            idx % 2 === 1 ? 'bg-[#E9F0FA]' : 'bg-[#F2F6FC]',
                          )}
                        >
                          {s.nama}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <span className="text-xs font-medium text-[#334E6F]">{s.jenisKelamin}</span>
                        </td>
                        <td className="px-3 py-2 text-xs text-[#4F6A8C]">{s.catatan || '—'}</td>
                        <td className="px-3 py-2 text-right">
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
            </Card>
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
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {DAYS_ORDER.map((day) => {
              const slots = db.schedules
                .filter((s) => s.day === day)
                .sort((a, b) => a.mulai.localeCompare(b.mulai));
              return (
                <Card key={day} className="overflow-hidden">
                  <div className="flex items-center justify-between border-b border-[#BFD2EA]/80 bg-[#DCE7F5]/80 px-4 py-3">
                    <span className="text-sm font-semibold text-[#0F2440]">{day}</span>
                    <button
                      type="button"
                      onClick={() => openNewSchedule(day)}
                      className="text-xs font-semibold text-[#1E40AF] hover:underline"
                    >
                      + Tambah Jam
                    </button>
                  </div>
                  {slots.length === 0 ? (
                    <p className="px-4 py-6 text-xs text-[#647E9E]">Tidak ada jadwal mengajar.</p>
                  ) : (
                    <div className="divide-y divide-[#BFD2EA]/80">
                      {slots.map((slot) => {
                        const cls = classMap.get(slot.classId);
                        const isConflict = overlappingScheduleIds.has(slot.id);
                        return (
                          <div key={slot.id} className="flex items-start justify-between gap-2 px-4 py-3.5 hover:bg-[#DCE7F5]">
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="font-mono tabular-nums text-xs text-[#334E6F]">
                                  {slot.mulai}–{slot.selesai} · Jam {slot.jamKe}
                                </p>
                                {isConflict ? (
                                  <StatusBadge tone="amber" className="text-[10px]">
                                    <AlertTriangle className="h-3 w-3 mr-0.5 inline" />
                                    Bentrok
                                  </StatusBadge>
                                ) : null}
                              </div>
                              <p className="text-sm font-semibold text-[#0F2440] mt-0.5">
                                {cls ? `Kelas ${cls.nama} — ${cls.mapel}` : 'Kelas terhapus'}
                              </p>
                              <p className="text-xs text-[#4F6A8C] mt-0.5">{slot.ruang || cls?.ruang || '-'}</p>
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
                </Card>
              );
            })}
          </div>
        )
      ) : null}

      {/* Tab 4: Kalender Akademik */}
      {tab === 'kalender' ? (
        <div className="space-y-4">
          <Card className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-[#334E6F]">
              Semester aktif <strong className="text-[#0F2440]">{db.settings.profile.semester}</strong> · Tersinkron ke{' '}
              {db.settings.labels.prota}/{db.settings.labels.promes}
            </span>
            <StatusBadge tone="emerald">Estimasi {effectiveWeeksEstimate} minggu efektif</StatusBadge>
          </Card>

          {db.calendar.length === 0 ? (
            <EmptyState
              icon={<CalendarDays className="h-5 w-5" />}
              title="Kalender akademik belum diisi"
              description="Tandai hari libur, jadwal ujian, atau kegiatan sekolah untuk menghitung alokasi minggu efektif."
              actionLabel="Tambah Agenda"
              onAction={openNewCalendar}
            />
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-auto max-h-[calc(100vh-280px)]">
                <table className="w-full min-w-[600px] text-sm border-collapse tabular-nums">
                  <thead className="sticky top-0 z-20 bg-[#DCE7F5]">
                    <tr className="border-b border-[#BFD2EA] text-left text-xs font-medium text-[#4F6A8C]">
                      <th className="px-3 py-2.5">Tanggal</th>
                      <th className="px-3 py-2.5">Agenda / Keterangan</th>
                      <th className="px-3 py-2.5">Kategori</th>
                      <th className="px-3 py-2.5">Semester</th>
                      <th className="px-3 py-2.5 w-16 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#BFD2EA] bg-[#F2F6FC]">
                    {db.calendar
                      .slice()
                      .sort((a, b) => a.tanggalMulai.localeCompare(b.tanggalMulai))
                      .map((ev) => (
                        <tr key={ev.id} className="h-11 hover:bg-[#DCE7F5]">
                          <td className="px-3 py-2 font-mono tabular-nums text-xs text-[#334E6F]">
                            {formatTanggalID(ev.tanggalMulai)}
                            {ev.tanggalSelesai !== ev.tanggalMulai ? ` – ${formatTanggalID(ev.tanggalSelesai)}` : ''}
                          </td>
                          <td className="px-3 py-2 font-medium text-[#0F2440]">{ev.judul}</td>
                          <td className="px-3 py-2">
                            <StatusBadge
                              tone={ev.jenis === 'Libur' ? 'rose' : ev.jenis === 'Ujian' ? 'amber' : 'slate'}
                            >
                              {ev.jenis}
                            </StatusBadge>
                          </td>
                          <td className="px-3 py-2 text-xs text-[#4F6A8C]">{ev.semester}</td>
                          <td className="px-3 py-2 text-right">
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
            </Card>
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
