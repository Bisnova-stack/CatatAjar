import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  Briefcase,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileText,
  GraduationCap,
  Info,
  Layers,
  MapPin,
  Megaphone,
  PenLine,
  Sparkles,
  Users,
} from 'lucide-react';
import dashboardHeroObjects from '../assets/images/dashboard_hero_desk_objects_1798760175987.jpg';
import { AppDatabase, DAYS_ORDER, DayName, NavRoute } from '../types/app';
import {
  computeAttendancePercentage,
  formatTanggalID,
  getIndonesianDayName,
  getTodayISO,
  isDateInCurrentWeek,
} from '../utils/grades';
import { EmptyState, StatusBadge, cn } from '../components/ui/primitives';
import {
  GettingStartedGuide,
  countGuideCompletedSteps,
} from '../components/GettingStartedGuide';
import { PWAInstallModal } from '../components/PWAInstallModal';
import {
  isPWAPendingAfterOnboarding,
  isPWAPromptDoneForUser,
  markPWAPromptDoneForUser,
  usePWAInstall,
} from '../hooks/usePWAInstall';
import { SystemAnnouncement, fetchPublicAnnouncement } from '../services/tursoSyncClient';

interface DashboardViewProps {
  db: AppDatabase;
  onNavigate: (route: NavRoute, options?: { tab?: string; classId?: string }) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ db, onNavigate }) => {
  const todayISO = getTodayISO();
  const todayName = getIndonesianDayName(todayISO);
  const [selectedDay, setSelectedDay] = useState<DayName>(todayName);
  const [guideForceShow, setGuideForceShow] = useState(false);

  const userEmail = db.settings.profile.emailGuru;
  const { isInstalled } = usePWAInstall();
  const [pwaModalOpen, setPwaModalOpen] = useState<boolean>(() => {
    const alreadyStandalone =
      typeof window !== 'undefined' &&
      (window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true);
    if (alreadyStandalone) return false;
    if (isPWAPendingAfterOnboarding(userEmail)) return true;
    return db.classes.length === 0 && !isPWAPromptDoneForUser(userEmail);
  });

  useEffect(() => {
    if (isInstalled) {
      if (isPWAPendingAfterOnboarding(userEmail)) {
        markPWAPromptDoneForUser(userEmail);
      }
      return;
    }
    if (isPWAPendingAfterOnboarding(userEmail)) {
      setPwaModalOpen(true);
    }
  }, [userEmail, isInstalled]);

  const handleContinueFromPWA = () => {
    markPWAPromptDoneForUser(userEmail);
    setPwaModalOpen(false);
  };

  const [announcement, setAnnouncement] = useState<SystemAnnouncement | null>(null);
  useEffect(() => {
    let active = true;
    void fetchPublicAnnouncement().then((res) => {
      if (active && res.enabled && res.message) setAnnouncement(res);
    });
    return () => {
      active = false;
    };
  }, []);

  const classMap = useMemo(() => new Map(db.classes.map((c) => [c.id, c])), [db.classes]);

  const guideStats = useMemo(() => countGuideCompletedSteps(db), [db]);

  const todayCalendarEvents = useMemo(
    () =>
      db.calendar.filter(
        (ev) =>
          (ev.jenis === 'Libur' || ev.jenis === 'Ujian') &&
          ev.tanggalMulai <= todayISO &&
          todayISO <= (ev.tanggalSelesai || ev.tanggalMulai),
      ),
    [db.calendar, todayISO],
  );

  const daySchedules = useMemo(
    () =>
      db.schedules
        .filter((s) => s.day === selectedDay)
        .sort((a, b) => a.mulai.localeCompare(b.mulai)),
    [db.schedules, selectedDay],
  );

  // Determine active / next slot for today
  const nextSlotId = useMemo(() => {
    if (daySchedules.length === 0) return null;
    if (selectedDay !== todayName) return daySchedules[0].id;
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const upcoming = daySchedules.find((s) => s.selesai >= hhmm);
    return upcoming ? upcoming.id : daySchedules[0].id;
  }, [daySchedules, selectedDay, todayName]);

  const avgAttendance = useMemo(() => computeAttendancePercentage(db.attendance), [db.attendance]);

  const weeklyStatus = useMemo(() => {
    return db.classes.map((cls) => {
      const hasAttendance = db.attendance.some(
        (a) => a.classId === cls.id && isDateInCurrentWeek(a.tanggal),
      );
      const hasJournal = db.journals.some(
        (j) => j.classId === cls.id && isDateInCurrentWeek(j.tanggal),
      );
      return { cls, hasAttendance, hasJournal };
    });
  }, [db.classes, db.attendance, db.journals]);

  const pendingCount = weeklyStatus.filter((w) => !w.hasAttendance || !w.hasJournal).length;

  const progressItems = useMemo(() => {
    const totalClasses = Math.max(db.classes.length, 1);
    const tpKeySet = new Set<string>();
    const promesTpIds = new Set(db.promesMappings.map((m) => m.tpId));
    const promesKeySet = new Set<string>();
    const modulClassIds = new Set<string>();

    db.objectives.forEach((o) => {
      const cls = classMap.get(o.classId);
      const key = cls ? `${cls.mapel.toLowerCase()}::${cls.tingkat.toLowerCase()}` : o.classId;
      tpKeySet.add(key);
      if (o.mingguEfektif.length > 0 || promesTpIds.has(o.id)) {
        promesKeySet.add(key);
      }
    });

    db.lessonPlans.forEach((l) => {
      if (l.classId) modulClassIds.add(l.classId);
      (l.classIds || []).forEach((cid) => modulClassIds.add(cid));
    });

    const classesWithTP = db.classes.filter((c) =>
      tpKeySet.has(`${c.mapel.toLowerCase()}::${c.tingkat.toLowerCase()}`),
    ).length;
    const classesWithPromes = db.classes.filter((c) =>
      promesKeySet.has(`${c.mapel.toLowerCase()}::${c.tingkat.toLowerCase()}`),
    ).length;
    const classesWithModul = db.classes.filter((c) => modulClassIds.has(c.id)).length;

    return [
      {
        id: 'tp',
        label: `Pemetaan ${db.settings.labels.tujuan} & ${db.settings.labels.prota}`,
        done: classesWithTP,
        total: db.classes.length,
        pct: Math.round((classesWithTP / totalClasses) * 100),
        iconBg: 'bg-[#E6F0FF] text-[#2563EB]',
        barColor: 'bg-[#2563EB]',
        icon: FileText,
      },
      {
        id: 'promes',
        label: `Distribusi ${db.settings.labels.promes}`,
        done: classesWithPromes,
        total: db.classes.length,
        pct: Math.round((classesWithPromes / totalClasses) * 100),
        iconBg: 'bg-[#DCFCE7] text-[#16A34A]',
        barColor: 'bg-[#16A34A]',
        icon: CalendarDays,
      },
      {
        id: 'modul',
        label: `${db.settings.labels.modulAjar} tersusun`,
        done: classesWithModul,
        total: db.classes.length,
        pct: Math.round((classesWithModul / totalClasses) * 100),
        iconBg: 'bg-[#FFF3DA] text-[#D97706]',
        barColor: 'bg-[#F59E0B]',
        icon: BookOpen,
      },
    ];
  }, [db.classes, db.objectives, db.promesMappings, db.lessonPlans, db.settings.labels, classMap]);

  const hasApiKey = Boolean(db.settings.ai.apiKey.trim());
  const aiVerified = hasApiKey && db.settings.ai.lastTestStatus === 'ok';
  const nextSlot = daySchedules.find((s) => s.id === nextSlotId);
  const teacherFirstName = (db.settings.profile.namaGuru || 'Bapak/Ibu Guru').split(',')[0];

  const nextSlotClass = nextSlot ? classMap.get(nextSlot.classId) : undefined;
  const fallbackClass = db.classes[0];
  const heroMobileClass = nextSlotClass || fallbackClass;
  const heroMobileStudents = heroMobileClass
    ? db.students.filter((s) => s.classId === heroMobileClass.id).length
    : 0;

  return (
    <div className="space-y-4 md:space-y-5">
      {/* Mobile Action-First Hero Card (< 768px) — calm Notion-inspired palette */}
      <section className="md:hidden space-y-3" aria-label="Kelas aktif dan aksi cepat">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">
              {todayName}, {formatTanggalID(todayISO)}
            </p>
            <h1 className="text-lg font-bold tracking-tight text-slate-900 truncate">
              Halo, {teacherFirstName}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setGuideForceShow((prev) => !prev)}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-3 text-xs font-semibold text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.04)] active:scale-[0.98] whitespace-nowrap shrink-0"
          >
            <Info className="h-3.5 w-3.5 text-slate-500" />
            <span>
              Panduan ({guideStats.completed}/{guideStats.total})
            </span>
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.05)] space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                  {nextSlot ? 'Kelas Aktif / Berikutnya' : heroMobileClass ? 'Aksi Cepat Kelas' : 'Belum Ada Jadwal'}
                </span>
                {nextSlot ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 tabular-nums">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    {nextSlot.mulai}–{nextSlot.selesai}
                  </span>
                ) : null}
              </div>
              {heroMobileClass ? (
                <>
                  <h2 className="text-base font-bold text-slate-900 leading-snug">
                    Kelas {heroMobileClass.nama} — {heroMobileClass.mapel}
                  </h2>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {nextSlot ? `Jam ke-${nextSlot.jamKe} · ` : ''}
                    {nextSlot?.ruang || heroMobileClass.ruang || 'Ruang belum diisi'} · {heroMobileStudents} siswa
                  </p>
                </>
              ) : (
                <p className="text-sm text-slate-500 leading-relaxed">
                  Tambahkan kelas atau jadwal mengajar untuk langsung mengisi presensi dan jurnal dari HP.
                </p>
              )}
            </div>
          </div>

          {heroMobileClass ? (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('kbm', { tab: 'presensi', classId: heroMobileClass.id })}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 text-sm font-semibold text-white active:scale-[0.98] whitespace-nowrap"
              >
                <ClipboardCheck className="h-4 w-4" />
                <span>Isi Presensi</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('kbm', { tab: 'jurnal', classId: heroMobileClass.id })}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 active:scale-[0.98] whitespace-nowrap"
              >
                <PenLine className="h-4 w-4 text-slate-600" />
                <span>Jurnal</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('kelas', { tab: 'jadwal' })}
              className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white active:scale-[0.98]"
            >
              <CalendarDays className="h-4 w-4" />
              <span>Atur Kelas &amp; Jadwal</span>
            </button>
          )}
        </div>
      </section>

      {/* Desktop Blue Hero Welcome Banner (md: and up, untouched) */}
      <div className="hidden md:block relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0B5AD9] via-[#1366F2] to-[#0E5CE8] px-6 py-5 text-white shadow-[0_10px_28px_rgba(19,102,242,0.22)]">
        {/* Subtle decorative wave highlights */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-20 -bottom-24 h-64 w-64 rounded-full bg-white/8"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-24 -top-20 h-56 w-56 rounded-full bg-[#38BDF8]/18"
        />

        <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between lg:gap-5">
          <div className="min-w-0 flex-1 space-y-2">
            <h1 className="text-[26px] font-extrabold tracking-tight text-white leading-tight">
              Selamat Mengajar, {teacherFirstName}!
            </h1>
            <p className="text-sm text-white/90 max-w-xl leading-relaxed">
              Kelola administrasi pembelajaran dengan lebih mudah, cepat, dan rapi.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/15 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-xs whitespace-nowrap shrink-0">
                <CalendarDays className="h-3.5 w-3.5 text-white/90" />
                {todayName}, {formatTanggalID(todayISO)}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/15 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-xs whitespace-nowrap shrink-0">
                <Briefcase className="h-3.5 w-3.5 text-white/90" />
                TA {db.settings.profile.tahunAjaran}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/15 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-xs whitespace-nowrap shrink-0">
                <GraduationCap className="h-3.5 w-3.5 text-white/90" />
                Sem. {db.settings.profile.semester}
              </span>
            </div>
          </div>

          {/* Center-right educational objects illustration */}
          <div
            aria-hidden="true"
            className="pointer-events-none relative hidden h-[156px] w-[280px] shrink-0 -my-5 overflow-hidden xl:block"
          >
            <img
              src={dashboardHeroObjects}
              alt=""
              className="h-full w-full object-cover object-center"
            />
            <div className="absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-[#1366F2] to-transparent" />
            <div className="absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[#105FEA] to-transparent" />
          </div>

          {/* Right stacked CTAs */}
          <div className="relative z-10 flex flex-wrap items-center gap-2.5 lg:flex-col lg:items-stretch lg:w-[218px] shrink-0">
            <button
              type="button"
              onClick={() =>
                onNavigate('kbm', { tab: 'jurnal', classId: nextSlot?.classId || db.classes[0]?.id })
              }
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#F59E0B] to-[#F9A825] px-4 py-2.5 min-h-[42px] text-sm font-bold text-white shadow-[0_6px_16px_rgba(245,158,11,0.36)] transition-colors hover:from-[#D97706] hover:to-[#F59E0B] active:scale-[0.98] whitespace-nowrap"
            >
              <PenLine className="h-4 w-4" />
              <span>Isi Jurnal Mengajar</span>
              <ChevronRight className="h-4 w-4 -ml-0.5" />
            </button>
            <button
              type="button"
              onClick={() => setGuideForceShow((prev) => !prev)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/95 px-4 py-2 min-h-[38px] text-xs font-semibold text-[#1E3A5F] shadow-xs transition-colors hover:bg-white active:scale-[0.98] whitespace-nowrap"
            >
              <Info className="h-3.5 w-3.5 text-[#2563EB]" />
              <span>
                Panduan Awal ({guideStats.completed}/{guideStats.total})
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Pengumuman Global dari Administrator */}
      {announcement?.enabled && announcement.message ? (
        <div
          className={cn(
            'flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm',
            announcement.tone === 'danger' && 'border-[#EEA4A0] bg-[#FADAD8] text-[#8B1E1E]',
            announcement.tone === 'warning' && 'border-[#F2CA7E] bg-[#FDECC8] text-[#8A4B08]',
            announcement.tone === 'success' && 'border-[#86D9B1] bg-[#D1F2E1] text-[#0E5A36]',
            (!announcement.tone || announcement.tone === 'info') &&
              'border-slate-200/80 bg-white text-slate-800 md:border-[#93B8EA] md:bg-[#D5E5FA] md:text-[#133C8A]',
          )}
        >
          <Megaphone className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="min-w-0">
            {announcement.title ? <p className="font-semibold">{announcement.title}</p> : null}
            <p className="text-xs leading-relaxed mt-0.5">{announcement.message}</p>
          </div>
        </div>
      ) : null}

      {/* Urutan wajib: Modal Instal PWA (Add to Home Screen) tampil terlebih dahulu,
          baru setelah ditutup/diinstal Panduan Langkah Awal muncul di Dashboard */}
      {pwaModalOpen ? (
        <PWAInstallModal open={pwaModalOpen} onContinue={handleContinueFromPWA} />
      ) : (
        <GettingStartedGuide
          db={db}
          onNavigate={onNavigate}
          forceShow={guideForceShow}
          onCloseForceShow={() => setGuideForceShow(false)}
          hideCollapsedButton
        />
      )}

      {todayCalendarEvents.length > 0 ? (
        <div
          className={cn(
            'flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm',
            todayCalendarEvents.some((e) => e.jenis === 'Libur')
              ? 'border-[#EEA4A0] bg-[#FADAD8] text-[#8B1E1E]'
              : 'border-[#F2CA7E] bg-[#FDECC8] text-[#8A4B08]',
          )}
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="font-semibold">
              Kalender Akademik Hari Ini:{' '}
              {todayCalendarEvents.map((e) => `${e.judul} (${e.jenis})`).join(' · ')}
            </p>
            <p className="text-xs opacity-90 mt-0.5">
              Hari ini tercatat sebagai hari non-efektif KBM di Kalender Akademik. Sesuaikan presensi atau jurnal bila diperlukan.
            </p>
          </div>
        </div>
      ) : null}

      {/* 4 KPI Cards — calm neutral 2-col on mobile (< md), pastel gradients on desktop (md:) */}
      <section aria-label="Ringkasan statistik" className="grid grid-cols-2 gap-3 md:gap-3.5 lg:grid-cols-4">
        <div className="flex items-center justify-between gap-2 md:gap-3 rounded-2xl border border-slate-200/80 bg-white md:border-[#D4E3FA] md:bg-gradient-to-br md:from-[#F0F6FF] md:to-[#E2EEFF] p-3.5 md:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-[0_2px_8px_rgba(37,99,235,0.06)]">
          <div className="flex items-start gap-2.5 md:gap-3 min-w-0">
            <div className="mt-0.5 flex h-9 w-9 md:h-11 md:w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 md:bg-[#D6E7FF] md:text-[#2563EB]">
              <GraduationCap className="h-4 w-4 md:h-5 md:w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] md:text-xs font-medium md:font-semibold text-slate-500 md:text-[#1E3A5F] leading-tight">Kelas Diampu</p>
              <p className="mt-0.5 text-2xl font-bold md:font-extrabold tracking-tight text-slate-900 md:text-[#0F2440] tabular-nums leading-tight">
                {db.classes.length}
              </p>
              <p className="mt-0.5 hidden md:block text-[11px] font-medium text-[#4F6A8C]">Rombel aktif semester ini</p>
            </div>
          </div>
          <div className="hidden md:flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#C7DFFF]/70 text-[#60A5FA]">
            <Users className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 md:gap-3 rounded-2xl border border-slate-200/80 bg-white md:border-[#BFEBD2] md:bg-gradient-to-br md:from-[#F0FDF4] md:to-[#DCFCE7] p-3.5 md:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-[0_2px_8px_rgba(22,163,74,0.06)]">
          <div className="flex items-start gap-2.5 md:gap-3 min-w-0">
            <div className="mt-0.5 flex h-9 w-9 md:h-11 md:w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 md:bg-[#C9F5DB] md:text-[#16A34A]">
              <Users className="h-4 w-4 md:h-5 md:w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] md:text-xs font-medium md:font-semibold text-slate-500 md:text-[#14532D] leading-tight">Total Siswa</p>
              <p className="mt-0.5 text-2xl font-bold md:font-extrabold tracking-tight text-slate-900 md:text-[#0F2440] tabular-nums leading-tight">
                {db.students.length}
              </p>
              <p className="mt-0.5 hidden md:block text-[11px] font-medium text-[#15803D]/80">Tercatat di seluruh kelas</p>
            </div>
          </div>
          <div className="hidden md:flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#B9F0CF]/70 text-[#4ADE80]">
            <Users className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 md:gap-3 rounded-2xl border border-slate-200/80 bg-white md:border-[#F6D7A8] md:bg-gradient-to-br md:from-[#FFF9EE] md:to-[#FFEFD5] p-3.5 md:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-[0_2px_8px_rgba(217,119,6,0.06)]">
          <div className="flex items-start gap-2.5 md:gap-3 min-w-0">
            <div className="mt-0.5 flex h-9 w-9 md:h-11 md:w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 md:bg-[#FDE4B8] md:text-[#D97706]">
              <CheckCircle2 className="h-4 w-4 md:h-5 md:w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] md:text-xs font-medium md:font-semibold text-slate-500 md:text-[#78350F] leading-tight">Kehadiran</p>
              <p className="mt-0.5 text-2xl font-bold md:font-extrabold tracking-tight text-slate-900 md:text-[#0F2440] tabular-nums leading-tight">
                {avgAttendance !== null ? `${avgAttendance}%` : '—'}
              </p>
              <p className="mt-0.5 hidden md:block text-[11px] font-medium text-[#9A5B0B]/85 tabular-nums">
                {db.attendance.length} pertemuan direkap
              </p>
            </div>
          </div>
          <div className="hidden md:flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FBD89D]/70 text-[#F59E0B]">
            <Check className="h-5 w-5 stroke-[2.5]" />
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('pengaturan', { tab: 'ai' })}
          className="flex items-center justify-between gap-2 md:gap-3 rounded-2xl border border-slate-200/80 bg-white md:border-[#DDD0FA] md:bg-gradient-to-br md:from-[#F7F3FF] md:to-[#EDE5FF] p-3.5 md:p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-[0_2px_8px_rgba(124,58,237,0.06)] active:scale-[0.98] transition-transform"
        >
          <div className="flex items-start gap-2.5 md:gap-3 min-w-0">
            <div className="mt-0.5 flex h-9 w-9 md:h-11 md:w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 md:bg-[#E2D6FC] md:text-[#7C3AED]">
              <Sparkles className="h-4 w-4 md:h-5 md:w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] md:text-xs font-medium md:font-semibold text-slate-500 md:text-[#4C1D95] leading-tight">AI (BYOK)</p>
              <div className="mt-1">
                <StatusBadge tone={aiVerified ? 'emerald' : hasApiKey ? 'amber' : 'slate'}>
                  {aiVerified ? 'Aktif' : hasApiKey ? 'Belum Diuji' : 'Belum Diatur'}
                </StatusBadge>
              </div>
              <p className="mt-1 hidden md:block text-[11px] font-medium text-[#5B4B8A] truncate">
                {hasApiKey ? db.settings.ai.model : 'Klik untuk konfigurasi'}
              </p>
            </div>
          </div>
        </button>
      </section>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 gap-4 md:gap-5 lg:grid-cols-12 items-start">
        {/* Left: Jadwal Mengajar Hari Ini */}
        <section className="lg:col-span-7 overflow-hidden rounded-2xl border border-slate-200/80 md:border-[#DCE6F3] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
          <div className="flex flex-col gap-3 border-b border-slate-100 md:border-[#EDF2F8] px-4 py-3.5 md:px-5 md:py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <CalendarDays className="h-5 w-5 text-slate-700 md:text-[#2563EB]" />
              <h2 className="text-base font-bold text-slate-900 md:text-[#0F2440]">
                Jadwal Mengajar {selectedDay === todayName ? 'Hari Ini' : selectedDay}
              </h2>
            </div>
            <div className="grid grid-cols-6 sm:inline-flex items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-50 md:border-[#DCE6F3] md:bg-[#F8FBFF] p-1 w-full sm:w-auto">
              {DAYS_ORDER.map((day) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={cn(
                    'rounded-lg px-1.5 sm:px-2.5 py-1.5 sm:py-1 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-[30px] transition-colors active:scale-[0.96]',
                    selectedDay === day
                      ? 'bg-slate-900 md:bg-[#2563EB] text-white shadow-xs'
                      : 'text-slate-600 md:text-[#334E6F] hover:bg-slate-200/70 md:hover:bg-[#E8F1FD] hover:text-slate-900 md:hover:text-[#0F2440]',
                  )}
                >
                  {day.slice(0, 3)}
                </button>
              ))}
            </div>
          </div>

          <div className="p-4 md:p-5">
            {daySchedules.length === 0 ? (
              <EmptyState
                icon={<CalendarDays className="h-5 w-5" />}
                title={`Tidak ada jadwal pada hari ${selectedDay}`}
                description="Tambahkan jadwal mengajar mingguan untuk menampilkan pintasan presensi dan jurnal."
                actionLabel="Atur Jadwal"
                onAction={() => onNavigate('kelas', { tab: 'jadwal' })}
              />
            ) : (
              <div className="space-y-3">
                {daySchedules.map((slot) => {
                  const cls = classMap.get(slot.classId);
                  if (!cls) return null;
                  const studentCount = db.students.filter((s) => s.classId === cls.id).length;
                  const isNext = slot.id === nextSlotId;
                  return (
                    <div
                      key={slot.id}
                      className={cn(
                        'flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between transition-colors',
                        isNext
                          ? 'border-slate-300 bg-slate-50 md:border-[#BDD8FB] md:bg-[#F0F6FF]'
                          : 'border-slate-200/80 md:border-[#E2EBF6] bg-white hover:border-slate-300 md:hover:border-[#BFD4F2] md:hover:bg-[#F8FBFF]',
                      )}
                    >
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 md:text-[#1D4ED8] tabular-nums">
                            <Clock className="h-3.5 w-3.5 text-slate-500 md:text-[#1D4ED8]" />
                            {slot.mulai} – {slot.selesai}
                          </span>
                          {isNext ? (
                            <span className="inline-flex items-center rounded-full border border-slate-200 bg-white md:border-[#F2C97D] md:bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-bold text-slate-700 md:text-[#9A5B0B]">
                              Jadwal Berikutnya
                            </span>
                          ) : null}
                        </div>
                        <h3 className="text-[15px] font-bold text-slate-900 md:text-[#0F2440] truncate">
                          Kelas {cls.nama} — {cls.mapel}
                        </h3>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 md:text-[#4F6A8C] tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <BookOpen className="h-3.5 w-3.5 text-slate-400 md:text-[#647E9E]" />
                            Jam ke-{slot.jamKe}
                          </span>
                          <span className="text-slate-300 md:text-[#CBD8EA]" aria-hidden="true">|</span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-slate-400 md:text-[#647E9E]" />
                            {slot.ruang || cls.ruang || 'Ruang belum diisi'}
                          </span>
                          <span className="text-slate-300 md:text-[#CBD8EA]" aria-hidden="true">|</span>
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3.5 w-3.5 text-slate-400 md:text-[#647E9E]" />
                            {studentCount} siswa
                          </span>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center shrink-0">
                        <button
                          type="button"
                          onClick={() => onNavigate('kbm', { tab: 'presensi', classId: cls.id })}
                          className={cn(
                            'inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-[36px] text-xs font-semibold transition-colors active:scale-[0.98] whitespace-nowrap',
                            isNext
                              ? 'bg-slate-900 md:bg-[#2563EB] text-white md:shadow-[0_4px_12px_rgba(37,99,235,0.22)] md:hover:bg-[#1D4ED8]'
                              : 'border border-slate-200 md:border-[#BFD4F2] bg-white text-slate-800 md:text-[#1E3A5F] hover:bg-slate-50 md:hover:bg-[#EFF6FF]',
                          )}
                        >
                          <ClipboardCheck className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                          Presensi
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigate('kbm', { tab: 'jurnal', classId: cls.id })}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 md:border-[#8CB9F5] bg-white px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-[36px] text-xs font-semibold text-slate-800 md:text-[#1D4ED8] transition-colors hover:bg-slate-50 md:hover:bg-[#EFF6FF] active:scale-[0.98] whitespace-nowrap"
                        >
                          <BookOpen className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                          Jurnal
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Right: Pengingat Minggu Ini + Kelengkapan Perangkat Ajar */}
        <section className="lg:col-span-5 space-y-4 md:space-y-5">
          {/* Weekly status reminders */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 md:border-[#DCE6F3] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 md:border-[#E1E5FA] bg-slate-50/70 md:bg-[#F4F5FF] px-4 md:px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Bell className="h-4.5 w-4.5 text-slate-700 md:text-[#7C3AED]" />
                <h2 className="text-sm font-bold text-slate-900 md:text-[#0F2440]">Pengingat Minggu Ini</h2>
              </div>
              <span
                className={cn(
                  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap tabular-nums',
                  pendingCount === 0
                    ? 'border-[#86D9B1] bg-[#DCFCE7] text-[#166534]'
                    : 'border-[#FECACA] bg-[#FEE2E2] text-[#B91C1C]',
                )}
              >
                {pendingCount === 0 ? 'Lengkap' : `${pendingCount} Belum`}
              </span>
            </div>

            {db.classes.length === 0 ? (
              <p className="px-4 md:px-5 py-6 text-sm text-slate-500 md:text-[#5B7290]">
                Belum ada kelas terdaftar. Tambahkan rombel pertama di menu Kelas &amp; Jadwal.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 md:divide-[#EDF2F8]">
                {weeklyStatus.map(({ cls, hasAttendance, hasJournal }) => (
                  <div
                    key={cls.id}
                    className="flex items-center justify-between gap-3 px-4 md:px-5 py-3.5 transition-colors hover:bg-slate-50/60 md:hover:bg-[#F8FBFF]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 md:bg-[#EDF4FF] md:text-[#2563EB]">
                        <BookOpen className="h-4.5 w-4.5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 md:text-[#0F2440] truncate">
                          {cls.nama} — {cls.mapel}
                        </p>
                        <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap',
                              hasAttendance
                                ? 'border-[#BBF7D0] bg-[#DCFCE7] text-[#166534]'
                                : 'border-[#F4DFB8] bg-[#FEF3C7] text-[#9A5B0B]',
                            )}
                          >
                            {hasAttendance ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : (
                              <Clock className="h-3 w-3" />
                            )}
                            Presensi: {hasAttendance ? 'Sudah' : 'Belum'}
                          </span>
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap',
                              hasJournal
                                ? 'border-[#BBF7D0] bg-[#DCFCE7] text-[#166534]'
                                : 'border-[#F4DFB8] bg-[#FEF3C7] text-[#9A5B0B]',
                            )}
                          >
                            {hasJournal ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : (
                              <Clock className="h-3 w-3" />
                            )}
                            Jurnal: {hasJournal ? 'Sudah' : 'Belum'}
                          </span>
                        </div>
                      </div>
                    </div>
                    {!(hasAttendance && hasJournal) ? (
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate('kbm', {
                            tab: hasAttendance ? 'jurnal' : 'presensi',
                            classId: cls.id,
                          })
                        }
                        className="inline-flex min-h-[40px] md:min-h-0 items-center gap-0.5 rounded-xl border border-slate-200 md:border-[#BFD4F2] bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 md:text-[#1D4ED8] transition-colors hover:bg-slate-50 md:hover:bg-[#EFF6FF] whitespace-nowrap shrink-0"
                      >
                        Lengkapi
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Curriculum progress card */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 md:border-[#DCE6F3] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 md:border-[#C6F0DA] bg-slate-50/70 md:bg-[#ECFDF5] px-4 md:px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Layers className="h-4.5 w-4.5 text-slate-700 md:text-[#16A34A]" />
                <h2 className="text-sm font-bold text-slate-900 md:text-[#0F2440]">Kelengkapan Perangkat Ajar</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('perangkat')}
                className="inline-flex min-h-[40px] md:min-h-0 items-center gap-0.5 rounded-xl border border-slate-200 md:border-[#BFD4F2] bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 md:text-[#1D4ED8] transition-colors hover:bg-slate-50 md:hover:bg-[#EFF6FF] whitespace-nowrap shrink-0"
              >
                Kelola
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="p-4 md:p-5 space-y-4">
              {progressItems.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.id} className="flex items-center gap-3.5">
                    <div
                      className={cn(
                        'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                        item.iconBg,
                      )}
                    >
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-900 md:text-[#0F2440] truncate">{item.label}</span>
                        <span className="font-semibold tabular-nums text-slate-600 md:text-[#334E6F] whitespace-nowrap">
                          {item.done}/{item.total} ({item.pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-slate-100 md:bg-[#E6EEF8] overflow-hidden">
                        <div
                          className={cn('h-full rounded-full transition-all', item.barColor)}
                          style={{ width: `${item.total === 0 ? 0 : Math.min(100, item.pct)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
              {db.classes.length === 0 ? (
                <p className="text-xs text-slate-500 md:text-[#5B7290] flex items-center gap-1.5 pt-1">
                  <ClipboardList className="h-3.5 w-3.5" />
                  Tambahkan kelas terlebih dahulu untuk melacak progres.
                </p>
              ) : null}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
