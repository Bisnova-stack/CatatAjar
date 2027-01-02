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
import { MobileSheet, mCardCls } from './ui';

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
          <p className="text-[11px] font-medium text-[#4F6A8C]">
            {realTodayDay}, {formatTanggalID(todayIso)}
          </p>
          <p className="text-[15px] font-bold tracking-tight text-[#0F2440] truncate">
            {teacherShortName}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowGuideSheet(true)}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#B2C8E4] bg-[#F2F6FC] px-2.5 text-[11px] font-semibold text-[#1E3A5F] whitespace-nowrap shrink-0 active:bg-[#DCE7F5]"
        >
          <Compass className="h-3.5 w-3.5 text-[#1D4ED8]" />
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
              ? 'border-[#EEA4A0] bg-[#FADAD8] text-[#8B1E1E]'
              : announcement.tone === 'warning'
                ? 'border-[#F2CA7E] bg-[#FDECC8] text-[#8A4B08]'
                : announcement.tone === 'success'
                  ? 'border-[#86D9B1] bg-[#D1F2E1] text-[#0E5A36]'
                  : 'border-[#93B8EA] bg-[#D5E5FA] text-[#0F2440]',
          )}
        >
          {announcement.title ? (
            <p className="font-semibold">{announcement.title}</p>
          ) : null}
          <p className="mt-0.5">{announcement.message}</p>
        </div>
      ) : null}

      {/* Active / Next Class Action-First Hero Card */}
      <section className="rounded-xl bg-gradient-to-br from-[#0F294A] via-[#153B6E] to-[#1D4ED8] p-3.5 text-[#F0F6FF] shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[#BFDBFE]">
              {nextSchedule
                ? `Jadwal hari ini · ${nextSchedule.mulai}–${nextSchedule.selesai}`
                : activeClass
                  ? 'Kelas aktif'
                  : 'Mulai mengajar'}
            </p>
            <h2 className="mt-0.5 text-[15.5px] font-bold tracking-tight text-white truncate">
              {activeClass ? `${activeClass.nama} · ${activeClass.mapel}` : 'Belum ada kelas'}
            </h2>
            <p className="mt-0.5 text-[11.5px] text-[#DCEBFE] truncate">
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
            <span className="rounded-md bg-white/15 px-2 py-0.5 text-[10.5px] font-semibold text-[#FDE68A] tabular-nums shrink-0">
              Tuntas ≥ {activeClass.kktpOverride ?? db.settings.kktp}
            </span>
          ) : null}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          {activeClass ? (
            <>
              <button
                type="button"
                onClick={() => onNavigate('kbm', { tab: 'presensi', classId: activeClass.id })}
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#F2F6FC] px-3 text-[12.5px] font-bold text-[#0F294A] shadow-xs active:bg-[#E4EDF9] active:scale-[0.98] transition-all"
              >
                <ClipboardCheck className="h-4 w-4 text-[#1D4ED8]" />
                <span>Isi Presensi</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('kbm', { tab: 'jurnal', classId: activeClass.id })}
                className="inline-flex h-9.5 w-full items-center justify-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 text-[12.5px] font-semibold text-white active:bg-white/20 transition-all"
              >
                <NotebookPen className="h-4 w-4 text-[#FDE68A]" />
                <span>Jurnal</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('kelas', { tab: 'kelas' })}
              className="col-span-2 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#F2F6FC] px-3 text-[12.5px] font-bold text-[#0F294A] shadow-xs active:bg-[#E4EDF9] active:scale-[0.98] transition-all"
            >
              <Users className="h-4 w-4 text-[#1D4ED8]" />
              <span>Tambah Kelas Pertama</span>
            </button>
          )}
        </div>
      </section>

      {/* Today's Calendar Note */}
      {todayEvent ? (
        <div className="flex items-center gap-2 rounded-xl border border-[#F2CA7E] bg-[#FDECC8] px-3 py-2 text-[11.5px] text-[#8A4B08]">
          <AlertCircle className="h-4 w-4 shrink-0 text-[#D97706]" />
          <span className="truncate font-semibold">
            {todayEvent.jenis}: {todayEvent.judul}
          </span>
        </div>
      ) : null}

      {/* Compact 2x2 Stat Strip */}
      <section className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onNavigate('kelas', { tab: 'kelas' })}
          className={cn(mCardCls, 'p-3 text-left active:bg-[#DCE7F5]')}
        >
          <p className="text-[11px] font-semibold text-[#4F6A8C]">Total Kelas</p>
          <p className="mt-0.5 text-[20px] font-bold tracking-tight text-[#0F2440] tabular-nums">
            {db.classes.length}
          </p>
          <p className="text-[10.5px] text-[#5A7496]">
            {db.schedules.length} slot jadwal
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('kelas', { tab: 'siswa' })}
          className={cn(mCardCls, 'p-3 text-left active:bg-[#DCE7F5]')}
        >
          <p className="text-[11px] font-semibold text-[#4F6A8C]">Total Siswa</p>
          <p className="mt-0.5 text-[20px] font-bold tracking-tight text-[#0F2440] tabular-nums">
            {db.students.length}
          </p>
          <p className="text-[10.5px] text-[#5A7496]">Aktif terdaftar</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('kbm', { tab: 'presensi' })}
          className={cn(mCardCls, 'p-3 text-left active:bg-[#DCE7F5]')}
        >
          <p className="text-[11px] font-semibold text-[#4F6A8C]">Kehadiran</p>
          <p className="mt-0.5 text-[20px] font-bold tracking-tight text-[#0F2440] tabular-nums">
            {avgAttendance !== null ? `${avgAttendance}%` : '—'}
          </p>
          <p className="text-[10.5px] text-[#5A7496]">{db.attendance.length} pertemuan</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('perangkat')}
          className={cn(mCardCls, 'p-3 text-left active:bg-[#DCE7F5]')}
        >
          <p className="text-[11px] font-semibold text-[#4F6A8C]">Perangkat Ajar</p>
          <p className="mt-0.5 text-[20px] font-bold tracking-tight text-[#0F2440] tabular-nums">
            {db.lessonPlans.length}
          </p>
          <p className="text-[10.5px] text-[#5A7496]">
            {db.objectives.length} {db.settings.labels.tujuan}
          </p>
        </button>
      </section>

      {/* Compact Schedule Card */}
      <section className={cn(mCardCls, 'overflow-hidden')}>
        <div className="flex items-center justify-between border-b border-[#DCE7F5] px-3 py-2.5">
          <div className="flex items-center gap-1.5">
            <CalendarDays className="h-4 w-4 text-[#1D4ED8]" />
            <h3 className="text-[13px] font-bold text-[#0F2440]">Jadwal Mengajar</h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('kelas', { tab: 'jadwal' })}
            className="inline-flex min-h-[36px] items-center gap-0.5 px-1.5 -my-1 rounded-md text-[11.5px] font-semibold text-[#1D4ED8] active:bg-[#EBF2FB] active:text-[#0F294A]"
          >
            <span>Semua</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-6 gap-1 border-b border-[#DCE7F5] bg-[#E4EDF9] p-1.5">
          {DAYS_ORDER.map((day) => {
            const active = day === selectedDay;
            return (
              <button
                key={day}
                type="button"
                onClick={() => setSelectedDay(day)}
                className={cn(
                  'h-9 rounded-md text-[11px] font-semibold transition-colors',
                  active
                    ? 'bg-[#1D4ED8] text-white shadow-xs'
                    : 'text-[#334E6F] active:bg-[#F2F6FC]',
                )}
              >
                {DAY_SHORT[day]}
              </button>
            );
          })}
        </div>

        <div className="divide-y divide-[#DCE7F5]">
          {selectedDaySchedules.length === 0 ? (
            <p className="px-3 py-5 text-center text-[12px] text-[#5A7496]">
              Tidak ada jadwal pada hari {selectedDay}.
            </p>
          ) : (
            selectedDaySchedules.map((slot) => {
              const cls = classMap.get(slot.classId);
              return (
                <div
                  key={slot.id}
                  className="flex items-center justify-between gap-2 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[#0F2440] truncate">
                      {cls?.nama || 'Kelas'} · {cls?.mapel || '-'}
                    </p>
                    <p className="text-[11px] text-[#4F6A8C] tabular-nums truncate">
                      {slot.mulai}–{slot.selesai} · Jam {slot.jamKe}
                      {slot.ruang ? ` · ${slot.ruang}` : ''}
                    </p>
                  </div>
                  {cls ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onNavigate('kbm', { tab: 'presensi', classId: cls.id })}
                        className="h-9 rounded-md border border-[#B2C8E4] bg-[#EBF2FB] px-3 text-[11.5px] font-semibold text-[#0F294A] active:bg-[#D5E5FA]"
                      >
                        Absen
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('kbm', { tab: 'jurnal', classId: cls.id })}
                        className="h-9 rounded-md border border-[#B2C8E4] bg-[#EBF2FB] px-3 text-[11.5px] font-semibold text-[#0F294A] active:bg-[#D5E5FA]"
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
          <div className="flex items-center justify-between border-b border-[#DCE7F5] px-3 py-2.5">
            <h3 className="text-[13px] font-bold text-[#0F2440]">Pengingat Minggu Ini</h3>
            <span className="text-[11px] font-semibold text-[#4F6A8C] tabular-nums">
              {pendingRemindersCount > 0 ? `${pendingRemindersCount} belum` : 'Lengkap'}
            </span>
          </div>
          <div className="divide-y divide-[#DCE7F5]">
            {weeklyReminders.map(({ cls, hasAtt, hasJrn, done }) => (
              <div
                key={cls.id}
                className="flex items-center justify-between gap-2 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-[12.5px] font-semibold text-[#0F2440] truncate">
                    {cls.nama} · {cls.mapel}
                  </p>
                  <p className="text-[11px] text-[#4F6A8C]">
                    Presensi: {hasAtt ? 'Sudah' : 'Belum'} · Jurnal: {hasJrn ? 'Sudah' : 'Belum'}
                  </p>
                </div>
                {done ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#0E8A55]" />
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate('kbm', { tab: hasAtt ? 'jurnal' : 'presensi', classId: cls.id })
                    }
                    className="h-9 rounded-md bg-[#0F294A] px-3.5 text-[11.5px] font-semibold text-white shrink-0 active:scale-95"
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
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-1.5">
            <BookOpen className="h-4 w-4 text-[#1D4ED8]" />
            <h3 className="text-[13px] font-bold text-[#0F2440]">Kelengkapan Perangkat</h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('laporan')}
            className="inline-flex min-h-[36px] items-center rounded-md px-1.5 -my-1 text-[11.5px] font-semibold text-[#1D4ED8] active:bg-[#EBF2FB] active:text-[#0F294A]"
          >
            Laporan
          </button>
        </div>
        <div className="space-y-2.5">
          {readiness.map((item) => (
            <div key={item.label}>
              <div className="flex items-center justify-between text-[11.5px] mb-1">
                <span className="font-medium text-[#334E6F]">{item.label}</span>
                <span className="font-semibold text-[#0F2440] tabular-nums">
                  {item.count} · {item.pct}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#DCE7F5]">
                <div
                  className="h-full rounded-full bg-[#1D4ED8] transition-all"
                  style={{ width: `${item.pct}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Guide Modal Drawer using shared MobileSheet */}
      <MobileSheet
        open={showGuideSheet}
        onClose={() => setShowGuideSheet(false)}
        title="Panduan Memulai"
        subtitle={`${guideProgress.completed} dari ${guideProgress.total} langkah selesai`}
      >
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
      </MobileSheet>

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
