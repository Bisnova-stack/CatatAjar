import React, { useEffect, useState } from 'react';
import { AnimatedBrandLogoSvg } from './ui/AnimatedBrandLogoSvg';

export type SplashStatusKind = 'checking' | 'google_ready' | 'demo_ready' | 'guest_ready';

interface OpeningSplashProps {
  /** Sinyal dari App apakah pengecekan sesi Google/lokal sudah selesai */
  authReady: boolean;
  /** Status destinasi untuk teks progres yang halus */
  statusKind: SplashStatusKind;
  /** Dipanggil setelah animasi selesai dan overlay sudah memudar */
  onComplete: () => void;
}

/** Total durasi storyboard: 3.5 detik (+ sedikit jeda nyaman sebelum fade-out) */
const MIN_DURATION_MS = 3550;
const REDUCED_DURATION_MS = 700;
const EXIT_TRANSITION_MS = 460;
const SKIP_ENABLE_MS = 380;

export const OpeningSplash: React.FC<OpeningSplashProps> = ({ authReady, statusKind, onComplete }) => {
  const [minElapsed, setMinElapsed] = useState(false);
  const [canSkip, setCanSkip] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [reducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    const tMin = window.setTimeout(
      () => setMinElapsed(true),
      reducedMotion ? REDUCED_DURATION_MS : MIN_DURATION_MS,
    );
    const tSkip = window.setTimeout(() => setCanSkip(true), SKIP_ENABLE_MS);
    return () => {
      window.clearTimeout(tMin);
      window.clearTimeout(tSkip);
    };
  }, [reducedMotion]);

  useEffect(() => {
    if (exiting) return;
    if (minElapsed && authReady) {
      setExiting(true);
    }
  }, [minElapsed, authReady, exiting]);

  useEffect(() => {
    if (!exiting) return;
    const tDone = window.setTimeout(() => onComplete(), EXIT_TRANSITION_MS);
    return () => window.clearTimeout(tDone);
  }, [exiting, onComplete]);

  const handleSkip = () => {
    if (!canSkip || exiting) return;
    setExiting(true);
  };

  const statusText =
    statusKind === 'google_ready'
      ? 'Sesi Google aktif · Membuka Dashboard...'
      : statusKind === 'demo_ready'
      ? 'Membuka ruang kerja Demo Lokal...'
      : statusKind === 'guest_ready'
      ? 'Selamat datang di CatatAjar'
      : 'Menyiapkan ruang kerja Anda...';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Memuat aplikasi CatatAjar"
      onClick={handleSkip}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden select-none transition-all duration-[460ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        exiting ? 'opacity-0 scale-[1.03] pointer-events-none' : 'opacity-100 scale-100'
      }`}
      style={{
        background: 'radial-gradient(circle at 50% 42%, #112E56 0%, #0B1F3A 56%, #071426 100%)',
      }}
    >
      {/* Frameless Animated Logo Stage */}
      <div className="ca-splash-stage relative z-10 flex flex-col items-center px-6">
        <div className="relative flex h-44 w-52 sm:h-52 sm:w-60 items-center justify-center">
          <AnimatedBrandLogoSvg
            mode={reducedMotion ? 'static' : 'intro'}
            navyColor="#00358a"
            accentColor="#0172ef"
            className="h-40 w-48 sm:h-48 sm:w-56 [filter:drop-shadow(0_0_1.5px_rgba(240,246,255,0.95))_drop-shadow(0_0_1.5px_rgba(240,246,255,0.95))_drop-shadow(0_10px_28px_rgba(1,114,239,0.28))]"
          />
        </div>

        {/* Fase 4: Masking Reveal "CatatAjar" (2.5s – 3.5s) */}
        <div className="mt-3 overflow-hidden px-2 py-1 text-center">
          <h1 className="ca-wordmark-reveal text-[38px] sm:text-[46px] tracking-[-0.025em] leading-none">
            <span className="font-medium text-[#E6EEF8]">Catat</span>
            <span className="font-bold text-[#0172ef] drop-shadow-[0_0_18px_rgba(1,114,239,0.35)]">
              Ajar
            </span>
          </h1>
        </div>

        <p className="ca-tagline-reveal mt-2.5 text-center text-xs sm:text-[13px] font-medium tracking-[0.14em] uppercase text-[#B4CAE6]">
          Administrasi Guru Mata Pelajaran
        </p>

        <p className="ca-tagline-reveal mt-5 text-center text-[11px] sm:text-xs font-medium text-[#9DB8DC] min-h-[18px]">
          {statusText}
        </p>
      </div>

      {/* Subtle Bottom Skip Button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          handleSkip();
        }}
        className={`absolute bottom-7 right-6 sm:right-8 rounded-lg border border-[#325A8D]/70 bg-[#123057]/70 px-3 py-1.5 text-[11px] font-medium text-[#C3D5EC] backdrop-blur hover:bg-[#1A4273] hover:text-[#F0F6FF] transition-opacity duration-300 ${
          canSkip && !exiting ? 'opacity-90' : 'opacity-0 pointer-events-none'
        }`}
      >
        Lewati
      </button>
    </div>
  );
};
