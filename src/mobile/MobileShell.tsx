import React, { useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  Cloud,
  CloudOff,
  FileSpreadsheet,
  Home,
  LayoutGrid,
  LogOut,
  NotebookPen,
  Printer,
  RefreshCw,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { AppSettings, NavRoute } from '../types/app';
import { SyncState } from '../services/storageService';
import { cn } from '../components/ui/primitives';
import { OfflineIndicator } from '../components/PWAInstallModal';
import { MobileSheet } from './ui';

interface MobileShellProps {
  activeRoute: NavRoute;
  activeTab?: string;
  onNavigate: (route: NavRoute, options?: { tab?: string; classId?: string }) => void;
  settings: AppSettings;
  syncState: SyncState;
  isCloudSession?: boolean;
  isAdmin?: boolean;
  onReturnHome?: () => void;
  children: React.ReactNode;
}

const ROUTE_TITLES: Record<NavRoute, string> = {
  dashboard: 'Beranda',
  kelas: 'Kelas & Jadwal',
  perangkat: 'Perangkat Ajar',
  kbm: 'KBM & Presensi',
  asesmen: 'Asesmen & Nilai',
  laporan: 'Laporan & Cetak',
  pengaturan: 'Pengaturan',
  admin: 'Panel Admin',
};

const BOTTOM_TABS: Array<{
  id: 'beranda' | 'jadwal' | 'presensi' | 'nilai';
  route: NavRoute;
  tab?: string;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'beranda', route: 'dashboard', label: 'Beranda', icon: Home },
  { id: 'jadwal', route: 'kelas', tab: 'jadwal', label: 'Jadwal', icon: CalendarDays },
  { id: 'presensi', route: 'kbm', tab: 'presensi', label: 'Presensi', icon: ClipboardCheck },
  { id: 'nilai', route: 'asesmen', tab: 'nilai', label: 'Nilai', icon: FileSpreadsheet },
];

export const MobileShell: React.FC<MobileShellProps> = ({
  activeRoute,
  onNavigate,
  settings,
  syncState,
  isCloudSession,
  isAdmin,
  onReturnHome,
  children,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);

  const isMoreRoute =
    activeRoute === 'perangkat' ||
    activeRoute === 'laporan' ||
    activeRoute === 'pengaturan' ||
    activeRoute === 'admin';

  const handleGo = (route: NavRoute, options?: { tab?: string; classId?: string }) => {
    setMoreOpen(false);
    onNavigate(route, options);
  };

  const syncTitle =
    syncState === 'syncing'
      ? 'Menyinkronkan...'
      : syncState === 'saved_cloud'
        ? 'Tersinkron ke Cloud'
        : syncState === 'error'
          ? 'Gagal sinkronisasi'
          : 'Tersimpan lokal';

  const shortYear = settings.profile.tahunAjaran.replace(/^20(\d{2})\/20(\d{2})$/, '$1/$2');

  const menuGroups: Array<{
    title: string;
    items: Array<{
      label: string;
      desc: string;
      icon: React.FC<{ className?: string }>;
      onClick: () => void;
      active?: boolean;
    }>;
  }> = [
    {
      title: 'Mengajar di Kelas',
      items: [
        {
          label: 'Kelas & Daftar Siswa',
          desc: 'Rombel, impor siswa, kalender',
          icon: Users,
          active: activeRoute === 'kelas',
          onClick: () => handleGo('kelas', { tab: 'kelas' }),
        },
        {
          label: 'Jurnal Mengajar',
          desc: 'Catatan pertemuan & foto bukti',
          icon: NotebookPen,
          active: activeRoute === 'kbm',
          onClick: () => handleGo('kbm', { tab: 'jurnal' }),
        },
      ],
    },
    {
      title: 'Perangkat & Laporan',
      items: [
        {
          label: 'Perangkat Ajar',
          desc: `${settings.labels.capaian}, ${settings.labels.tujuan}, ${settings.labels.prota}/${settings.labels.promes}, ${settings.labels.modulAjar}`,
          icon: BookOpen,
          active: activeRoute === 'perangkat',
          onClick: () => handleGo('perangkat'),
        },
        {
          label: 'Bank Soal & Rapor',
          desc: 'Kisi-kisi soal dan deskripsi capaian',
          icon: FileSpreadsheet,
          active: activeRoute === 'asesmen',
          onClick: () => handleGo('asesmen', { tab: 'soal' }),
        },
        {
          label: 'Laporan & Cetak',
          desc: 'Bundel supervisi, PDF & Excel',
          icon: Printer,
          active: activeRoute === 'laporan',
          onClick: () => handleGo('laporan'),
        },
      ],
    },
    {
      title: 'Akun & Aplikasi',
      items: [
        {
          label: 'Pengaturan',
          desc: 'Profil sekolah, kurikulum, cadangan',
          icon: Settings,
          active: activeRoute === 'pengaturan',
          onClick: () => handleGo('pengaturan'),
        },
        ...(isAdmin
          ? [
              {
                label: 'Panel Admin',
                desc: 'Kelola pengguna & pengumuman',
                icon: ShieldCheck,
                active: activeRoute === 'admin',
                onClick: () => handleGo('admin'),
              },
            ]
          : []),
      ],
    },
  ];

  return (
    <div className="min-h-dvh bg-[#F7F8FA] text-slate-900">
      {/* Slim Sticky Mobile Header (48px) */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md pt-safe">
        <div className="flex h-12 items-center justify-between gap-2 px-3">
          <div className="flex min-w-0 items-baseline gap-2">
            <h1 className="text-[14px] font-semibold tracking-tight text-slate-900 truncate">
              {ROUTE_TITLES[activeRoute]}
            </h1>
            <span className="text-[10.5px] font-medium text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
              {settings.profile.semester} · {shortYear}
            </span>
          </div>

          <div
            title={syncTitle}
            aria-label={syncTitle}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500"
          >
            {syncState === 'syncing' ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin text-slate-600" />
            ) : syncState === 'error' ? (
              <CloudOff className="h-3.5 w-3.5 text-red-600" />
            ) : (
              <Cloud
                className={cn(
                  'h-3.5 w-3.5',
                  syncState === 'saved_cloud' ? 'text-emerald-600' : 'text-slate-400',
                )}
              />
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="px-3 py-3 pb-[calc(76px+env(safe-area-inset-bottom))]">{children}</main>

      <OfflineIndicator />

      {/* Slim Sticky Bottom Navigation (56px, 5 tabs) */}
      <nav
        aria-label="Navigasi utama mobile"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200/80 bg-white/95 backdrop-blur-md pb-safe"
      >
        <div className="grid h-[56px] grid-cols-5 items-center px-1">
          {BOTTOM_TABS.map((item) => {
            const Icon = item.icon;
            const active = activeRoute === item.route;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleGo(item.route, item.tab ? { tab: item.tab } : undefined)}
                className={cn(
                  'flex h-full flex-col items-center justify-center gap-0.5 transition-colors active:scale-95',
                  active ? 'text-slate-900' : 'text-slate-400',
                )}
              >
                <span
                  className={cn(
                    'flex h-6 w-9 items-center justify-center rounded-full transition-colors',
                    active ? 'bg-slate-900/8 text-slate-900' : 'text-slate-400',
                  )}
                >
                  <Icon className="h-[17px] w-[17px]" />
                </span>
                <span className={cn('text-[9.5px] leading-none tracking-tight', active ? 'font-semibold' : 'font-medium')}>
                  {item.label}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={cn(
              'flex h-full flex-col items-center justify-center gap-0.5 transition-colors active:scale-95',
              isMoreRoute || moreOpen ? 'text-slate-900' : 'text-slate-400',
            )}
          >
            <span
              className={cn(
                'flex h-6 w-9 items-center justify-center rounded-full transition-colors',
                isMoreRoute || moreOpen ? 'bg-slate-900/8 text-slate-900' : 'text-slate-400',
              )}
            >
              <LayoutGrid className="h-[17px] w-[17px]" />
            </span>
            <span
              className={cn(
                'text-[9.5px] leading-none tracking-tight',
                isMoreRoute || moreOpen ? 'font-semibold' : 'font-medium',
              )}
            >
              Lainnya
            </span>
          </button>
        </div>
      </nav>

      {/* Bottom Sheet Menu "Lainnya" */}
      <MobileSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title={settings.profile.namaGuru || 'CatatAjar'}
        subtitle={`${settings.profile.namaSekolah || 'Mode Lokal'} · ${isCloudSession ? 'Cloud Aktif' : 'Lokal'}`}
      >
        <div className="space-y-3.5">
          {menuGroups.map((group) => (
            <div key={group.title}>
              <p className="mb-1.5 px-1 text-[10.5px] font-semibold text-slate-400">
                {group.title}
              </p>
              <div className="overflow-hidden rounded-xl border border-slate-200/80 divide-y divide-slate-100 bg-white">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={item.onClick}
                      className={cn(
                        'flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition-colors active:bg-slate-50',
                        item.active && 'bg-slate-50',
                      )}
                    >
                      <Icon
                        className={cn(
                          'h-4 w-4 shrink-0',
                          item.active ? 'text-slate-900' : 'text-slate-500',
                        )}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[12.5px] font-medium text-slate-900 truncate">{item.label}</p>
                        <p className="text-[10.5px] text-slate-500 truncate">{item.desc}</p>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {onReturnHome ? (
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                onReturnHome();
              }}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-red-200/80 bg-red-50/60 text-[12px] font-medium text-red-700 active:bg-red-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{isCloudSession ? 'Keluar Akun Google' : 'Kembali ke Halaman Awal'}</span>
            </button>
          ) : null}
        </div>
      </MobileSheet>
    </div>
  );
};
