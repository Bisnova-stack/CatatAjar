import React, { useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Cloud,
  CloudOff,
  FileSpreadsheet,
  HardDrive,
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
import { MobileSheet, mBtnPrimaryCls, mCardCls } from './ui';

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

function isBottomTabActive(
  id: 'beranda' | 'jadwal' | 'presensi' | 'nilai',
  activeRoute: NavRoute,
  activeTab?: string,
): boolean {
  if (id === 'beranda') return activeRoute === 'dashboard';
  if (id === 'jadwal') return activeRoute === 'kelas' && activeTab === 'jadwal';
  if (id === 'presensi') return activeRoute === 'kbm' && activeTab !== 'jurnal';
  if (id === 'nilai') return activeRoute === 'asesmen' && activeTab !== 'soal' && activeTab !== 'rapor';
  return false;
}

export const MobileShell: React.FC<MobileShellProps> = ({
  activeRoute,
  activeTab,
  onNavigate,
  settings,
  syncState,
  isCloudSession,
  isAdmin,
  onReturnHome,
  children,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const [syncInfoOpen, setSyncInfoOpen] = useState(false);

  const anyPrimaryTabActive = BOTTOM_TABS.some((t) =>
    isBottomTabActive(t.id, activeRoute, activeTab),
  );
  const isMoreRoute = !anyPrimaryTabActive;

  const handleGo = (route: NavRoute, options?: { tab?: string; classId?: string }) => {
    setMoreOpen(false);
    onNavigate(route, options);
  };

  const syncMeta =
    syncState === 'syncing'
      ? {
          title: 'Sedang Menyinkronkan',
          desc: 'Perubahan terbaru sedang disimpan ke perangkat dan akun cloud Anda.',
          badge: 'Menyimpan...',
          tone: 'text-[#1D4ED8]',
          iconCls: 'text-[#93C5FD]',
        }
      : syncState === 'saved_cloud'
        ? {
            title: 'Tersinkron ke Cloud',
            desc: 'Seluruh data aman tersimpan di perangkat ini dan sudah tersinkron ke akun Anda.',
            badge: 'Aktif · Aman',
            tone: 'text-[#0E5A36]',
            iconCls: 'text-[#6EE7B7]',
          }
        : syncState === 'error'
          ? {
              title: 'Gagal Sinkronisasi',
              desc: 'Perubahan tetap tersimpan di perangkat ini. Periksa koneksi internet Anda, lalu ulangi beberapa saat lagi.',
              badge: 'Perlu Koneksi',
              tone: 'text-[#8B1E1E]',
              iconCls: 'text-[#FCA5A5]',
            }
          : {
              title: 'Tersimpan di Perangkat',
              desc: isCloudSession
                ? 'Data tersimpan lokal dan menunggu giliran sinkronisasi ke cloud.'
                : 'Anda berada di mode lokal. Data tersimpan di browser perangkat ini—cadangkan secara berkala melalui Pengaturan.',
              badge: 'Mode Lokal',
              tone: 'text-[#334E6F]',
              iconCls: 'text-[#CBD5E1]',
            };

  const headerTitle =
    activeRoute === 'kelas' && activeTab === 'jadwal'
      ? 'Jadwal Mengajar'
      : activeRoute === 'kbm' && activeTab === 'jurnal'
        ? 'Jurnal Mengajar'
        : activeRoute === 'asesmen' && activeTab === 'soal'
          ? 'Bank Soal'
          : activeRoute === 'asesmen' && activeTab === 'rapor'
            ? 'Deskripsi Rapor'
            : ROUTE_TITLES[activeRoute];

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
          active: activeRoute === 'kelas' && activeTab !== 'jadwal',
          onClick: () => handleGo('kelas', { tab: 'kelas' }),
        },
        {
          label: 'Jurnal Mengajar',
          desc: 'Catatan pertemuan & foto bukti',
          icon: NotebookPen,
          active: activeRoute === 'kbm' && activeTab === 'jurnal',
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
          active: activeRoute === 'asesmen' && (activeTab === 'soal' || activeTab === 'rapor'),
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
    <div className="min-h-dvh bg-[#CFDCEF] text-[#0F2440]">
      {/* Academic Navy Sticky Mobile Header */}
      <header className="sticky top-0 z-30 border-b border-[#1D406B] bg-[#0F294A] text-[#F0F6FF] shadow-xs pt-safe">
        <div className="flex h-12 items-center justify-between gap-2 px-3">
          <div className="flex min-w-0 items-baseline gap-2">
            <h1 className="text-[15px] font-bold tracking-tight text-[#F0F6FF] truncate">
              {headerTitle}
            </h1>
            <button
              type="button"
              onClick={() => handleGo('pengaturan', { tab: 'kurikulum' })}
              className="inline-flex min-h-[36px] items-center rounded-md px-1.5 -my-1 text-[11px] font-medium text-[#A9C2E2] whitespace-nowrap shrink-0 tabular-nums active:bg-[#173A66]/70 active:text-white transition-colors"
            >
              {settings.profile.semester} · {shortYear}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSyncInfoOpen(true)}
            aria-label={`Status penyimpanan: ${syncMeta.title}`}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#173A66]/70 active:bg-[#1E477C] transition-colors"
          >
            {syncState === 'syncing' ? (
              <RefreshCw className={cn('h-4 w-4 animate-spin', syncMeta.iconCls)} />
            ) : syncState === 'error' ? (
              <CloudOff className={cn('h-4 w-4', syncMeta.iconCls)} />
            ) : (
              <Cloud className={cn('h-4 w-4', syncMeta.iconCls)} />
            )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="px-3 py-3 pb-[calc(80px+env(safe-area-inset-bottom))]">{children}</main>

      <OfflineIndicator />

      {/* Sticky Bottom Navigation (60px, 5 tabs) */}
      <nav
        aria-label="Navigasi utama mobile"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#BFD2EA] bg-[#F2F6FC]/95 backdrop-blur-md shadow-[0_-2px_10px_rgba(15,41,74,0.06)] pb-safe"
      >
        <div className="grid h-[60px] grid-cols-5 items-center px-1">
          {BOTTOM_TABS.map((item) => {
            const Icon = item.icon;
            const active = isBottomTabActive(item.id, activeRoute, activeTab);
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => handleGo(item.route, item.tab ? { tab: item.tab } : undefined)}
                className={cn(
                  'flex h-full flex-col items-center justify-center gap-0.5 transition-colors active:scale-95',
                  active ? 'text-[#0F294A]' : 'text-[#5A7496]',
                )}
              >
                <span
                  className={cn(
                    'flex h-7 w-10 items-center justify-center rounded-full transition-colors',
                    active ? 'bg-[#D5E5FA] text-[#1D4ED8]' : 'text-[#5A7496]',
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span
                  className={cn(
                    'text-[10.5px] leading-none tracking-tight',
                    active ? 'font-bold text-[#0F294A]' : 'font-medium',
                  )}
                >
                  {item.label}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen(true)}
            className={cn(
              'flex h-full flex-col items-center justify-center gap-0.5 transition-colors active:scale-95',
              isMoreRoute || moreOpen ? 'text-[#0F294A]' : 'text-[#5A7496]',
            )}
          >
            <span
              className={cn(
                'flex h-7 w-10 items-center justify-center rounded-full transition-colors',
                isMoreRoute || moreOpen ? 'bg-[#D5E5FA] text-[#1D4ED8]' : 'text-[#5A7496]',
              )}
            >
              <LayoutGrid className="h-[18px] w-[18px]" />
            </span>
            <span
              className={cn(
                'text-[10.5px] leading-none tracking-tight',
                isMoreRoute || moreOpen ? 'font-bold text-[#0F294A]' : 'font-medium',
              )}
            >
              Lainnya
            </span>
          </button>
        </div>
      </nav>

      {/* Bottom Sheet: Status Penyimpanan & Sinkronisasi */}
      <MobileSheet
        open={syncInfoOpen}
        onClose={() => setSyncInfoOpen(false)}
        title="Status Penyimpanan"
        subtitle={isCloudSession ? 'Sinkronisasi akun cloud' : 'Penyimpanan perangkat lokal'}
        footer={
          <button
            type="button"
            onClick={() => {
              setSyncInfoOpen(false);
              handleGo('pengaturan', { tab: 'penyimpanan' });
            }}
            className={cn(mBtnPrimaryCls, 'w-full')}
          >
            Buka Pengaturan Penyimpanan
          </button>
        }
      >
        <div className={cn(mCardCls, 'p-3.5 flex items-start gap-3')}>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D5E5FA] text-[#1D4ED8]">
            {syncState === 'saved_cloud' ? (
              <CheckCircle2 className="h-5 w-5 text-[#0E8A55]" />
            ) : syncState === 'error' ? (
              <CloudOff className="h-5 w-5 text-[#C0392B]" />
            ) : syncState === 'syncing' ? (
              <RefreshCw className="h-5 w-5 animate-spin text-[#1D4ED8]" />
            ) : (
              <HardDrive className="h-5 w-5 text-[#334E6F]" />
            )}
          </div>
          <div className="min-w-0">
            <p className={cn('text-[13.5px] font-bold', syncMeta.tone)}>{syncMeta.title}</p>
            <p className="mt-1 text-[12px] leading-relaxed text-[#4F6A8C]">{syncMeta.desc}</p>
          </div>
        </div>
      </MobileSheet>

      {/* Bottom Sheet Menu "Lainnya" */}
      <MobileSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title={settings.profile.namaGuru || 'CatatAjar'}
        subtitle={`${settings.profile.namaSekolah || 'Mode Lokal'} · ${isCloudSession ? 'Cloud Aktif' : 'Tersimpan Lokal'}`}
      >
        <div className="space-y-3.5">
          {menuGroups.map((group) => (
            <div key={group.title}>
              <p className="mb-1.5 px-1 text-[11px] font-semibold text-[#4F6A8C]">
                {group.title}
              </p>
              <div className="overflow-hidden rounded-xl border border-[#BFD2EA] divide-y divide-[#DCE7F5] bg-[#F2F6FC]">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={item.onClick}
                      className={cn(
                        'flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors active:bg-[#DCE7F5]',
                        item.active && 'bg-[#D5E5FA]/70',
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                          item.active
                            ? 'bg-[#0F294A] text-[#FDE68A]'
                            : 'bg-[#E4EDF9] text-[#334E6F]',
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-semibold text-[#0F2440] truncate">{item.label}</p>
                        <p className="text-[11px] text-[#4F6A8C] truncate">{item.desc}</p>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#94B2D8]" />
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
              className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[#EEA4A0] bg-[#FADAD8]/70 text-[12.5px] font-semibold text-[#8B1E1E] active:bg-[#FADAD8]"
            >
              <LogOut className="h-4 w-4" />
              <span>{isCloudSession ? 'Keluar Akun Google' : 'Kembali ke Halaman Awal'}</span>
            </button>
          ) : null}
        </div>
      </MobileSheet>
    </div>
  );
};
