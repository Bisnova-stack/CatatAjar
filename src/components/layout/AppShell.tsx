import React, { useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  Cloud,
  CloudOff,
  FileSpreadsheet,
  HelpCircle,
  Home,
  LayoutGrid,
  LogOut,
  Menu,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  RefreshCw,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { AppSettings, NavRoute } from '../../types/app';
import { SyncState } from '../../services/storageService';
import { cn } from '../ui/primitives';
import { BrandLogo } from '../ui/BrandLogo';
import { OfflineIndicator, PWAInstallButton } from '../PWAInstallModal';

interface AppShellProps {
  activeRoute: NavRoute;
  onNavigate: (route: NavRoute, options?: { tab?: string; classId?: string }) => void;
  settings: AppSettings;
  syncState: SyncState;
  isCloudSession?: boolean;
  isAdmin?: boolean;
  onReturnHome?: () => void;
  children: React.ReactNode;
}

const PRIMARY_NAV: Array<{ id: NavRoute; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Beranda', icon: Home },
  { id: 'kelas', label: 'Kelas & Jadwal', icon: Users },
  { id: 'perangkat', label: 'Perangkat Ajar', icon: BookOpen },
  { id: 'kbm', label: 'KBM & Presensi', icon: ClipboardCheck },
  { id: 'asesmen', label: 'Asesmen & Nilai', icon: FileSpreadsheet },
  { id: 'laporan', label: 'Laporan & Cetak', icon: Printer },
];

const MOBILE_BOTTOM_NAV: Array<{
  id: string;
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

const MOBILE_MORE_ROUTES: NavRoute[] = ['perangkat', 'laporan', 'pengaturan', 'admin'];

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

const SIDEBAR_STORAGE_KEY = 'ruangajar_sidebar_collapsed';

export const AppShell: React.FC<AppShellProps> = ({
  activeRoute,
  onNavigate,
  settings,
  syncState,
  isCloudSession,
  isAdmin,
  onReturnHome,
  children,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage quota / privacy mode errors
      }
      return next;
    });
  };

  const handleNav = (route: NavRoute, options?: { tab?: string; classId?: string }) => {
    setMobileOpen(false);
    setMoreSheetOpen(false);
    onNavigate(route, options);
  };

  const syncLabel =
    syncState === 'syncing'
      ? 'Menyinkronkan...'
      : syncState === 'saved_cloud'
      ? 'Tersimpan otomatis · Cloud'
      : syncState === 'error'
      ? 'Gagal menyimpan'
      : 'Tersimpan otomatis';

  const SyncIcon = syncState === 'syncing' ? RefreshCw : syncState === 'error' ? CloudOff : Cloud;
  const isMoreActive = MOBILE_MORE_ROUTES.includes(activeRoute);

  const renderSidebarContent = (isCollapsed: boolean) => (
    <div className="flex h-full flex-col bg-[#0F294A] border-r border-[#1E406E] text-[#E6EEF8]">
      {/* Brand header */}
      <div
        className={cn(
          'flex h-14 items-center border-b border-[#1E406E]',
          isCollapsed ? 'justify-center px-2' : 'justify-between px-4',
        )}
      >
        {!isCollapsed ? (
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            className="flex items-center gap-2.5 text-[16px] font-bold tracking-tight text-[#F0F6FF] whitespace-nowrap shrink-0 pl-0.5"
          >
            <BrandLogo size="sm" tone="onDark" />
            <span>CatatAjar</span>
          </button>
        ) : null}

        {/* Desktop collapse button */}
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={isCollapsed ? 'Perluas menu samping' : 'Ciutkan menu samping'}
          title={isCollapsed ? 'Perluas menu samping' : 'Ciutkan menu samping'}
          className="hidden lg:inline-flex h-8 w-8 items-center justify-center rounded-md text-[#A9C2E2] hover:bg-[#1A3F6E] hover:text-[#F0F6FF]"
        >
          {isCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>

        {/* Mobile close button */}
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Tutup navigasi"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#A9C2E2] hover:bg-[#1A3F6E] hover:text-[#F0F6FF] md:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Main navigation */}
      <nav className={cn('flex-1 space-y-1 py-4 overflow-y-auto', isCollapsed ? 'px-2' : 'px-3')} aria-label="Menu utama">
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          const active = activeRoute === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              aria-current={active ? 'page' : undefined}
              title={isCollapsed ? item.label : undefined}
              className={cn(
                'flex w-full items-center rounded-lg text-sm whitespace-nowrap shrink-0 min-h-[42px]',
                isCollapsed ? 'justify-center px-0' : 'gap-2.5 px-3',
                active
                  ? 'bg-[#1D4ED8] font-semibold text-[#F0F6FF] shadow-xs'
                  : 'font-medium text-[#C3D5EC] hover:bg-[#173A66] hover:text-[#F0F6FF]',
              )}
            >
              <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-[#FDE68A]' : 'text-[#93B3DA]')} />
              {!isCollapsed ? <span className="truncate">{item.label}</span> : null}
            </button>
          );
        })}
      </nav>

      {/* Bottom admin, settings + teacher identity */}
      <div className={cn('border-t border-[#1E406E] py-3 space-y-2 pb-safe md:pb-3', isCollapsed ? 'px-2' : 'px-3')}>
        {isAdmin ? (
          <button
            type="button"
            onClick={() => handleNav('admin')}
            aria-current={activeRoute === 'admin' ? 'page' : undefined}
            title={isCollapsed ? 'Panel Admin' : undefined}
            className={cn(
              'flex w-full items-center rounded-lg text-sm whitespace-nowrap shrink-0 min-h-[42px]',
              isCollapsed ? 'justify-center px-0' : 'gap-2.5 px-3',
              activeRoute === 'admin'
                ? 'bg-[#D97706] font-semibold text-[#FEFCE8] shadow-xs'
                : 'font-medium text-[#FDE68A] hover:bg-[#173A66] hover:text-[#FEF3C7]',
            )}
          >
            <ShieldCheck
              className={cn('h-4 w-4 shrink-0', activeRoute === 'admin' ? 'text-[#FEFCE8]' : 'text-[#FBBF24]')}
            />
            {!isCollapsed ? <span>Panel Admin</span> : null}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => handleNav('pengaturan')}
          aria-current={activeRoute === 'pengaturan' ? 'page' : undefined}
          title={isCollapsed ? 'Pengaturan' : undefined}
          className={cn(
            'flex w-full items-center rounded-lg text-sm whitespace-nowrap shrink-0 min-h-[42px]',
            isCollapsed ? 'justify-center px-0' : 'gap-2.5 px-3',
            activeRoute === 'pengaturan'
              ? 'bg-[#1D4ED8] font-semibold text-[#F0F6FF] shadow-xs'
              : 'font-medium text-[#C3D5EC] hover:bg-[#173A66] hover:text-[#F0F6FF]',
          )}
        >
          <Settings
            className={cn('h-4 w-4 shrink-0', activeRoute === 'pengaturan' ? 'text-[#FDE68A]' : 'text-[#93B3DA]')}
          />
          {!isCollapsed ? <span>Pengaturan</span> : null}
        </button>

        {!isCollapsed ? (
          <div className="rounded-lg bg-[#15355D] border border-[#234878] px-3 py-2 text-xs text-[#A9C2E2] space-y-2">
            <div>
              <p className="font-semibold text-[#F0F6FF] truncate">{settings.profile.namaGuru || 'Guru'}</p>
              <p className="truncate mt-0.5 text-[#B4CAE6]">{settings.profile.namaSekolah || 'Sekolah'}</p>
            </div>
            {onReturnHome ? (
              <button
                type="button"
                onClick={onReturnHome}
                className="flex w-full items-center justify-center gap-1.5 rounded-md border border-[#2B568F] bg-[#1B4272] px-2.5 py-1.5 text-[11px] font-medium text-[#D5E5FA] hover:bg-[#23528A] transition-colors min-h-[36px]"
              >
                <LogOut className="h-3.5 w-3.5" />
                {isCloudSession ? 'Keluar Akun' : 'Beranda Website'}
              </button>
            ) : null}
          </div>
        ) : onReturnHome ? (
          <button
            type="button"
            onClick={onReturnHome}
            title={isCloudSession ? 'Keluar Akun' : 'Kembali ke Beranda Website'}
            aria-label={isCloudSession ? 'Keluar Akun' : 'Kembali ke Beranda Website'}
            className="flex w-full items-center justify-center rounded-lg py-2 text-[#B4CAE6] hover:bg-[#1A3F6E] hover:text-[#F0F6FF]"
          >
            <LogOut className="h-4 w-4" />
          </button>
        ) : null}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh bg-slate-50 md:bg-[#E6EEF8] text-slate-900 md:text-[#0F2440]">
      {/* Collapsible desktop/tablet sidebar (visible >= 768px / md) */}
      <aside
        className={cn(
          'hidden md:block md:shrink-0 md:sticky md:top-0 md:h-dvh transition-[width] duration-200 ease-out',
          collapsed ? 'md:w-16' : 'md:w-16 lg:w-60',
        )}
      >
        <div className="hidden lg:block h-full">{renderSidebarContent(collapsed)}</div>
        <div className="block lg:hidden h-full">{renderSidebarContent(true)}</div>
      </aside>

      {/* Full mobile slide drawer (optional fallback via menu button) */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-64 max-w-[82vw] h-full">{renderSidebarContent(false)}</div>
        </div>
      ) : null}

      {/* Mobile "Lainnya" Bottom Sheet (Notion-clean neutral palette) */}
      {moreSheetOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu lainnya"
        >
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px]"
            onClick={() => setMoreSheetOpen(false)}
          />
          <div className="relative z-10 w-full max-h-[88dvh] overflow-y-auto rounded-t-3xl border-t border-slate-200/80 bg-white shadow-xl pb-safe">
            <div className="flex justify-center pt-2.5 pb-1" aria-hidden="true">
              <span className="h-1 w-10 rounded-full bg-slate-300" />
            </div>

            {/* Profile header */}
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-slate-900 truncate">
                  {settings.profile.namaGuru || 'Guru Mata Pelajaran'}
                </p>
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  {settings.profile.namaSekolah || 'Sekolah'} · {settings.jenjang}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMoreSheetOpen(false)}
                aria-label="Tutup menu"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Secondary navigation items (Notion-clean list rows) */}
            <div className="p-3 space-y-1">
              <p className="px-2 pb-1 text-[11px] font-medium text-slate-400">Menu Pembelajaran</p>
              {(
                [
                  { label: 'Kelas & Daftar Siswa', desc: 'Kelola rombel, NIS & kalender', icon: Users, route: 'kelas' as NavRoute, tab: 'siswa' },
                  { label: 'Jurnal Mengajar', desc: 'Catat materi & refleksi harian', icon: NotebookPen, route: 'kbm' as NavRoute, tab: 'jurnal' },
                  { label: 'Perangkat Ajar', desc: 'CP, TP, ATP, Prota, Promes & Modul', icon: BookOpen, route: 'perangkat' as NavRoute },
                  { label: 'Bank Soal & Kisi-Kisi', desc: 'Susun soal & ekspor PDF/Word', icon: HelpCircle, route: 'asesmen' as NavRoute, tab: 'soal' },
                  { label: 'Laporan & Cetak', desc: 'Leger, analisis & bundel supervisi', icon: Printer, route: 'laporan' as NavRoute },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = activeRoute === item.route && !('tab' in item);
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => handleNav(item.route, 'tab' in item ? { tab: item.tab } : undefined)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left min-h-[52px] transition-colors active:bg-slate-100',
                      active ? 'bg-slate-100 text-slate-900' : 'text-slate-700 hover:bg-slate-50',
                    )}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-slate-50 text-slate-600">
                      <Icon className="h-[18px] w-[18px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-slate-900 truncate">{item.label}</span>
                      <span className="block text-xs text-slate-500 truncate">{item.desc}</span>
                    </span>
                  </button>
                );
              })}

              <div className="my-2 border-t border-slate-100" />
              <p className="px-2 pb-1 text-[11px] font-medium text-slate-400">Akun &amp; Aplikasi</p>

              <button
                type="button"
                onClick={() => handleNav('pengaturan')}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left min-h-[48px] text-slate-700 active:bg-slate-100"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-slate-50 text-slate-600">
                  <Settings className="h-[18px] w-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-slate-900">Pengaturan</span>
                  <span className="block text-xs text-slate-500">Profil, bobot nilai, AI &amp; cloud</span>
                </span>
              </button>

              {isAdmin ? (
                <button
                  type="button"
                  onClick={() => handleNav('admin')}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left min-h-[48px] text-amber-900 active:bg-amber-50"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-700">
                    <ShieldCheck className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">Panel Admin</span>
                    <span className="block text-xs text-amber-700/80">Kelola pengguna &amp; pengumuman</span>
                  </span>
                </button>
              ) : null}

              {onReturnHome ? (
                <button
                  type="button"
                  onClick={() => {
                    setMoreSheetOpen(false);
                    onReturnHome();
                  }}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-rose-700 active:bg-rose-50 min-h-[44px]"
                >
                  <LogOut className="h-4 w-4" />
                  {isCloudSession ? 'Keluar Akun' : 'Kembali ke Beranda Website'}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Minimal Sticky Top Header (h-14, Notion-calm on mobile) */}
        <header className="sticky top-0 z-30 flex h-14 pt-safe items-center justify-between gap-2.5 border-b border-slate-200/80 bg-white/95 backdrop-blur-md px-4 md:border-[#B2C8E4] md:bg-[#D6E4F7]/95 md:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 min-w-0">
            <h1 className="text-[16px] font-semibold tracking-tight text-slate-900 truncate whitespace-nowrap md:text-sm md:text-[#0F2440]">
              {ROUTE_TITLES[activeRoute]}
            </h1>
            <span className="inline-flex items-center rounded-md border border-slate-200/80 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 whitespace-nowrap shrink-0 tabular-nums md:hidden">
              {settings.profile.semester} · {settings.profile.tahunAjaran}
            </span>
            <span className="hidden md:inline text-[#7D9BC2]" aria-hidden="true">
              /
            </span>
            <span className="hidden md:inline text-xs font-medium text-[#334E6F] whitespace-nowrap truncate tabular-nums">
              {settings.jenjang} ·{' '}
              {settings.curriculumPreset === 'merdeka'
                ? 'Kurikulum Merdeka'
                : settings.curriculumPreset === 'k13'
                ? 'K-13'
                : settings.curriculumPreset === 'kemenag'
                ? 'Kemenag'
                : 'Kustom'}{' '}
              · Sem. {settings.profile.semester}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton />
            </div>
            <button
              type="button"
              onClick={() => onNavigate('pengaturan', { tab: 'penyimpanan' })}
              aria-label={syncLabel}
              className={cn(
                'inline-flex h-10 w-10 md:h-9 md:w-auto md:px-2.5 items-center justify-center gap-1.5 rounded-xl md:rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-colors',
                syncState === 'error'
                  ? 'border-rose-200 bg-rose-50 text-rose-700 md:border-[#EEA4A0] md:bg-[#FADAD8] md:text-[#8B1E1E]'
                  : 'border-slate-200/80 bg-slate-50 text-slate-600 hover:bg-slate-100 md:border-[#9EB9DA] md:bg-[#EBF2FB] md:text-[#243D5C] md:hover:bg-[#F2F6FC]',
              )}
              title="Kelola penyimpanan cloud & cadangan"
            >
              <SyncIcon
                className={cn(
                  'h-4 w-4 md:h-3.5 md:w-3.5 shrink-0',
                  syncState === 'syncing' && 'animate-spin text-slate-900 md:text-[#1D4ED8]',
                  syncState === 'error' && 'text-rose-700 md:text-[#8B1E1E]',
                  (syncState === 'saved_cloud' || syncState === 'saved_local') && 'text-emerald-600 md:text-[#0E5A36]',
                )}
              />
              <span className="hidden md:inline">{syncLabel}</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka semua menu"
              className="hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-4 pb-24 md:px-6 md:py-6 lg:px-8 lg:py-7 md:pb-7">
          {children}
        </main>
      </div>

      {/* Sticky Bottom Navigation Bar (5 Tabs, strictly < 768px / md:hidden) */}
      <nav
        aria-label="Navigasi bawah"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200/90 bg-white/95 backdrop-blur-md pb-safe md:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5 items-center h-[60px] px-1">
          {MOBILE_BOTTOM_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeRoute === item.route;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.route, item.tab ? { tab: item.tab } : undefined)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex flex-col items-center justify-center gap-0.5 rounded-xl min-h-[48px] transition-colors active:scale-[0.96]',
                  active ? 'text-slate-900' : 'text-slate-400 hover:text-slate-700',
                )}
              >
                <span
                  className={cn(
                    'flex h-7 w-11 items-center justify-center rounded-lg transition-colors',
                    active ? 'bg-slate-900 text-white' : 'bg-transparent',
                  )}
                >
                  <Icon className={cn('h-[18px] w-[18px]', active ? 'stroke-[2.2]' : 'stroke-[1.8]')} />
                </span>
                <span className={cn('text-[10px] leading-none tracking-tight whitespace-nowrap', active ? 'font-semibold text-slate-900' : 'font-medium text-slate-500')}>
                  {item.label}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreSheetOpen(true)}
            aria-expanded={moreSheetOpen}
            className={cn(
              'flex flex-col items-center justify-center gap-0.5 rounded-xl min-h-[48px] transition-colors active:scale-[0.96]',
              isMoreActive || moreSheetOpen ? 'text-slate-900' : 'text-slate-400 hover:text-slate-700',
            )}
          >
            <span
              className={cn(
                'flex h-7 w-11 items-center justify-center rounded-lg transition-colors',
                isMoreActive || moreSheetOpen ? 'bg-slate-900 text-white' : 'bg-transparent',
              )}
            >
              <LayoutGrid className={cn('h-[18px] w-[18px]', isMoreActive || moreSheetOpen ? 'stroke-[2.2]' : 'stroke-[1.8]')} />
            </span>
            <span
              className={cn(
                'text-[10px] leading-none tracking-tight whitespace-nowrap',
                isMoreActive || moreSheetOpen ? 'font-semibold text-slate-900' : 'font-medium text-slate-500',
              )}
            >
              Lainnya
            </span>
          </button>
        </div>
      </nav>

      <OfflineIndicator />
    </div>
  );
};
