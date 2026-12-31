import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  MoreVertical,
  Share,
  Smartphone,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { BrandLogo } from './ui/BrandLogo';
import { Button } from './ui/primitives';

interface PWAInstallModalProps {
  open: boolean;
  onContinue: () => void;
  continueLabel?: string;
}

/**
 * Modal ajakan instalasi PWA / Add to Home Screen yang tampil terlebih dahulu
 * sebelum Panduan Langkah Awal Dashboard muncul.
 */
export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({
  open,
  onContinue,
  continueLabel = 'Lanjut ke Panduan Awal',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [installing, setInstalling] = useState(false);
  const [installedJustNow, setInstalledJustNow] = useState(false);

  if (!open) return null;

  const handleInstallClick = async () => {
    setInstalling(true);
    const outcome = await install();
    setInstalling(false);
    if (outcome === 'accepted') {
      setInstalledJustNow(true);
      window.setTimeout(() => onContinue(), 900);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-modal-title"
    >
      <div className="fixed inset-0 bg-[#0F2440]/60 backdrop-blur-[2px]" aria-hidden="true" />

      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-[#94B2D8] bg-[#F2F6FC] shadow-2xl">
        {/* Top Navy Header */}
        <div className="relative bg-[#0F294A] px-6 pt-6 pb-5 text-[#F0F6FF]">
          <button
            type="button"
            onClick={onContinue}
            aria-label="Tutup dan lanjutkan"
            className="absolute right-4 top-4 rounded-lg p-1.5 text-[#A9C2E2] hover:bg-[#1A3F6E] hover:text-[#F0F6FF]"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-3.5">
            <BrandLogo size="lg" tone="onDark" />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#FDE68A]">
                Rekomendasi Sebelum Mulai
              </p>
              <h2 id="pwa-modal-title" className="text-lg font-bold leading-snug text-[#F0F6FF]">
                Instal Aplikasi CatatAjar
              </h2>
            </div>
          </div>

          <p className="mt-3 text-xs leading-relaxed text-[#C3D5EC]">
            Pasang <strong>CatatAjar</strong> di Layar Utama (Add to Home Screen) agar terasa seperti aplikasi asli di
            HP maupun laptop Anda.
          </p>
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-4">
          {installedJustNow || isInstalled ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#86D9B1] bg-[#D1F2E1] p-4 text-sm text-[#0E5A36]">
              <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5 text-[#0E8A55]" />
              <div>
                <p className="font-bold">CatatAjar berhasil dipasang!</p>
                <p className="text-xs mt-0.5">Membuka Panduan Langkah Awal untuk Anda...</p>
              </div>
            </div>
          ) : (
            <>
              {/* 3 Quick Benefits */}
              <ul className="space-y-2.5 text-xs text-[#243D5C]">
                <li className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#D5E5FA] text-[#1D4ED8] border border-[#93B8EA]">
                    <Smartphone className="h-3.5 w-3.5" />
                  </span>
                  <span>
                    <strong>Akses cepat 1 ketuk</strong> langsung dari layar utama tanpa membuka tab browser.
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FDECC8] text-[#8A4B08] border border-[#F2CA7E]">
                    <Zap className="h-3.5 w-3.5" />
                  </span>
                  <span>
                    <strong>Layar penuh &amp; lebih ringan</strong> untuk mengisi presensi, jurnal, dan nilai.
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#D1F2E1] text-[#0E5A36] border border-[#86D9B1]">
                    <WifiOff className="h-3.5 w-3.5" />
                  </span>
                  <span>
                    <strong>Tetap siap dibuka</strong> saat sinyal internet di sekolah sedang lemah.
                  </span>
                </li>
              </ul>

              {/* Platform-specific install action or guided instructions */}
              {isInstallable ? (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  disabled={installing}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#D97706] px-4 py-3 text-sm font-bold text-[#FEFCE8] shadow-sm hover:bg-[#B45309] transition-colors disabled:opacity-60"
                >
                  <Download className="h-4 w-4" />
                  <span>{installing ? 'Membuka dialog instalasi...' : 'Instal CatatAjar Sekarang'}</span>
                </button>
              ) : isIOS ? (
                <div className="rounded-xl border border-[#93B8EA] bg-[#DCE7F5] p-3.5 text-xs text-[#0F2440] space-y-2">
                  <p className="font-bold text-[#133C8A]">Cara Pasang di iPhone / iPad (Safari):</p>
                  <ol className="space-y-1.5 pl-4 list-decimal text-[#243D5C]">
                    <li>
                      Ketuk ikon <strong>Share</strong>{' '}
                      <Share className="inline h-3.5 w-3.5 text-[#1D4ED8] mx-0.5 align-text-bottom" /> di bagian bawah
                      Safari.
                    </li>
                    <li>
                      Gulir ke bawah lalu pilih <strong>Tambah ke Layar Utama (Add to Home Screen)</strong>.
                    </li>
                    <li>
                      Ketuk <strong>Tambah (Add)</strong> di pojok kanan atas.
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="rounded-xl border border-[#93B8EA] bg-[#DCE7F5] p-3.5 text-xs text-[#0F2440] space-y-1.5">
                  <p className="font-bold text-[#133C8A]">Cara Pasang (Add to Home Screen):</p>
                  <p className="text-[#243D5C] leading-relaxed">
                    Klik ikon <strong>Instal</strong> di sisi kanan bilah alamat browser (Chrome/Edge), atau buka menu{' '}
                    <MoreVertical className="inline h-3.5 w-3.5 text-[#1D4ED8] align-text-bottom" /> lalu pilih{' '}
                    <strong>Instal CatatAjar / Tambahkan ke Layar Utama</strong>.
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Continue Button */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 border-t border-[#BFD2EA] bg-[#DCE7F5] px-6 py-3.5">
          <span className="text-[11px] text-[#4F6A8C] text-center sm:text-left">
            Bisa dipasang kapan saja lewat tombol di atas layar.
          </span>
          <Button size="sm" variant={isInstallable ? 'secondary' : 'primary'} onClick={onContinue}>
            <span>{continueLabel}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
};

/**
 * Tombol instalasi PWA ringkas untuk header aplikasi (otomatis tersembunyi bila sudah terinstal / standalone).
 */
export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Instal CatatAjar ke Layar Utama"
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#93B8EA] bg-[#EBF2FB] px-2.5 py-1.5 text-xs font-semibold text-[#133C8A] hover:bg-[#D5E5FA] whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span className="hidden md:inline">Instal App</span>
      </button>

      {showGuide ? (
        <PWAInstallModal
          open={showGuide}
          onContinue={() => setShowGuide(false)}
          continueLabel="Tutup"
        />
      ) : null}
    </>
  );
};

/**
 * Indikator halus saat perangkat sedang offline.
 */
export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-[65] inline-flex items-center gap-2 rounded-lg border border-[#F2CA7E] bg-[#FDECC8] px-3 py-1.5 text-xs font-semibold text-[#8A4B08] shadow-md"
    >
      <span className="h-2 w-2 rounded-full bg-[#D97706] animate-pulse" aria-hidden="true" />
      <span>Mode Offline · Data tersimpan lokal</span>
    </div>
  );
};
