import React, { useMemo, useRef, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AppDatabase,
  CalendarEvent,
  ClassRoom,
  DAYS_ORDER,
  DayName,
  Student,
  ToastMessage,
} from '../types/app';
import { formatTanggalID, uid } from '../utils/grades';
import {
  downloadStudentTemplateCsv,
  parseStudentsFile,
} from '../services/exportService';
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

interface MobileClassesProps {
  db: AppDatabase;
  initialTab?: string;
  onUpdate: (updater: (prev: AppDatabase) => AppDatabase) => void;
  notify: (title: string, tone?: ToastMessage['tone']) => void;
}

type ClassesTab = 'kelas' | 'siswa' | 'jadwal' | 'kalender';

const DAY_SHORT: Record<DayName, string> = {
  Senin: 'Sen',
  Selasa: 'Sel',
  Rabu: 'Rab',
  Kamis: 'Kam',
  Jumat: 'Jum',
  Sabtu: 'Sab',
};

export const MobileClasses: React.FC<MobileClassesProps> = ({
  db,
  initialTab,
  onUpdate,
  notify,
}) => {
  const resolveTab = (t?: string): ClassesTab =>
    t === 'siswa' || t === 'jadwal' || t === 'kalender' ? t : 'kelas';

  const [tab, setTab] = useState<ClassesTab>(() => resolveTab(initialTab));
  const [selectedClassId, setSelectedClassId] = useState<string>(db.classes[0]?.id || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [dayFilter, setDayFilter] = useState<DayName | 'Semua'>('Semua');
  const [classPickerOpen, setClassPickerOpen] = useState(false);

  // Forms inside sheets
  const [classSheetOpen, setClassSheetOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassRoom | null>(null);
  const [classForm, setClassForm] = useState({
    nama: '',
    tingkat: '',
    mapel: '',
    jpPerMinggu: '4',
    kktpOverride: '',
    ruang: '',
    waliKelas: '',
  });

  const [studentSheetOpen, setStudentSheetOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [studentForm, setStudentForm] = useState({
    classId: db.classes[0]?.id || '',
    nis: '',
    nisn: '',
    nama: '',
    jenisKelamin: 'L' as 'L' | 'P',
    catatan: '',
  });

  const [scheduleSheetOpen, setScheduleSheetOpen] = useState(false);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);
  const [scheduleForm, setScheduleForm] = useState({
    day: 'Senin' as DayName,
    jamKe: '1-2',
    mulai: '07:00',
    selesai: '08:20',
    classId: db.classes[0]?.id || '',
    ruang: '',
  });

  const [calendarSheetOpen, setCalendarSheetOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [eventForm, setEventForm] = useState({
    judul: '',
    tanggalMulai: new Date().toISOString().slice(0, 10),
    tanggalSelesai: new Date().toISOString().slice(0, 10),
    jenis: 'Kegiatan' as CalendarEvent['jenis'],
    semester: db.settings.profile.semester,
  });

  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeClassId =
    db.classes.some((c) => c.id === selectedClassId) ? selectedClassId : db.classes[0]?.id || '';
  const activeClass = useMemo(
    () => db.classes.find((c) => c.id === activeClassId),
    [db.classes, activeClassId],
  );
  const classMap = useMemo(() => new Map(db.classes.map((c) => [c.id, c])), [db.classes]);

  const studentCounts = useMemo(() => {
    const map = new Map<string, number>();
    db.students.forEach((s) => map.set(s.classId, (map.get(s.classId) || 0) + 1));
    return map;
  }, [db.students]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.students
      .filter((s) => (!activeClassId || s.classId === activeClassId))
      .filter(
        (s) =>
          !q ||
          s.nama.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          s.nisn.toLowerCase().includes(q),
      )
      .sort((a, b) => a.nama.localeCompare(b.nama));
  }, [db.students, activeClassId, searchQuery]);

  const filteredSchedules = useMemo(() => {
    return db.schedules
      .filter((s) => dayFilter === 'Semua' || s.day === dayFilter)
      .sort((a, b) => {
        const dDiff = DAYS_ORDER.indexOf(a.day) - DAYS_ORDER.indexOf(b.day);
        return dDiff !== 0 ? dDiff : a.mulai.localeCompare(b.mulai);
      });
  }, [db.schedules, dayFilter]);

  const sortedEvents = useMemo(
    () =>
      [...db.calendar].sort((a, b) => a.tanggalMulai.localeCompare(b.tanggalMulai)),
    [db.calendar],
  );

  // Handlers: Class
  const openNewClass = () => {
    setEditingClass(null);
    setClassForm({
      nama: '',
      tingkat: '',
      mapel: '',
      jpPerMinggu: '4',
      kktpOverride: '',
      ruang: '',
      waliKelas: '',
    });
    setClassSheetOpen(true);
  };

  const openEditClass = (cls: ClassRoom) => {
    setEditingClass(cls);
    setClassForm({
      nama: cls.nama,
      tingkat: cls.tingkat,
      mapel: cls.mapel,
      jpPerMinggu: String(cls.jpPerMinggu || 4),
      kktpOverride: cls.kktpOverride !== null ? String(cls.kktpOverride) : '',
      ruang: cls.ruang || '',
      waliKelas: cls.waliKelas || '',
    });
    setClassSheetOpen(true);
  };

  const saveClass = () => {
    if (!classForm.nama.trim() || !classForm.mapel.trim()) {
      notify('Nama kelas dan mata pelajaran wajib diisi.', 'error');
      return;
    }
    const payload: ClassRoom = {
      id: editingClass?.id || uid('cls'),
      nama: classForm.nama.trim(),
      tingkat: classForm.tingkat.trim() || classForm.nama.trim(),
      mapel: classForm.mapel.trim(),
      jpPerMinggu: Math.max(1, Number(classForm.jpPerMinggu) || 4),
      kktpOverride: classForm.kktpOverride.trim() ? Number(classForm.kktpOverride) : null,
      ruang: classForm.ruang.trim(),
      waliKelas: classForm.waliKelas.trim(),
      createdAt: editingClass?.createdAt || new Date().toISOString().slice(0, 10),
    };
    onUpdate((prev) => ({
      ...prev,
      classes: editingClass
        ? prev.classes.map((c) => (c.id === payload.id ? payload : c))
        : [...prev.classes, payload],
    }));
    setSelectedClassId(payload.id);
    setClassSheetOpen(false);
    notify(editingClass ? 'Kelas diperbarui.' : 'Kelas baru ditambahkan.', 'success');
  };

  // Handlers: Student
  const openNewStudent = () => {
    setEditingStudent(null);
    setStudentForm({
      classId: activeClassId || db.classes[0]?.id || '',
      nis: '',
      nisn: '',
      nama: '',
      jenisKelamin: 'L',
      catatan: '',
    });
    setStudentSheetOpen(true);
  };

  const openEditStudent = (st: Student) => {
    setEditingStudent(st);
    setStudentForm({
      classId: st.classId,
      nis: st.nis,
      nisn: st.nisn,
      nama: st.nama,
      jenisKelamin: st.jenisKelamin,
      catatan: st.catatan || '',
    });
    setStudentSheetOpen(true);
  };

  const saveStudent = () => {
    if (!studentForm.nama.trim() || !studentForm.classId) {
      notify('Nama siswa dan kelas wajib diisi.', 'error');
      return;
    }
    const payload: Student = {
      id: editingStudent?.id || uid('st'),
      classId: studentForm.classId,
      nis: studentForm.nis.trim(),
      nisn: studentForm.nisn.trim(),
      nama: studentForm.nama.trim(),
      jenisKelamin: studentForm.jenisKelamin,
      catatan: studentForm.catatan.trim(),
    };
    onUpdate((prev) => ({
      ...prev,
      students: editingStudent
        ? prev.students.map((s) => (s.id === payload.id ? payload : s))
        : [...prev.students, payload],
    }));
    setStudentSheetOpen(false);
    notify(editingStudent ? 'Data siswa diperbarui.' : 'Siswa ditambahkan.', 'success');
  };

  const handleImportStudents = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeClassId) return;
    try {
      const parsed = await parseStudentsFile(file, activeClassId);
      if (parsed.length === 0) {
        notify('Tidak ada baris siswa valid di berkas.', 'error');
        return;
      }
      onUpdate((prev) => ({
        ...prev,
        students: [...prev.students, ...parsed.map((p) => ({ ...p, id: uid('st') }))],
      }));
      notify(`${parsed.length} siswa berhasil diimpor.`, 'success');
    } catch {
      notify('Gagal membaca berkas Excel/CSV.', 'error');
    }
  };

  // Handlers: Schedule
  const openNewSchedule = () => {
    setEditingScheduleId(null);
    setScheduleForm({
      day: dayFilter === 'Semua' ? 'Senin' : dayFilter,
      jamKe: '1-2',
      mulai: '07:00',
      selesai: '08:20',
      classId: activeClassId || db.classes[0]?.id || '',
      ruang: '',
    });
    setScheduleSheetOpen(true);
  };

  const openEditSchedule = (slot: AppDatabase['schedules'][number]) => {
    setEditingScheduleId(slot.id);
    setScheduleForm({
      day: slot.day,
      jamKe: slot.jamKe,
      mulai: slot.mulai,
      selesai: slot.selesai,
      classId: slot.classId,
      ruang: slot.ruang || '',
    });
    setScheduleSheetOpen(true);
  };

  const saveSchedule = () => {
    if (!scheduleForm.classId) {
      notify('Pilih kelas terlebih dahulu.', 'error');
      return;
    }
    const payload = {
      id: editingScheduleId || uid('sch'),
      day: scheduleForm.day,
      jamKe: scheduleForm.jamKe.trim() || '1-2',
      mulai: scheduleForm.mulai,
      selesai: scheduleForm.selesai,
      classId: scheduleForm.classId,
      ruang: scheduleForm.ruang.trim(),
    };
    onUpdate((prev) => ({
      ...prev,
      schedules: editingScheduleId
        ? prev.schedules.map((s) => (s.id === payload.id ? payload : s))
        : [...prev.schedules, payload],
    }));
    setScheduleSheetOpen(false);
    notify(editingScheduleId ? 'Jadwal diperbarui.' : 'Jadwal ditambahkan.', 'success');
  };

  // Handlers: Calendar Event
  const openNewEvent = () => {
    setEditingEventId(null);
    const today = new Date().toISOString().slice(0, 10);
    setEventForm({
      judul: '',
      tanggalMulai: today,
      tanggalSelesai: today,
      jenis: 'Kegiatan',
      semester: db.settings.profile.semester,
    });
    setCalendarSheetOpen(true);
  };

  const openEditEvent = (ev: CalendarEvent) => {
    setEditingEventId(ev.id);
    setEventForm({
      judul: ev.judul,
      tanggalMulai: ev.tanggalMulai,
      tanggalSelesai: ev.tanggalSelesai || ev.tanggalMulai,
      jenis: ev.jenis,
      semester: ev.semester,
    });
    setCalendarSheetOpen(true);
  };

  const saveEvent = () => {
    if (!eventForm.judul.trim()) {
      notify('Judul agenda wajib diisi.', 'error');
      return;
    }
    const payload: CalendarEvent = {
      id: editingEventId || uid('ev'),
      judul: eventForm.judul.trim(),
      tanggalMulai: eventForm.tanggalMulai,
      tanggalSelesai: eventForm.tanggalSelesai || eventForm.tanggalMulai,
      jenis: eventForm.jenis,
      semester: eventForm.semester,
    };
    onUpdate((prev) => ({
      ...prev,
      calendar: editingEventId
        ? prev.calendar.map((ev) => (ev.id === payload.id ? payload : ev))
        : [...prev.calendar, payload],
    }));
    setCalendarSheetOpen(false);
    notify(editingEventId ? 'Agenda diperbarui.' : 'Agenda ditambahkan.', 'success');
  };

  const handlePrimaryAdd = () => {
    if (tab === 'kelas') openNewClass();
    else if (tab === 'siswa') openNewStudent();
    else if (tab === 'jadwal') openNewSchedule();
    else openNewEvent();
  };

  return (
    <div className="space-y-2.5">
      {/* Compact Tab Bar + Add Button */}
      <div className="flex items-center gap-1.5">
        <MobileSegmented
          className="flex-1"
          active={tab}
          onChange={setTab}
          items={[
            { id: 'kelas', label: 'Rombel', count: db.classes.length },
            { id: 'siswa', label: 'Siswa' },
            { id: 'jadwal', label: 'Jadwal' },
            { id: 'kalender', label: 'Kalender' },
          ]}
        />
        <button
          type="button"
          onClick={handlePrimaryAdd}
          aria-label="Tambah"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white active:scale-95"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      {/* TAB: ROMBEL / KELAS */}
      {tab === 'kelas' ? (
        db.classes.length === 0 ? (
          <MobileEmpty
            title="Belum ada kelas"
            description="Tambahkan rombel yang Anda ampu untuk mulai mencatat siswa dan jadwal."
            action={
              <button type="button" onClick={openNewClass} className={mBtnPrimaryCls}>
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Kelas</span>
              </button>
            }
          />
        ) : (
          <div className="space-y-2">
            {db.classes.map((cls) => (
              <div key={cls.id} className={cn(mCardCls, 'p-3')}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-[13px] font-semibold text-slate-900 truncate">
                      {cls.nama} · {cls.mapel}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                      {studentCounts.get(cls.id) || 0} siswa · {cls.jpPerMinggu} JP/mgg ·{' '}
                      {db.settings.labels.ketuntasan} {cls.kktpOverride ?? db.settings.kktp}
                      {cls.ruang ? ` · ${cls.ruang}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditClass(cls)}
                      aria-label="Edit kelas"
                      className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          title: `Hapus kelas ${cls.nama}?`,
                          message: 'Kelas dan keterkaitannya pada jadwal akan dihapus.',
                          onConfirm: () => {
                            onUpdate((prev) => ({
                              ...prev,
                              classes: prev.classes.filter((c) => c.id !== cls.id),
                            }));
                            setConfirmState(null);
                            notify('Kelas dihapus.', 'info');
                          },
                        })
                      }
                      aria-label="Hapus kelas"
                      className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="mt-2 pt-2 border-t border-slate-100 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedClassId(cls.id);
                      setTab('siswa');
                    }}
                    className="h-7 rounded-md border border-slate-200 bg-slate-50/70 px-2.5 text-[11px] font-medium text-slate-700 active:bg-slate-100"
                  >
                    Lihat Siswa
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : null}

      {/* TAB: SISWA */}
      {tab === 'siswa' ? (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <MobileFilterTrigger
              className="flex-1"
              label={activeClass ? `${activeClass.nama} · ${activeClass.mapel}` : 'Pilih kelas'}
              onClick={() => setClassPickerOpen(true)}
              rightSlot={<ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />}
            />
            <button
              type="button"
              onClick={downloadStudentTemplateCsv}
              title="Unduh templat Excel"
              className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 active:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Impor Excel/CSV"
              disabled={!activeClassId}
              className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 active:bg-slate-50 disabled:opacity-40"
            >
              <Upload className="h-3.5 w-3.5" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => void handleImportStudents(e)}
            />
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama atau NIS siswa..."
              className={cn(mInputCls, 'pl-8 h-8.5')}
            />
          </div>

          {filteredStudents.length === 0 ? (
            <MobileEmpty
              title="Belum ada siswa"
              description="Tambahkan siswa manual atau impor dari berkas Excel."
              action={
                db.classes.length > 0 ? (
                  <button type="button" onClick={openNewStudent} className={mBtnPrimaryCls}>
                    <Plus className="h-3.5 w-3.5" />
                    <span>Tambah Siswa</span>
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className={cn(mCardCls, 'overflow-hidden divide-y divide-slate-100')}>
              <div className="flex items-center justify-between bg-slate-50/70 px-3 py-1.5 text-[10.5px] font-medium text-slate-500">
                <span>Daftar Siswa</span>
                <span className="tabular-nums">{filteredStudents.length} orang</span>
              </div>
              {filteredStudents.map((st, idx) => (
                <div key={st.id} className="flex items-center gap-2 px-3 py-2">
                  <span className="w-5 text-[10.5px] text-slate-400 tabular-nums shrink-0">
                    {idx + 1}.
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] font-medium text-slate-900 truncate">{st.nama}</p>
                    <p className="text-[10.5px] text-slate-500 tabular-nums truncate">
                      {st.jenisKelamin}
                      {st.nis ? ` · NIS ${st.nis}` : ''}
                      {st.nisn ? ` · ${st.nisn}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditStudent(st)}
                      aria-label="Edit siswa"
                      className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          title: 'Hapus siswa?',
                          message: `Hapus ${st.nama} dari daftar kelas?`,
                          onConfirm: () => {
                            onUpdate((prev) => ({
                              ...prev,
                              students: prev.students.filter((x) => x.id !== st.id),
                            }));
                            setConfirmState(null);
                            notify('Siswa dihapus.', 'info');
                          },
                        })
                      }
                      aria-label="Hapus siswa"
                      className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* TAB: JADWAL */}
      {tab === 'jadwal' ? (
        <div className="space-y-2">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
            {(['Semua', ...DAYS_ORDER] as Array<'Semua' | DayName>).map((day) => {
              const active = dayFilter === day;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setDayFilter(day)}
                  className={cn(
                    'h-7 rounded-lg px-2.5 text-[11px] font-medium whitespace-nowrap shrink-0 border transition-colors',
                    active
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-600',
                  )}
                >
                  {day === 'Semua' ? 'Semua' : DAY_SHORT[day]}
                </button>
              );
            })}
          </div>

          {filteredSchedules.length === 0 ? (
            <MobileEmpty
              title="Belum ada jadwal"
              description="Atur jadwal mengajar agar kelas aktif muncul otomatis di Beranda."
              action={
                db.classes.length > 0 ? (
                  <button type="button" onClick={openNewSchedule} className={mBtnPrimaryCls}>
                    <Plus className="h-3.5 w-3.5" />
                    <span>Tambah Jadwal</span>
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className={cn(mCardCls, 'overflow-hidden divide-y divide-slate-100')}>
              {filteredSchedules.map((slot) => {
                const cls = classMap.get(slot.classId);
                return (
                  <div key={slot.id} className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-medium text-slate-900 truncate">
                        {cls?.nama || 'Kelas'} · {cls?.mapel || '-'}
                      </p>
                      <p className="text-[10.5px] text-slate-500 tabular-nums truncate">
                        {slot.day} · {slot.mulai}–{slot.selesai} · Jam {slot.jamKe}
                        {slot.ruang ? ` · ${slot.ruang}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditSchedule(slot)}
                        aria-label="Edit jadwal"
                        className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            title: 'Hapus slot jadwal?',
                            message: `Hapus jadwal ${slot.day} jam ${slot.jamKe}?`,
                            onConfirm: () => {
                              onUpdate((prev) => ({
                                ...prev,
                                schedules: prev.schedules.filter((s) => s.id !== slot.id),
                              }));
                              setConfirmState(null);
                              notify('Jadwal dihapus.', 'info');
                            },
                          })
                        }
                        aria-label="Hapus jadwal"
                        className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* TAB: KALENDER */}
      {tab === 'kalender' ? (
        sortedEvents.length === 0 ? (
          <MobileEmpty
            title="Belum ada agenda kalender"
            description="Catat hari libur, ujian, atau kegiatan sekolah untuk hitungan minggu efektif."
            action={
              <button type="button" onClick={openNewEvent} className={mBtnPrimaryCls}>
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Agenda</span>
              </button>
            }
          />
        ) : (
          <div className={cn(mCardCls, 'overflow-hidden divide-y divide-slate-100')}>
            {sortedEvents.map((ev) => (
              <div key={ev.id} className="flex items-start justify-between gap-2 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-[12.5px] font-medium text-slate-900 truncate">{ev.judul}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-[10.5px] text-slate-500">
                    <Calendar className="h-3 w-3 shrink-0" />
                    <span className="truncate">
                      {formatTanggalID(ev.tanggalMulai)}
                      {ev.tanggalSelesai && ev.tanggalSelesai !== ev.tanggalMulai
                        ? ` – ${formatTanggalID(ev.tanggalSelesai)}`
                        : ''}
                    </span>
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {ev.jenis} · Semester {ev.semester}
                  </p>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditEvent(ev)}
                    aria-label="Edit agenda"
                    className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmState({
                        title: 'Hapus agenda?',
                        message: `Hapus "${ev.judul}" dari kalender akademik?`,
                        onConfirm: () => {
                          onUpdate((prev) => ({
                            ...prev,
                            calendar: prev.calendar.filter((x) => x.id !== ev.id),
                          }));
                          setConfirmState(null);
                          notify('Agenda dihapus.', 'info');
                        },
                      })
                    }
                    aria-label="Hapus agenda"
                    className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : null}

      {/* Class Picker Sheet */}
      <MobileSheet
        open={classPickerOpen}
        onClose={() => setClassPickerOpen(false)}
        title="Pilih Kelas"
      >
        <div className="divide-y divide-slate-100">
          {db.classes.map((cls) => {
            const active = cls.id === activeClassId;
            return (
              <button
                key={cls.id}
                type="button"
                onClick={() => {
                  setSelectedClassId(cls.id);
                  setClassPickerOpen(false);
                }}
                className={cn(
                  'flex w-full items-center justify-between px-2 py-2.5 text-left rounded-lg',
                  active ? 'bg-slate-100' : 'active:bg-slate-50',
                )}
              >
                <div className="min-w-0">
                  <p className="text-[12.5px] font-medium text-slate-900 truncate">
                    {cls.nama} · {cls.mapel}
                  </p>
                  <p className="text-[10.5px] text-slate-500">
                    {studentCounts.get(cls.id) || 0} siswa · {cls.jpPerMinggu} JP
                  </p>
                </div>
                {active ? <span className="text-[11px] font-semibold text-slate-900">Aktif</span> : null}
              </button>
            );
          })}
        </div>
      </MobileSheet>

      {/* Class Form Sheet */}
      <MobileSheet
        open={classSheetOpen}
        onClose={() => setClassSheetOpen(false)}
        title={editingClass ? 'Edit Kelas' : 'Tambah Kelas'}
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setClassSheetOpen(false)} className={mBtnSecondaryCls}>
              Batal
            </button>
            <button type="button" onClick={saveClass} className={mBtnPrimaryCls}>
              Simpan
            </button>
          </div>
        }
      >
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={mLabelCls}>Nama Rombel</label>
              <input
                className={mInputCls}
                value={classForm.nama}
                onChange={(e) => setClassForm({ ...classForm, nama: e.target.value })}
                placeholder="Mis. VII-A"
              />
            </div>
            <div>
              <label className={mLabelCls}>Tingkat</label>
              <input
                className={mInputCls}
                value={classForm.tingkat}
                onChange={(e) => setClassForm({ ...classForm, tingkat: e.target.value })}
                placeholder="Mis. Kelas 7"
              />
            </div>
          </div>
          <div>
            <label className={mLabelCls}>Mata Pelajaran</label>
            <input
              className={mInputCls}
              value={classForm.mapel}
              onChange={(e) => setClassForm({ ...classForm, mapel: e.target.value })}
              placeholder="Mis. Matematika"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={mLabelCls}>JP / Minggu</label>
              <input
                type="number"
                inputMode="numeric"
                className={mInputCls}
                value={classForm.jpPerMinggu}
                onChange={(e) => setClassForm({ ...classForm, jpPerMinggu: e.target.value })}
              />
            </div>
            <div>
              <label className={mLabelCls}>{db.settings.labels.ketuntasan} (opsional)</label>
              <input
                type="number"
                inputMode="numeric"
                className={mInputCls}
                value={classForm.kktpOverride}
                onChange={(e) => setClassForm({ ...classForm, kktpOverride: e.target.value })}
                placeholder={String(db.settings.kktp)}
              />
            </div>
          </div>
          <div>
            <label className={mLabelCls}>Ruang Kelas</label>
            <input
              className={mInputCls}
              value={classForm.ruang}
              onChange={(e) => setClassForm({ ...classForm, ruang: e.target.value })}
              placeholder="Mis. R.102"
            />
          </div>
        </div>
      </MobileSheet>

      {/* Student Form Sheet */}
      <MobileSheet
        open={studentSheetOpen}
        onClose={() => setStudentSheetOpen(false)}
        title={editingStudent ? 'Edit Siswa' : 'Tambah Siswa'}
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setStudentSheetOpen(false)} className={mBtnSecondaryCls}>
              Batal
            </button>
            <button type="button" onClick={saveStudent} className={mBtnPrimaryCls}>
              Simpan
            </button>
          </div>
        }
      >
        <div className="space-y-2.5">
          <div>
            <label className={mLabelCls}>Kelas</label>
            <select
              className={mSelectCls}
              value={studentForm.classId}
              onChange={(e) => setStudentForm({ ...studentForm, classId: e.target.value })}
            >
              {db.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nama} — {c.mapel}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={mLabelCls}>Nama Lengkap</label>
            <input
              className={mInputCls}
              value={studentForm.nama}
              onChange={(e) => setStudentForm({ ...studentForm, nama: e.target.value })}
              placeholder="Nama siswa"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={mLabelCls}>NIS</label>
              <input
                className={mInputCls}
                value={studentForm.nis}
                onChange={(e) => setStudentForm({ ...studentForm, nis: e.target.value })}
              />
            </div>
            <div>
              <label className={mLabelCls}>Jenis Kelamin</label>
              <select
                className={mSelectCls}
                value={studentForm.jenisKelamin}
                onChange={(e) =>
                  setStudentForm({ ...studentForm, jenisKelamin: e.target.value as 'L' | 'P' })
                }
              >
                <option value="L">Laki-laki (L)</option>
                <option value="P">Perempuan (P)</option>
              </select>
            </div>
          </div>
          <div>
            <label className={mLabelCls}>NISN (opsional)</label>
            <input
              className={mInputCls}
              value={studentForm.nisn}
              onChange={(e) => setStudentForm({ ...studentForm, nisn: e.target.value })}
            />
          </div>
          <div>
            <label className={mLabelCls}>Catatan</label>
            <textarea
              rows={2}
              className={mTextareaCls}
              value={studentForm.catatan}
              onChange={(e) => setStudentForm({ ...studentForm, catatan: e.target.value })}
            />
          </div>
        </div>
      </MobileSheet>

      {/* Schedule Form Sheet */}
      <MobileSheet
        open={scheduleSheetOpen}
        onClose={() => setScheduleSheetOpen(false)}
        title={editingScheduleId ? 'Edit Jadwal' : 'Tambah Jadwal'}
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setScheduleSheetOpen(false)} className={mBtnSecondaryCls}>
              Batal
            </button>
            <button type="button" onClick={saveSchedule} className={mBtnPrimaryCls}>
              Simpan
            </button>
          </div>
        }
      >
        <div className="space-y-2.5">
          <div>
            <label className={mLabelCls}>Kelas</label>
            <select
              className={mSelectCls}
              value={scheduleForm.classId}
              onChange={(e) => setScheduleForm({ ...scheduleForm, classId: e.target.value })}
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
              <label className={mLabelCls}>Hari</label>
              <select
                className={mSelectCls}
                value={scheduleForm.day}
                onChange={(e) => setScheduleForm({ ...scheduleForm, day: e.target.value as DayName })}
              >
                {DAYS_ORDER.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={mLabelCls}>Jam Ke-</label>
              <input
                className={mInputCls}
                value={scheduleForm.jamKe}
                onChange={(e) => setScheduleForm({ ...scheduleForm, jamKe: e.target.value })}
                placeholder="1-2"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={mLabelCls}>Mulai</label>
              <input
                type="time"
                className={mInputCls}
                value={scheduleForm.mulai}
                onChange={(e) => setScheduleForm({ ...scheduleForm, mulai: e.target.value })}
              />
            </div>
            <div>
              <label className={mLabelCls}>Selesai</label>
              <input
                type="time"
                className={mInputCls}
                value={scheduleForm.selesai}
                onChange={(e) => setScheduleForm({ ...scheduleForm, selesai: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className={mLabelCls}>Ruang (opsional)</label>
            <input
              className={mInputCls}
              value={scheduleForm.ruang}
              onChange={(e) => setScheduleForm({ ...scheduleForm, ruang: e.target.value })}
            />
          </div>
        </div>
      </MobileSheet>

      {/* Calendar Event Sheet */}
      <MobileSheet
        open={calendarSheetOpen}
        onClose={() => setCalendarSheetOpen(false)}
        title={editingEventId ? 'Edit Agenda' : 'Tambah Agenda'}
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCalendarSheetOpen(false)} className={mBtnSecondaryCls}>
              Batal
            </button>
            <button type="button" onClick={saveEvent} className={mBtnPrimaryCls}>
              Simpan
            </button>
          </div>
        }
      >
        <div className="space-y-2.5">
          <div>
            <label className={mLabelCls}>Judul Agenda</label>
            <input
              className={mInputCls}
              value={eventForm.judul}
              onChange={(e) => setEventForm({ ...eventForm, judul: e.target.value })}
              placeholder="Mis. Libur Semester / STS"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={mLabelCls}>Mulai</label>
              <input
                type="date"
                className={mInputCls}
                value={eventForm.tanggalMulai}
                onChange={(e) => setEventForm({ ...eventForm, tanggalMulai: e.target.value })}
              />
            </div>
            <div>
              <label className={mLabelCls}>Selesai</label>
              <input
                type="date"
                className={mInputCls}
                value={eventForm.tanggalSelesai}
                onChange={(e) => setEventForm({ ...eventForm, tanggalSelesai: e.target.value })}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={mLabelCls}>Kategori</label>
              <select
                className={mSelectCls}
                value={eventForm.jenis}
                onChange={(e) =>
                  setEventForm({ ...eventForm, jenis: e.target.value as CalendarEvent['jenis'] })
                }
              >
                <option value="Efektif">Efektif</option>
                <option value="Kegiatan">Kegiatan</option>
                <option value="Ujian">Ujian</option>
                <option value="Libur">Libur</option>
              </select>
            </div>
            <div>
              <label className={mLabelCls}>Semester</label>
              <select
                className={mSelectCls}
                value={eventForm.semester}
                onChange={(e) =>
                  setEventForm({ ...eventForm, semester: e.target.value as 'Ganjil' | 'Genap' })
                }
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>
          </div>
        </div>
      </MobileSheet>

      <MobileConfirm
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        onConfirm={() => confirmState?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
};
