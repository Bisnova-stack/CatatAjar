import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  GraduationCap,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import { AppDatabase, NavRoute } from '../types/app';
import { Button, Card, StatusBadge, cn } from './ui/primitives';

const GUIDE_DISMISSED_KEY = 'catatajar_dashboard_guide_dismissed_v1';
const GUIDE_VISITED_KEY = 'catatajar_dashboard_guide_visited_v1';

interface GuideStorageMap {
  [email: string]: boolean;
}

function readJsonMap<T>(storageKey: string): Record<string, T> {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, T>) : {};
  } catch {
    return {};
  }
}

function writeJsonMap<T>(storageKey: string, value: Record<string, T>): void {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(value));
  } catch {
    // Abaikan error quota / mode privat
  }
}

function normalizeEmailKey(email?: string): string {
  return (email || 'local').trim().toLowerCase() || 'local';
}

export function resetDashboardGuideForUser(email?: string): void {
  const key = normalizeEmailKey(email);
  const dismissed = readJsonMap<boolean>(GUIDE_DISMISSED_KEY);
  delete dismissed[key];
  writeJsonMap(GUIDE_DISMISSED_KEY, dismissed);

  const visited = readJsonMap<string[]>(GUIDE_VISITED_KEY);
  delete visited[key];
  writeJsonMap(GUIDE_VISITED_KEY, visited);
}

export function countGuideCompletedSteps(db: AppDatabase): { completed: number; total: number } {
  const userKey = normalizeEmailKey(db.settings.profile.emailGuru);
  const visitedMap = readJsonMap<string[]>(GUIDE_VISITED_KEY);
  const visitedIds = Array.isArray(visitedMap[userKey]) ? visitedMap[userKey] : [];
  const checks = [
    visitedIds.includes('kurikulum') || db.settings.curriculumPreset !== 'merdeka' || db.objectives.length > 0,
    db.classes.length > 0,
    db.students.length > 0,
    db.schedules.length > 0,
    db.objectives.length > 0 || db.lessonPlans.length > 0,
    db.attendance.length > 0 || db.journals.length > 0 || db.grades.length > 0,
  ];
  return {
    completed: checks.filter(Boolean).length,
    total: checks.length,
  };
}

interface GettingStartedGuideProps {
  db: AppDatabase;
  onNavigate: (route: NavRoute, options?: { tab?: string; classId?: string }) => void;
  forceShow?: boolean;
  onCloseForceShow?: () => void;
  hideCollapsedButton?: boolean;
}

interface GuideStep {
  id: string;
  title: string;
  desc: string;
  menuLabel: string;
  actionLabel: string;
  done: boolean;
  icon: React.FC<{ className?: string }>;
  onAction: () => void;
}

export const GettingStartedGuide: React.FC<GettingStartedGuideProps> = ({
  db,
  onNavigate,
  forceShow = false,
  onCloseForceShow,
  hideCollapsedButton = false,
}) => {
  const userKey = normalizeEmailKey(db.settings.profile.emailGuru);

  const [dismissed, setDismissed] = useState<boolean>(() => {
    const map: GuideStorageMap = readJsonMap<boolean>(GUIDE_DISMISSED_KEY);
    return Boolean(map[userKey]);
  });

  const [visitedIds, setVisitedIds] = useState<string[]>(() => {
    const map = readJsonMap<string[]>(GUIDE_VISITED_KEY);
    return Array.isArray(map[userKey]) ? map[userKey] : [];
  });

  const markVisited = (stepId: string) => {
    setVisitedIds((prev) => {
      if (prev.includes(stepId)) return prev;
      const next = [...prev, stepId];
      const map = readJsonMap<string[]>(GUIDE_VISITED_KEY);
      map[userKey] = next;
      writeJsonMap(GUIDE_VISITED_KEY, map);
      return next;
    });
  };

  const handleDismiss = () => {
    const map = readJsonMap<boolean>(GUIDE_DISMISSED_KEY);
    map[userKey] = true;
    writeJsonMap(GUIDE_DISMISSED_KEY, map);
    setDismissed(true);
    onCloseForceShow?.();
  };

  const handleReopen = () => {
    const map = readJsonMap<boolean>(GUIDE_DISMISSED_KEY);
    delete map[userKey];
    writeJsonMap(GUIDE_DISMISSED_KEY, map);
    setDismissed(false);
  };

  const { labels } = db.settings;

  const steps: GuideStep[] = useMemo(
    () => [
      {
        id: 'kurikulum',
        title: 'Cek Kurikulum & Bobot Nilai',
        desc: `Pilih preset Kurikulum Merdeka, K-13, atau Kemenag, lalu sesuaikan nilai ${labels.ketuntasan} dan bobot nilai rapor.`,
        menuLabel: 'Pengaturan → Kurikulum',
        actionLabel: 'Atur Kurikulum',
        done: visitedIds.includes('kurikulum') || db.settings.curriculumPreset !== 'merdeka' || db.objectives.length > 0,
        icon: SlidersHorizontal,
        onAction: () => {
          markVisited('kurikulum');
          onNavigate('pengaturan', { tab: 'kurikulum' });
        },
      },
      {
        id: 'kelas',
        title: 'Buat Kelas / Rombel Pertama',
        desc: 'Tambahkan kelas yang Anda ampu beserta tingkat, mata pelajaran, dan jumlah JP per minggu.',
        menuLabel: 'Kelas & Jadwal → Kelas',
        actionLabel: 'Tambah Kelas',
        done: db.classes.length > 0,
        icon: GraduationCap,
        onAction: () => {
          markVisited('kelas');
          onNavigate('kelas', { tab: 'kelas' });
        },
      },
      {
        id: 'siswa',
        title: 'Masukkan Daftar Siswa',
        desc: 'Tambahkan siswa secara manual atau impor cepat dari file Excel (.xlsx) ke kelas yang sudah dibuat.',
        menuLabel: 'Kelas & Jadwal → Siswa',
        actionLabel: 'Input Siswa',
        done: db.students.length > 0,
        icon: Users,
        onAction: () => {
          markVisited('siswa');
          onNavigate('kelas', { tab: 'siswa' });
        },
      },
      {
        id: 'jadwal',
        title: 'Atur Jadwal Mengajar',
        desc: 'Isi jadwal mingguan agar pintasan Presensi & Jurnal otomatis tampil di Beranda setiap hari.',
        menuLabel: 'Kelas & Jadwal → Jadwal',
        actionLabel: 'Atur Jadwal',
        done: db.schedules.length > 0,
        icon: CalendarClock,
        onAction: () => {
          markVisited('jadwal');
          onNavigate('kelas', { tab: 'jadwal' });
        },
      },
      {
        id: 'perangkat',
        title: `Susun Perangkat Ajar (${labels.capaian}/${labels.tujuan})`,
        desc: `Gunakan asisten AI Gemini yang sudah terhubung untuk membantu draf ${labels.tujuan}, ${labels.promes}, dan ${labels.modulAjar}.`,
        menuLabel: 'Perangkat Ajar',
        actionLabel: 'Buka Perangkat',
        done: db.objectives.length > 0 || db.lessonPlans.length > 0,
        icon: BookOpen,
        onAction: () => {
          markVisited('perangkat');
          onNavigate('perangkat');
        },
      },
      {
        id: 'kbm',
        title: 'Catat Presensi, Jurnal & Nilai',
        desc: 'Mulai absensi harian, tulis jurnal mengajar berfoto, lalu kelola nilai & cetak laporan supervisi.',
        menuLabel: 'KBM & Presensi',
        actionLabel: 'Mulai Presensi',
        done: db.attendance.length > 0 || db.journals.length > 0 || db.grades.length > 0,
        icon: ClipboardCheck,
        onAction: () => {
          markVisited('kbm');
          onNavigate('kbm', { tab: 'presensi', classId: db.classes[0]?.id });
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, labels.capaian, labels.ketuntasan, labels.modulAjar, labels.promes, labels.tujuan, onNavigate, visitedIds],
  );

  const completedCount = steps.filter((st) => st.done).length;
  const totalCount = steps.length;
  const allDone = completedCount === totalCount;
  const pct = Math.round((completedCount / totalCount) * 100);
  const nextStepId = steps.find((st) => !st.done)?.id || null;

  // Sembunyikan otomatis jika sudah pernah ditutup ATAU sudah semua selesai (kecuali dibuka ulang manual)
  if ((dismissed || allDone) && !forceShow) {
    if (hideCollapsedButton) return null;
    return (
      <div className="flex justify-end -mt-2">
        <button
          type="button"
          onClick={handleReopen}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#B2C8E4] bg-[#E4EDF9] px-3 py-1.5 text-xs font-medium text-[#243D5C] hover:bg-[#D5E5FA] hover:text-[#1D4ED8] transition-colors"
        >
          <Compass className="h-3.5 w-3.5" />
          Tampilkan Panduan Awal ({completedCount}/{totalCount})
        </button>
      </div>
    );
  }

  return (
    <Card className="overflow-hidden border-[#93B8EA] bg-[#F2F6FC]">
      {/* Header Banner */}
      <div className="flex flex-col gap-3 border-b border-[#BFD2EA] bg-[#DCE7F5] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1D4ED8] text-[#F0F6FF] shadow-xs">
            <Compass className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-[#0F2440]">
                Panduan Langkah Awal di CatatAjar
              </h2>
              <StatusBadge tone={allDone ? 'emerald' : 'amber'}>
                {allDone ? 'Semua Selesai' : `${completedCount} dari ${totalCount} selesai`}
              </StatusBadge>
            </div>
            <p className="text-xs text-[#334E6F] mt-0.5">
              {allDone
                ? 'Ruang kerja Anda sudah siap digunakan penuh. Panduan ini dapat ditutup kapan saja.'
                : 'Ikuti urutan singkat di bawah ini agar administrasi mengajar Anda langsung tertata rapi.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Sembunyikan panduan awal"
          className="inline-flex items-center justify-center gap-1 self-end sm:self-center rounded-lg border border-[#94B2D8] bg-[#EBF2FB] px-3 py-1.5 text-xs font-medium text-[#243D5C] hover:bg-[#D5E5FA] shrink-0"
        >
          <X className="h-3.5 w-3.5" />
          <span>{allDone ? 'Tutup Panduan' : 'Sembunyikan'}</span>
        </button>
      </div>

      {/* Progress Bar + Quick Flow Hint */}
      <div className="px-5 pt-4 pb-3 space-y-2.5 border-b border-[#DCE7F5]">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-[#243D5C]">Progres Persiapan Awal</span>
          <span className="font-mono tabular-nums font-semibold text-[#1D4ED8]">{pct}%</span>
        </div>
        <div className="h-2 w-full rounded-full bg-[#D3E1F4] overflow-hidden border border-[#B2C8E4]/70">
          <div
            className={cn(
              'h-full rounded-full transition-all duration-300',
              allDone ? 'bg-[#0E8A55]' : 'bg-[#1D4ED8]',
            )}
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="text-[11px] text-[#4F6A8C]">
          Alur utama aplikasi:{' '}
          <strong className="text-[#243D5C]">Pengaturan</strong> ➜{' '}
          <strong className="text-[#243D5C]">Kelas &amp; Jadwal</strong> ➜{' '}
          <strong className="text-[#243D5C]">Perangkat Ajar</strong> ➜{' '}
          <strong className="text-[#243D5C]">KBM &amp; Presensi</strong> ➜{' '}
          <strong className="text-[#243D5C]">Asesmen &amp; Nilai</strong> ➜{' '}
          <strong className="text-[#243D5C]">Laporan &amp; Cetak</strong>
        </p>
      </div>

      {/* 6 Guided Action Steps */}
      <div className="grid grid-cols-1 gap-3 p-5 md:grid-cols-2 xl:grid-cols-3">
        {steps.map((step, index) => {
          const Icon = step.icon;
          const isNext = step.id === nextStepId;
          return (
            <div
              key={step.id}
              className={cn(
                'flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors',
                step.done
                  ? 'border-[#86D9B1] bg-[#E8F8EF]'
                  : isNext
                    ? 'border-[#60A5FA] bg-[#E1EDFC] shadow-xs'
                    : 'border-[#BFD2EA] bg-[#EBF2FB]',
              )}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={cn(
                        'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums',
                        step.done
                          ? 'bg-[#0E8A55] text-[#F0FDF4]'
                          : isNext
                            ? 'bg-[#1D4ED8] text-[#F0F6FF]'
                            : 'bg-[#CBDDF3] text-[#243D5C]',
                      )}
                    >
                      {step.done ? <CheckCircle2 className="h-3.5 w-3.5" /> : index + 1}
                    </span>
                    <span className="text-[11px] font-semibold text-[#4F6A8C] truncate">
                      {step.menuLabel}
                    </span>
                  </div>
                  {isNext ? (
                    <StatusBadge tone="amber" className="text-[10px] px-1.5 py-0">
                      Berikutnya
                    </StatusBadge>
                  ) : step.done ? (
                    <StatusBadge tone="emerald" className="text-[10px] px-1.5 py-0">
                      Selesai
                    </StatusBadge>
                  ) : null}
                </div>

                <div className="flex items-start gap-2">
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0 mt-0.5',
                      step.done ? 'text-[#0E5A36]' : isNext ? 'text-[#1D4ED8]' : 'text-[#4F6A8C]',
                    )}
                  />
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[#0F2440] leading-snug">{step.title}</h3>
                    <p className="mt-1 text-xs text-[#334E6F] leading-relaxed">{step.desc}</p>
                  </div>
                </div>
              </div>

              <Button
                size="sm"
                variant={isNext ? 'primary' : 'secondary'}
                onClick={step.onAction}
                className="w-full justify-between"
              >
                <span>{step.done ? `Buka ${step.actionLabel.split(' ').slice(-1)[0]}` : step.actionLabel}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          );
        })}
      </div>
    </Card>
  );
};
