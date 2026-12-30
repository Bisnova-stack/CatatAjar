import React, { useEffect, useState } from 'react';
import { CATATAJAR_LOGO_SRC } from './ui/BrandLogo';

export type SplashStatusKind = 'checking' | 'google_ready' | 'demo_ready' | 'guest_ready';

interface OpeningSplashProps {
  /** Sinyal dari App apakah pengecekan sesi Google/lokal sudah selesai */
  authReady: boolean;
  /** Status destinasi untuk teks progres yang halus */
  statusKind: SplashStatusKind;
  /** Dipanggil setelah animasi selesai dan overlay sudah memudar */
  onComplete: () => void;
}

const MIN_DURATION_MS = 2350;
const REDUCED_DURATION_MS = 650;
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

  // Kunci scroll latar belakang selama opening splash aktif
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

  // Mulai animasi keluar begitu durasi minimum & pengecekan sesi selesai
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
        exiting ? 'opacity-0 scale-[1.035] pointer-events-none' : 'opacity-100 scale-100'
      }`}
      style={{
        background:
          'radial-gradient(circle at 50% 38%, #163C6F 0%, #0F294A 48%, #091B32 100%)',
      }}
    >
      {/* Subtle architectural academic grid texture */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.09] splash-grid-fade"
        style={{
          backgroundImage:
            'linear-gradient(to right, #93B8EA 1px, transparent 1px), linear-gradient(to bottom, #93B8EA 1px, transparent 1px)',
          backgroundSize: '48px 48px',
          maskImage: 'radial-gradient(circle at center, black 10%, transparent 72%)',
          WebkitMaskImage: 'radial-gradient(circle at center, black 10%, transparent 72%)',
        }}
      />

      {/* Ambient royal blue + subtle warm amber aura behind emblem */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[44%] h-[360px] w-[360px] -translate-x-1/2 -translate-y-1/2 rounded-full splash-aura"
        style={{
          background:
            'radial-gradient(circle, rgba(29, 120, 248, 0.42) 0%, rgba(29, 78, 216, 0.16) 44%, rgba(217, 119, 6, 0.08) 65%, transparent 78%)',
          filter: 'blur(18px)',
        }}
      />

      {/* Centerpiece Emblem Choreography */}
      <div className="relative z-10 flex flex-col items-center px-6">
        <div className="relative flex h-44 w-44 sm:h-48 sm:w-48 items-center justify-center">
          {/* Outer expanding blueprint ring */}
          <svg
            viewBox="0 0 200 200"
            className="pointer-events-none absolute inset-0 h-full w-full splash-ring-spin"
            aria-hidden="true"
          >
            <circle
              cx="100"
              cy="100"
              r="90"
              fill="none"
              stroke="rgba(147, 184, 234, 0.22)"
              strokeWidth="1"
              strokeDasharray="4 6"
            />
            <circle
              cx="100"
              cy="100"
              r="82"
              fill="none"
              stroke="url(#catatajarArcGrad)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="135 385"
              className="splash-arc-draw"
            />
            <defs>
              <linearGradient id="catatajarArcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#60A5FA" />
                <stop offset="55%" stopColor="#3B82F6" />
                <stop offset="100%" stopColor="#F59E0B" />
              </linearGradient>
            </defs>
          </svg>

          {/* Expanding pulse ripple */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute h-28 w-28 sm:h-32 sm:w-32 rounded-[32px] border border-[#60A5FA]/50 splash-pulse-ring"
          />

          {/* Orbiting warm amber spark */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 splash-orbit">
            <span className="absolute left-1/2 top-[6px] h-2 w-2 -translate-x-1/2 rounded-full bg-[#FBBF24] shadow-[0_0_12px_2px_rgba(251,191,36,0.75)]" />
          </div>

          {/* Logo Container Card with shimmer sweep */}
          <div className="relative flex h-28 w-28 sm:h-32 sm:w-32 items-center justify-center overflow-hidden rounded-[28px] border border-[#B2CCF0]/90 bg-[#EBF2FB] p-3 shadow-[0_22px_55px_-12px_rgba(5,18,38,0.8),0_0_0_1px_rgba(255,255,255,0.28)_inset] splash-logo-pop">
            <img
              src={CATATAJAR_LOGO_SRC}
              alt="Logo CatatAjar"
              draggable={false}
              className="relative z-10 h-full w-full object-contain mix-blend-multiply splash-logo-float"
            />
            {/* Diagonal light sheen sweep */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -inset-y-6 -left-16 z-20 w-12 rotate-[24deg] bg-gradient-to-r from-transparent via-[#EBF2FB]/85 to-transparent splash-shimmer"
            />
          </div>
        </div>

        {/* Brand Wordmark Reveal */}
        <div className="mt-5 overflow-hidden text-center">
          <h1 className="text-[34px] sm:text-[40px] font-bold tracking-[-0.03em] leading-none text-[#F0F6FF] splash-wordmark-rise">
            <span>Catat</span>
            <span className="bg-gradient-to-r from-[#60A5FA] via-[#93C5FD] to-[#FCD34D] bg-clip-text text-transparent">
              Ajar
            </span>
          </h1>
        </div>

        {/* Tagline Reveal */}
        <p className="mt-2.5 text-center text-xs sm:text-[13px] font-medium tracking-[0.14em] uppercase text-[#B4CAE6] splash-tagline-rise">
          Administrasi Guru Mata Pelajaran
        </p>

        {/* Sleek Progress Track */}
        <div className="mt-7 w-56 sm:w-64 overflow-hidden rounded-full bg-[#1C406E]/80 h-[3px] splash-bar-reveal">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#3B82F6] via-[#60A5FA] to-[#F59E0B] splash-progress-fill"
            style={
              reducedMotion
                ? { width: '100%' }
                : undefined
            }
          />
        </div>

        {/* Live Session Status */}
        <p className="mt-3 text-center text-[11px] sm:text-xs font-medium text-[#A9C2E2] splash-status-fade min-h-[18px]">
          {statusText}
        </p>
      </div>

      {/* Subtle Bottom Skip Hint */}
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
