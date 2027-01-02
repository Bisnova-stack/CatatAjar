import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { BrandLogo } from './ui/BrandLogo';

interface PWAInstallModalProps {
  open: boolean;
  onContinue: () => void;
  /** Jika true (dibuka manual dari header), tampilkan tombol tutup X */
  dismissible?: boolean;
}

/**
 * Modal instalasi PWA langsung (tanpa panduan/instruksi panjang).
 * Saat tombol "Install" diklik, langsung memanggil dialog instalasi bawaan browser.
 */
export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({
  open,
  onContinue,
  dismissible = false,
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [installing, setInstalling] = useState(false);
  const [installedJustNow, setInstalledJustNow] = useState(false);
  const [unavailableAfterClick, setUnavailableAfterClick] = useState(false);
  const [dismissedPrompt, setDismissedPrompt] = useState(false);

  useEffect(() => {
    if (open && isInstalled && !installedJustNow) {
      setInstalledJustNow(true);
      const timer = window.setTimeout(() => onContinue(), 700);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [open, isInstalled, installedJustNow, onContinue]);

  if (!open) return null;

  const handleInstallClick = async () => {
    setDismissedPrompt(false);
    setUnavailableAfterClick(false);
    setInstalling(true);
    const outcome = await install();
    setInstalling(false);

    if (outcome === 'accepted') {
      setInstalledJustNow(true);
      window.setTimeout(() => onContinue(), 800);
      return;
    }
    if (outcome === 'dismissed') {
      setDismissedPrompt(true);
      return;
    }
    // Browser tidak menyediakan beforeinstallprompt (mis. Safari iOS / Firefox / sudah pernah ditolak)
    setUnavailableAfterClick(true);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-modal-title"
    >
      <div className="fixed inset-0 bg-[#0F2440]/65 backdrop-blur-[2px]" aria-hidden="true" />

      <div className="relative z-10 w-full max-w-sm overflow-hidden rounded-2xl border border-[#94B2D8] bg-[#F2F6FC] shadow-2xl text-center">
        {dismissible ? (
          <button
            type="button"
            onClick={onContinue}
            aria-label="Tutup"
            className="absolute right-3.5 top-3.5 z-20 rounded-lg p-1.5 text-[#A9C2E2] hover:bg-[#1A3F6E] hover:text-[#F0F6FF]"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}

        <div className="bg-[#0F294A] px-6 pt-7 pb-6 text-[#F0F6FF] flex flex-col items-center">
          <BrandLogo size="lg" tone="onDark" />
          <h2 id="pwa-modal-title" className="mt-3 text-lg font-bold text-[#F0F6FF]">
            Instal Aplikasi CatatAjar
          </h2>
        </div>

        <div className="px-6 py-6 space-y-4">
          {installedJustNow || isInstalled ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-[#86D9B1] bg-[#D1F2E1] p-4 text-sm text-[#0E5A36]">
              <CheckCircle2 className="h-6 w-6 text-[#0E8A55]" />
              <p className="font-bold">CatatAjar berhasil dipasang!</p>
            </div>
          ) : (
            <>
              <p className="text-sm font-medium text-[#0F2440] leading-relaxed">
                {dismissible ? (
                  <>
                    Pasang CatatAjar di layar utama agar presensi &amp; jurnal bisa dibuka lebih cepat.{' '}
                    <span className="font-semibold text-[#4F6A8C]">(opsional)</span>
                  </>
                ) : (
                  <>
                    Silakan klik <strong>&ldquo;Install&rdquo;</strong> di bawah ini!{' '}
                    <span className="font-bold text-[#B45309]">(wajib)</span>
                  </>
                )}
              </p>

              <button
                type="button"
                onClick={() => void handleInstallClick()}
                disabled={installing}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#D97706] px-5 py-3 text-sm font-bold text-[#FEFCE8] shadow-sm hover:bg-[#B45309] transition-colors disabled:opacity-60"
              >
                <Download className="h-4 w-4" />
                <span>{installing ? 'Membuka...' : 'Install'}</span>
              </button>

              {dismissedPrompt ? (
                <p className="text-xs font-medium text-[#8B1E1E]">
                  Instalasi dibatalkan. Silakan klik tombol &ldquo;Install&rdquo; lagi untuk memasang aplikasi.
                </p>
              ) : null}

              {unavailableAfterClick && !isInstallable ? (
                <div className="space-y-2.5 pt-1">
                  <p className="text-xs text-[#4F6A8C] leading-relaxed">
                    Browser ini tidak menampilkan dialog instalasi otomatis. Gunakan menu browser{' '}
                    <strong>Install / Tambah ke Layar Utama</strong>, lalu klik tombol di bawah.
                  </p>
                  <button
                    type="button"
                    onClick={onContinue}
                    className="text-xs font-semibold text-[#1D4ED8] hover:underline"
                  >
                    Sudah dipasang / Lanjutkan
                  </button>
                </div>
              ) : null}
            </>
          )}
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
  const [showModal, setShowModal] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowModal(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title="Instal CatatAjar ke Layar Utama"
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#93B8EA] bg-[#EBF2FB] px-2.5 py-1.5 text-xs font-semibold text-[#133C8A] hover:bg-[#D5E5FA] whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span className="hidden md:inline">Instal App</span>
      </button>

      {showModal ? (
        <PWAInstallModal open={showModal} dismissible onContinue={() => setShowModal(false)} />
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
      className="fixed top-[calc(52px+env(safe-area-inset-top))] left-3 right-3 md:top-auto md:right-auto md:bottom-4 md:left-4 z-[65] inline-flex items-center justify-center md:justify-start gap-2 rounded-xl border border-[#F2CA7E] bg-[#FDECC8] px-3 py-1.5 text-xs font-semibold text-[#8A4B08] shadow-md"
    >
      <span className="h-2 w-2 rounded-full bg-[#D97706] animate-pulse shrink-0" aria-hidden="true" />
      <span>Mode Offline · Data tersimpan lokal</span>
    </div>
  );
};
