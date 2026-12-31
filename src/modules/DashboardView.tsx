import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  GraduationCap,
  Megaphone,
  PenLine,
  Sparkles,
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
import { Button, Card, EmptyState, StatusBadge, cn } from '../components/ui/primitives';
import { GettingStartedGuide } from '../components/GettingStartedGuide';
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
      const hasAttendance = db.attendance.some((a) => a.classId === cls.id && isDateInCurrentWeek(a.tanggal));
      const hasJournal = db.journals.some((j) => j.classId === cls.id && isDateInCurrentWeek(j.tanggal));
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
        label: `Pemetaan ${db.settings.labels.tujuan} & ${db.settings.labels.prota}`,
        done: classesWithTP,
        total: db.classes.length,
        pct: Math.round((classesWithTP / totalClasses) * 100),
      },
      {
        label: `Distribusi ${db.settings.labels.promes}`,
        done: classesWithPromes,
        total: db.classes.length,
        pct: Math.round((classesWithPromes / totalClasses) * 100),
      },
      {
        label: `${db.settings.labels.modulAjar} tersusun`,
        done: classesWithModul,
        total: db.classes.length,
        pct: Math.round((classesWithModul / totalClasses) * 100),
      },
    ];
  }, [db.classes, db.objectives, db.promesMappings, db.lessonPlans, db.settings.labels, classMap]);

  const hasApiKey = Boolean(db.settings.ai.apiKey.trim());
  const aiVerified = hasApiKey && db.settings.ai.lastTestStatus === 'ok';
  const nextSlot = daySchedules.find((s) => s.id === nextSlotId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between rounded-2xl bg-[#14355E] border border-[#1E467A] px-6 py-5 text-[#F0F6FF] shadow-sm">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F0F6FF]">
            Selamat mengajar, {(db.settings.profile.namaGuru || 'Bapak/Ibu Guru').split(',')[0]}
          </h1>
          <p className="mt-1 text-sm text-[#C3D5EC]">
            {todayName}, {formatTanggalID(todayISO)} · Tahun Ajaran {db.settings.profile.tahunAjaran} · Semester {db.settings.profile.semester}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('kbm', { tab: 'jurnal', classId: nextSlot?.classId || db.classes[0]?.id })}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#D97706] px-4 py-2.5 min-h-[42px] text-sm font-semibold text-[#FFFBEB] hover:bg-[#B45309] shadow-xs whitespace-nowrap shrink-0"
        >
          <PenLine className="h-4 w-4" />
          Isi Jurnal Mengajar
        </button>
      </div>

      {/* Pengumuman Global dari Administrator */}
      {announcement?.enabled && announcement.message ? (
        <div
          className={cn(
            'flex items-start gap-3 rounded-xl border px-4 py-3 text-sm',
            announcement.tone === 'danger' && 'border-[#EEA4A0] bg-[#FADAD8] text-[#8B1E1E]',
            announcement.tone === 'warning' && 'border-[#F2CA7E] bg-[#FDECC8] text-[#8A4B08]',
            announcement.tone === 'success' && 'border-[#86D9B1] bg-[#D1F2E1] text-[#0E5A36]',
            (!announcement.tone || announcement.tone === 'info') &&
              'border-[#93B8EA] bg-[#D5E5FA] text-[#133C8A]',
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
        <GettingStartedGuide db={db} onNavigate={onNavigate} />
      )}

      {todayCalendarEvents.length > 0 ? (
        <div
          className={cn(
            'flex items-start gap-3 rounded-lg border px-4 py-3 text-sm',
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

      {/* 4 Harmonious KPI Cards (Blue, Amber, Emerald, Indigo) */}
      <section aria-label="Ringkasan statistik" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#4F6A8C]">Kelas Diampu</p>
            <p className="mt-2 text-2xl font-semibold text-[#0F2440] font-mono tabular-nums">{db.classes.length}</p>
            <p className="mt-1 text-xs text-[#4F6A8C]">Rombel aktif semester ini</p>
          </div>
          <div className="bg-[#D5E5FA] text-[#1D4ED8] border border-[#93B8EA] p-2.5 rounded-lg shrink-0">
            <GraduationCap className="h-[18px] w-[18px]" />
          </div>
        </Card>

        <Card className="p-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#4F6A8C]">Total Siswa</p>
            <p className="mt-2 text-2xl font-semibold text-[#0F2440] font-mono tabular-nums">{db.students.length}</p>
            <p className="mt-1 text-xs text-[#4F6A8C]">Tercatat di seluruh kelas</p>
          </div>
          <div className="bg-[#FDECC8] text-[#B45309] border border-[#F2CA7E] p-2.5 rounded-lg shrink-0">
            <Users className="h-[18px] w-[18px]" />
          </div>
        </Card>

        <Card className="p-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#4F6A8C]">Rata-rata Kehadiran</p>
            <p className="mt-2 text-2xl font-semibold text-[#0F2440] font-mono tabular-nums">
              {avgAttendance !== null ? `${avgAttendance}%` : '—'}
            </p>
            <p className="mt-1 text-xs text-[#4F6A8C]">{db.attendance.length} pertemuan direkap</p>
          </div>
          <div className="bg-[#D1F2E1] text-[#0E5A36] border border-[#86D9B1] p-2.5 rounded-lg shrink-0">
            <CheckCircle2 className="h-[18px] w-[18px]" />
          </div>
        </Card>

        <Card className="p-5 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#4F6A8C]">Integrasi AI (BYOK)</p>
            <button
              type="button"
              onClick={() => onNavigate('pengaturan', { tab: 'ai' })}
              className="mt-2 text-left"
            >
              <StatusBadge tone={aiVerified ? 'emerald' : hasApiKey ? 'amber' : 'blue'}>
                {aiVerified
                  ? `Terhubung · ${db.settings.ai.provider.toUpperCase()}`
                  : hasApiKey
                    ? `Belum Diuji · ${db.settings.ai.provider.toUpperCase()}`
                    : 'Belum Diatur'}
              </StatusBadge>
            </button>
            <p className="mt-1.5 text-xs text-[#4F6A8C]">
              {hasApiKey ? db.settings.ai.model : 'Klik untuk konfigurasi'}
            </p>
          </div>
          <div className="bg-[#FDECC8] text-[#B45309] border border-[#F2CA7E] p-2.5 rounded-lg shrink-0">
            <Sparkles className="h-[18px] w-[18px]" />
          </div>
        </Card>
      </section>

      {/* Main split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <section className="lg:col-span-7 space-y-3.5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-base font-semibold text-[#0F2440]">
              Jadwal Mengajar {selectedDay === todayName ? 'Hari Ini' : selectedDay}
            </h2>
            <div className="inline-flex items-center gap-0.5 rounded-lg border border-[#B2C8E4] bg-[#D3E1F4] p-1 overflow-x-auto max-w-full">
              {DAYS_ORDER.map((day) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 min-h-[30px]',
                    selectedDay === day
                      ? 'bg-[#1D4ED8] text-[#F0F6FF] shadow-xs font-semibold'
                      : 'text-[#2C4768] hover:bg-[#E4EDF9] hover:text-[#0F2440]',
                  )}
                >
                  {day.slice(0, 3)}
                </button>
              ))}
            </div>
          </div>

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
                  <Card
                    key={slot.id}
                    className={cn(
                      'flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between overflow-hidden',
                      isNext
                        ? 'border-[#60A5FA] bg-[#D5E5FA]'
                        : 'hover:bg-[#E8F0FA]',
                    )}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono tabular-nums text-xs font-semibold text-[#1E3A5F]">
                          {slot.mulai}–{slot.selesai}
                        </span>
                        {isNext ? (
                          <StatusBadge tone="amber">Jadwal Berikutnya</StatusBadge>
                        ) : null}
                      </div>
                      <h3 className="text-sm font-semibold text-[#0F2440] truncate">
                        Kelas {cls.nama} — {cls.mapel}
                      </h3>
                      <p className="text-xs text-[#4F6A8C] tabular-nums">
                        Jam ke-{slot.jamKe} · {slot.ruang || cls.ruang || 'Ruang belum diisi'} · {studentCount} siswa
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        variant={isNext ? 'primary' : 'secondary'}
                        onClick={() => onNavigate('kbm', { tab: 'presensi', classId: cls.id })}
                      >
                        Presensi
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => onNavigate('kbm', { tab: 'jurnal', classId: cls.id })}
                      >
                        Jurnal
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 space-y-5">
          {/* Weekly status reminders */}
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#BFD2EA] bg-[#DCE7F5] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-[#0F2440]">Pengingat Minggu Ini</h2>
              <StatusBadge tone={pendingCount === 0 ? 'emerald' : 'amber'}>
                {pendingCount === 0 ? 'Lengkap' : `${pendingCount} Belum`}
              </StatusBadge>
            </div>

            {db.classes.length === 0 ? (
              <p className="px-5 py-6 text-sm text-[#4F6A8C]">
                Belum ada kelas terdaftar. Tambahkan rombel pertama di menu Kelas &amp; Jadwal.
              </p>
            ) : (
              <div className="divide-y divide-[#BFD2EA]">
                {weeklyStatus.map(({ cls, hasAttendance, hasJournal }) => (
                  <div key={cls.id} className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-[#E8F0FA]">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#0F2440] truncate">
                        {cls.nama} · {cls.mapel}
                      </p>
                      <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                        <StatusBadge tone={hasAttendance ? 'emerald' : 'amber'}>
                          Presensi: {hasAttendance ? 'Sudah' : 'Belum'}
                        </StatusBadge>
                        <StatusBadge tone={hasJournal ? 'emerald' : 'amber'}>
                          Jurnal: {hasJournal ? 'Sudah' : 'Belum'}
                        </StatusBadge>
                      </div>
                    </div>
                    {!(hasAttendance && hasJournal) ? (
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate('kbm', { tab: hasAttendance ? 'jurnal' : 'presensi', classId: cls.id })
                        }
                        className="text-xs font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0"
                      >
                        Lengkapi
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Curriculum progress card */}
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#BFD2EA] bg-[#DCE7F5] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-[#0F2440]">Kelengkapan Perangkat Ajar</h2>
              <button
                type="button"
                onClick={() => onNavigate('perangkat')}
                className="text-xs font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0"
              >
                Kelola
              </button>
            </div>
            <div className="p-5 space-y-4">
              {progressItems.map((item) => (
                <div key={item.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#243D5C] font-medium">{item.label}</span>
                    <span className="font-mono tabular-nums text-[#4F6A8C]">
                      {item.done}/{item.total} ({item.pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#D3E1F4] overflow-hidden border border-[#B2C8E4]/70">
                    <div
                      className={cn(
                        'h-full rounded-full',
                        item.pct >= 100 ? 'bg-[#0E8A55]' : item.pct >= 50 ? 'bg-[#1D4ED8]' : 'bg-[#D97706]',
                      )}
                      style={{ width: `${item.total === 0 ? 0 : Math.min(100, item.pct)}%` }}
                    />
                  </div>
                </div>
              ))}
              {db.classes.length === 0 ? (
                <p className="text-xs text-[#4F6A8C] flex items-center gap-1.5 pt-1">
                  <ClipboardList className="h-3.5 w-3.5" />
                  Tambahkan kelas terlebih dahulu untuk melacak progres.
                </p>
              ) : null}
            </div>
          </Card>
        </section>
      </div>
    </div>
  );
};
