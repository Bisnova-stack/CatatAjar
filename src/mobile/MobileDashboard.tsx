import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Compass,
  NotebookPen,
  Users,
} from 'lucide-react';
import { AppDatabase, DAYS_ORDER, DayName, NavRoute } from '../types/app';
import {
  computeAttendancePercentage,
  formatTanggalID,
  getIndonesianDayName,
  getTodayISO,
  isDateInCurrentWeek,
} from '../utils/grades';
import {
  GettingStartedGuide,
  countGuideCompletedSteps,
} from '../components/GettingStartedGuide';
import { PWAInstallModal } from '../components/PWAInstallModal';
import {
  isPWAPendingAfterOnboarding,
  markPWAPromptDoneForUser,
  usePWAInstall,
} from '../hooks/usePWAInstall';
import { SystemAnnouncement, fetchPublicAnnouncement } from '../services/tursoSyncClient';
import { cn } from '../components/ui/primitives';
import { mBtnPrimaryCls, mBtnSecondaryCls, mCardCls } from './ui';

interface MobileDashboardProps {
  db: AppDatabase;
  onNavigate: (route: NavRoute, options?: { tab?: string; classId?: string }) => void;
}

const DAY_SHORT: Record<DayName, string> = {
  Senin: 'Sen',
  Selasa: 'Sel',
  Rabu: 'Rab',
  Kamis: 'Kam',
  Jumat: 'Jum',
  Sabtu: 'Sab',
};

export const MobileDashboard: React.FC<MobileDashboardProps> = ({ db, onNavigate }) => {
  const todayIso = getTodayISO();
  const realTodayDay = getIndonesianDayName(todayIso);
  const [selectedDay, setSelectedDay] = useState<DayName>(realTodayDay);
  const [showGuideSheet, setShowGuideSheet] = useState(false);
  const [announcement, setAnnouncement] = useState<SystemAnnouncement | null>(null);
  const { isInstalled } = usePWAInstall();
  const [showPwaModal, setShowPwaModal] = useState(false);

  const userEmail = db.settings.profile.emailGuru;

  useEffect(() => {
    let active = true;
    void fetchPublicAnnouncement()
      .then((res) => {
        if (active && res?.enabled && res.message) setAnnouncement(res);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (isInstalled) return;
    if (isPWAPendingAfterOnboarding(userEmail)) {
      setShowPwaModal(true);
    }
  }, [isInstalled, userEmail]);

  const classMap = useMemo(() => new Map(db.classes.map((c) => [c.id, c])), [db.classes]);
  const studentCountByClass = useMemo(() => {
    const map = new Map<string, number>();
    db.students.forEach((s) => map.set(s.classId, (map.get(s.classId) || 0) + 1));
    return map;
  }, [db.students]);

  const todaySchedules = useMemo(
    () =>
      db.schedules
        .filter((s) => s.day === realTodayDay)
        .sort((a, b) => a.mulai.localeCompare(b.mulai)),
    [db.schedules, realTodayDay],
  );

  const selectedDaySchedules = useMemo(
    () =>
      db.schedules
        .filter((s) => s.day === selectedDay)
        .sort((a, b) => a.mulai.localeCompare(b.mulai)),
    [db.schedules, selectedDay],
  );

  const nowMinutes = useMemo(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  }, []);

  const nextSchedule = useMemo(() => {
    const parseMin = (hhmm: string) => {
      const [h, m] = (hhmm || '00:00').split(':').map(Number);
      return (h || 0) * 60 + (m || 0);
    };
    const upcoming = todaySchedules.find((s) => parseMin(s.selesai) >= nowMinutes);
    return upcoming || todaySchedules[0] || null;
  }, [todaySchedules, nowMinutes]);

  const activeClass = nextSchedule ? classMap.get(nextSchedule.classId) : db.classes[0];

  const todayEvent = useMemo(
    () =>
      db.calendar.find((ev) => {
        const end = ev.tanggalSelesai || ev.tanggalMulai;
        return todayIso >= ev.tanggalMulai && todayIso <= end;
      }) || null,
    [db.calendar, todayIso],
  );

  const avgAttendance = useMemo(
    () => computeAttendancePercentage(db.attendance),
    [db.attendance],
  );

  const weeklyReminders = useMemo(() => {
    const targetClasses = db.classes.slice(0, 6);
    return targetClasses.map((cls) => {
      const hasAtt = db.attendance.some(
        (a) => a.classId === cls.id && isDateInCurrentWeek(a.tanggal),
      );
      const hasJrn = db.journals.some(
        (j) => j.classId === cls.id && isDateInCurrentWeek(j.tanggal),
      );
      return { cls, hasAtt, hasJrn, done: hasAtt && hasJrn };
    });
  }, [db.classes, db.attendance, db.journals]);

  const pendingRemindersCount = weeklyReminders.filter((r) => !r.done).length;

  const readiness = useMemo(() => {
    const totalClasses = Math.max(1, db.classes.length);
    const tpClasses = new Set(db.objectives.map((o) => o.classId)).size;
    const modClasses = new Set(db.lessonPlans.map((p) => p.classId)).size;
    const gradeClasses = new Set(db.grades.map((g) => g.classId)).size;
    return [
      {
        label: `${db.settings.labels.capaian} & ${db.settings.labels.tujuan}`,
        count: db.objectives.length,
        pct: db.classes.length ? Math.min(100, Math.round((tpClasses / totalClasses) * 100)) : 0,
      },
      {
        label: db.settings.labels.modulAjar,
        count: db.lessonPlans.length,
        pct: db.classes.length ? Math.min(100, Math.round((modClasses / totalClasses) * 100)) : 0,
      },
      {
        label: 'Data Nilai Siswa',
        count: db.grades.length,
        pct: db.classes.length ? Math.min(100, Math.round((gradeClasses / totalClasses) * 100)) : 0,
      },
    ];
  }, [db.classes.length, db.objectives, db.lessonPlans, db.grades, db.settings.labels]);

  const guideProgress = countGuideCompletedSteps(db);
  const teacherShortName =
    (db.settings.profile.namaGuru || 'Bapak/Ibu Guru').split(',')[0].trim();

  return (
    <div className="space-y-2.5">
      {/* Compact Greeting Row */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="min-w-0">
          <p className="text-[10.5px] text-slate-500">
            {realTodayDay}, {formatTanggalID(todayIso)}
          </p>
          <p className="text-[14px] font-semibold tracking-tight text-slate-900 truncate">
            {teacherShortName}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowGuideSheet(true)}
          className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200/90 bg-white px-2 text-[10.5px] font-medium text-slate-600 whitespace-nowrap shrink-0 active:bg-slate-50"
        >
          <Compass className="h-3 w-3 text-slate-500" />
          <span className="tabular-nums">
            Panduan {guideProgress.completed}/{guideProgress.total}
          </span>
        </button>
      </div>

      {/* System Announcement (compact) */}
      {announcement?.enabled && announcement.message ? (
        <div
          className={cn(
            'rounded-xl border px-3 py-2 text-[11.5px] leading-snug',
            announcement.tone === 'danger'
              ? 'border-red-200 bg-red-50 text-red-800'
              : announcement.tone === 'warning'
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : announcement.tone === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-sky-200 bg-sky-50 text-sky-900',
          )}
        >
          {announcement.title ? (
            <p className="font-semibold">{announcement.title}</p>
          ) : null}
          <p className="mt-0.5">{announcement.message}</p>
        </div>
      ) : null}

      {/* Active / Next Class Action-First Card */}
      <section className={cn(mCardCls, 'p-3')}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10.5px] font-medium text-slate-500">
              {nextSchedule
                ? `Jadwal hari ini · ${nextSchedule.mulai}–${nextSchedule.selesai}`
                : activeClass
                  ? 'Kelas cepat'
                  : 'Mulai mengajar'}
            </p>
            <h2 className="mt-0.5 text-[14.5px] font-semibold tracking-tight text-slate-900 truncate">
              {activeClass ? `${activeClass.nama} · ${activeClass.mapel}` : 'Belum ada kelas'}
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500 truncate">
              {activeClass
                ? [
                    nextSchedule?.jamKe ? `Jam ke-${nextSchedule.jamKe}` : null,
                    nextSchedule?.ruang || activeClass.ruang || null,
                    `${studentCountByClass.get(activeClass.id) || 0} siswa`,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : 'Tambahkan rombel dan jadwal untuk memulai presensi cepat.'}
            </p>
          </div>
          {activeClass ? (
            <span className="text-[10.5px] font-medium text-slate-500 tabular-nums shrink-0">
              {db.settings.labels.ketuntasan} {activeClass.kktpOverride ?? db.settings.kktp}
            </span>
          ) : null}
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-2">
          {activeClass ? (
            <>
              <button
                type="button"
                onClick={() => onNavigate('kbm', { tab: 'presensi', classId: activeClass.id })}
                className={cn(mBtnPrimaryCls, 'h-9 w-full text-[12px]')}
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                <span>Isi Presensi</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('kbm', { tab: 'jurnal', classId: activeClass.id })}
                className={cn(mBtnSecondaryCls, 'h-9 w-full text-[12px]')}
              >
                <NotebookPen className="h-3.5 w-3.5" />
                <span>Jurnal</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('kelas', { tab: 'kelas' })}
              className={cn(mBtnPrimaryCls, 'col-span-2 h-9 w-full text-[12px]')}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Tambah Kelas Pertama</span>
            </button>
          )}
        </div>
      </section>

      {/* Today's Calendar Note */}
      {todayEvent ? (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900">
          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span className="truncate font-medium">
            {todayEvent.jenis}: {todayEvent.judul}
          </span>
        </div>
      ) : null}

      {/* Compact 2x2 Stat Strip */}
      <section className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onNavigate('kelas', { tab: 'kelas' })}
          className={cn(mCardCls, 'p-2.5 text-left active:bg-slate-50')}
        >
          <p className="text-[10.5px] font-medium text-slate-500">Total Kelas</p>
          <p className="mt-0.5 text-[18px] font-semibold tracking-tight text-slate-900 tabular-nums">
            {db.classes.length}
          </p>
          <p className="text-[10px] text-slate-400">
            {db.schedules.length} slot jadwal
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('kelas', { tab: 'siswa' })}
          className={cn(mCardCls, 'p-2.5 text-left active:bg-slate-50')}
        >
          <p className="text-[10.5px] font-medium text-slate-500">Total Siswa</p>
          <p className="mt-0.5 text-[18px] font-semibold tracking-tight text-slate-900 tabular-nums">
            {db.students.length}
          </p>
          <p className="text-[10px] text-slate-400">Aktif terdaftar</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('kbm', { tab: 'presensi' })}
          className={cn(mCardCls, 'p-2.5 text-left active:bg-slate-50')}
        >
          <p className="text-[10.5px] font-medium text-slate-500">Kehadiran</p>
          <p className="mt-0.5 text-[18px] font-semibold tracking-tight text-slate-900 tabular-nums">
            {avgAttendance !== null ? `${avgAttendance}%` : '—'}
          </p>
          <p className="text-[10px] text-slate-400">{db.attendance.length} pertemuan</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('perangkat')}
          className={cn(mCardCls, 'p-2.5 text-left active:bg-slate-50')}
        >
          <p className="text-[10.5px] font-medium text-slate-500">Perangkat Ajar</p>
          <p className="mt-0.5 text-[18px] font-semibold tracking-tight text-slate-900 tabular-nums">
            {db.lessonPlans.length}
          </p>
          <p className="text-[10px] text-slate-400">
            {db.objectives.length} {db.settings.labels.tujuan}
          </p>
        </button>
      </section>

      {/* Compact Schedule Card */}
      <section className={cn(mCardCls, 'overflow-hidden')}>
        <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
          <div className="flex items-center gap-1.5">
            <CalendarDays className="h-3.5 w-3.5 text-slate-500" />
            <h3 className="text-[12.5px] font-semibold text-slate-900">Jadwal Mengajar</h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('kelas', { tab: 'jadwal' })}
            className="inline-flex items-center gap-0.5 text-[11px] font-medium text-slate-500 active:text-slate-900"
          >
            <span>Semua</span>
            <ChevronRight className="h-3 w-3" />
          </button>
        </div>

        <div className="grid grid-cols-6 gap-1 border-b border-slate-100 bg-slate-50/70 p-1.5">
          {DAYS_ORDER.map((day) => {
            const active = day === selectedDay;
            return (
              <button
                key={day}
                type="button"
                onClick={() => setSelectedDay(day)}
                className={cn(
                  'h-7 rounded-md text-[10.5px] font-medium transition-colors',
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-white',
                )}
              >
                {DAY_SHORT[day]}
              </button>
            );
          })}
        </div>

        <div className="divide-y divide-slate-100">
          {selectedDaySchedules.length === 0 ? (
            <p className="px-3 py-4 text-center text-[11.5px] text-slate-400">
              Tidak ada jadwal pada hari {selectedDay}.
            </p>
          ) : (
            selectedDaySchedules.map((slot) => {
              const cls = classMap.get(slot.classId);
              return (
                <div
                  key={slot.id}
                  className="flex items-center justify-between gap-2 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-medium text-slate-900 truncate">
                      {cls?.nama || 'Kelas'} · {cls?.mapel || '-'}
                    </p>
                    <p className="text-[10.5px] text-slate-500 tabular-nums truncate">
                      {slot.mulai}–{slot.selesai} · Jam {slot.jamKe}
                      {slot.ruang ? ` · ${slot.ruang}` : ''}
                    </p>
                  </div>
                  {cls ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onNavigate('kbm', { tab: 'presensi', classId: cls.id })}
                        className="h-7 rounded-md border border-slate-200 bg-white px-2 text-[10.5px] font-medium text-slate-700 active:bg-slate-100"
                      >
                        Absen
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('kbm', { tab: 'jurnal', classId: cls.id })}
                        className="h-7 rounded-md border border-slate-200 bg-white px-2 text-[10.5px] font-medium text-slate-700 active:bg-slate-100"
                      >
                        Jurnal
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Weekly Reminders */}
      {weeklyReminders.length > 0 ? (
        <section className={cn(mCardCls, 'overflow-hidden')}>
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
            <h3 className="text-[12.5px] font-semibold text-slate-900">Pengingat Minggu Ini</h3>
            <span className="text-[10.5px] font-medium text-slate-500 tabular-nums">
              {pendingRemindersCount > 0 ? `${pendingRemindersCount} belum` : 'Lengkap'}
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {weeklyReminders.map(({ cls, hasAtt, hasJrn, done }) => (
              <div
                key={cls.id}
                className="flex items-center justify-between gap-2 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-[12px] font-medium text-slate-900 truncate">
                    {cls.nama} · {cls.mapel}
                  </p>
                  <p className="text-[10.5px] text-slate-500">
                    Presensi: {hasAtt ? 'Sudah' : 'Belum'} · Jurnal: {hasJrn ? 'Sudah' : 'Belum'}
                  </p>
                </div>
                {done ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate('kbm', { tab: hasAtt ? 'jurnal' : 'presensi', classId: cls.id })
                    }
                    className="h-7 rounded-md bg-slate-900 px-2.5 text-[10.5px] font-medium text-white shrink-0 active:scale-95"
                  >
                    Isi
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Compact Readiness Bars */}
      <section className={cn(mCardCls, 'p-3')}>
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5">
            <BookOpen className="h-3.5 w-3.5 text-slate-500" />
            <h3 className="text-[12.5px] font-semibold text-slate-900">Kelengkapan Perangkat</h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('laporan')}
            className="text-[11px] font-medium text-slate-500 active:text-slate-900"
          >
            Laporan
          </button>
        </div>
        <div className="space-y-2.5">
          {readiness.map((item) => (
            <div key={item.label}>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="text-slate-600">{item.label}</span>
                <span className="font-medium text-slate-800 tabular-nums">
                  {item.count} · {item.pct}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-slate-800 transition-all"
                  style={{ width: `${item.pct}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Guide Modal Drawer */}
      {showGuideSheet ? (
        <div className="fixed inset-0 z-[70] flex items-end justify-center" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-950/35"
            onClick={() => setShowGuideSheet(false)}
          />
          <div className="relative z-10 max-h-[86dvh] w-full overflow-y-auto rounded-t-2xl bg-[#F7F8FA] p-3 pb-safe">
            <GettingStartedGuide
              db={db}
              onNavigate={(r, opts) => {
                setShowGuideSheet(false);
                onNavigate(r, opts);
              }}
              forceShow
              hideCollapsedButton
              onCloseForceShow={() => setShowGuideSheet(false)}
            />
          </div>
        </div>
      ) : null}

      <PWAInstallModal
        open={showPwaModal}
        dismissible
        onContinue={() => {
          markPWAPromptDoneForUser(userEmail);
          setShowPwaModal(false);
        }}
      />
    </div>
  );
};
