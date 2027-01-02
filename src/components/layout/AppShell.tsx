import React, { useState } from 'react';
import {
  BookOpen,
  ClipboardCheck,
  Cloud,
  CloudOff,
  FileSpreadsheet,
  Home,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  RefreshCw,
  Settings,
  ShieldCheck,
  Users,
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
    <div className="flex min-h-dvh bg-[#CFDCEF] text-[#0F2440]">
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

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Top Header (h-14) */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2.5 border-b border-[#B2C8E4] bg-[#D6E4F7]/95 backdrop-blur-md px-6 lg:px-8">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-sm font-semibold tracking-tight text-[#0F2440] truncate whitespace-nowrap">
              {ROUTE_TITLES[activeRoute]}
            </span>
            <span className="text-[#7D9BC2]" aria-hidden="true">
              /
            </span>
            <button
              type="button"
              onClick={() => onNavigate('pengaturan', { tab: 'kurikulum' })}
              title="Ubah jenjang, kurikulum, atau semester"
              className="hidden md:inline-flex items-center rounded-md px-2 py-1 text-xs font-medium text-[#334E6F] hover:bg-[#C6D8F0] hover:text-[#0F2440] whitespace-nowrap truncate tabular-nums"
            >
              {settings.jenjang} ·{' '}
              {settings.curriculumPreset === 'merdeka'
                ? 'Kurikulum Merdeka'
                : settings.curriculumPreset === 'k13'
                ? 'K-13'
                : settings.curriculumPreset === 'kemenag'
                ? 'Kemenag'
                : 'Kustom'}{' '}
              · Sem. {settings.profile.semester}
            </button>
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
                  : 'border-[#9EB9DA] bg-[#EBF2FB] text-[#243D5C] hover:bg-[#F2F6FC]',
              )}
              title="Kelola penyimpanan cloud & cadangan"
            >
              <SyncIcon
                className={cn(
                  'h-4 w-4 md:h-3.5 md:w-3.5 shrink-0',
                  syncState === 'syncing' && 'animate-spin text-[#1D4ED8]',
                  syncState === 'error' && 'text-rose-700 md:text-[#8B1E1E]',
                  (syncState === 'saved_cloud' || syncState === 'saved_local') && 'text-emerald-600 md:text-[#0E5A36]',
                )}
              />
              <span className="hidden md:inline">{syncLabel}</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1360px] flex-1 px-6 py-5 lg:px-7 pb-7">
          {children}
        </main>
      </div>

      <OfflineIndicator />
    </div>
  );
};
