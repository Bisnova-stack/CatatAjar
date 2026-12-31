import React, { useState } from 'react';
import { CalendarX2, LogOut, Mail, RefreshCw, ShieldAlert } from 'lucide-react';
import { SessionBundle } from '../services/tursoSyncClient';
import { BrandLogo } from './ui/BrandLogo';
import { Button } from './ui/primitives';

interface ExpiredAccountModalProps {
  session: SessionBundle;
  onRefreshStatus: () => Promise<boolean>;
  onLogout: () => void;
}

function formatExpiryDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

/**
 * Modal pengunci non-dismissible ketika masa aktif akun guru telah berakhir
 * (status !== 'active' atau validUntil sudah lewat).
 */
export const ExpiredAccountModal: React.FC<ExpiredAccountModalProps> = ({
  session,
  onRefreshStatus,
  onLogout,
}) => {
  const [checking, setChecking] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleCheck = async () => {
    setChecking(true);
    setFeedback(null);
    const unlocked = await onRefreshStatus();
    setChecking(false);
    if (!unlocked) {
      setFeedback('Masa aktif akun Anda masih tercatat berakhir. Silakan hubungi administrator untuk perpanjangan.');
    }
  };

  const planLabel = (session.subscription.plan || 'trial').toUpperCase();
  const isPastDue = session.subscription.status === 'past_due';

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="expired-modal-title"
      aria-describedby="expired-modal-desc"
    >
      {/* Scrim pengunci penuh — tidak dapat ditutup dengan klik luar */}
      <div className="fixed inset-0 bg-[#0F2440]/75 backdrop-blur-sm" aria-hidden="true" />

      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-[#EEA4A0] bg-[#F2F6FC] shadow-2xl">
        {/* Header Navy dengan aksen peringatan */}
        <div className="bg-[#0F294A] px-6 py-5 text-[#F0F6FF]">
          <div className="flex items-center gap-3.5">
            <BrandLogo size="md" tone="onDark" />
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#FCA5A5]">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                <span>Akses Sementara Terkunci</span>
              </div>
              <h2 id="expired-modal-title" className="text-lg font-bold leading-snug text-[#F0F6FF]">
                {isPastDue ? 'Tagihan Akun Tertunda' : 'Masa Aktif Akun Telah Berakhir'}
              </h2>
            </div>
          </div>
        </div>

        {/* Isi pesan formal */}
        <div className="px-6 py-5 space-y-4">
          <p id="expired-modal-desc" className="text-sm leading-relaxed text-[#243D5C]">
            Mohon maaf, masa aktif berlangganan akun CatatAjar Anda saat ini telah berakhir. Untuk dapat kembali
            mengakses Dashboard dan melakukan sinkronisasi data pembelajaran, silakan lakukan perpanjangan masa aktif
            akun Anda terlebih dahulu.
          </p>

          <div className="rounded-xl border border-[#BFD2EA] bg-[#E6EEF8] px-4 py-3 text-xs text-[#243D5C] space-y-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <Mail className="h-3.5 w-3.5 text-[#1D4ED8] shrink-0" />
              <span className="truncate font-semibold text-[#0F2440]">{session.user.email}</span>
            </div>
            <div className="flex items-center gap-2">
              <CalendarX2 className="h-3.5 w-3.5 text-[#B91C1C] shrink-0" />
              <span>
                Paket terakhir: <strong>{planLabel}</strong> · Berakhir:{' '}
                <strong className="tabular-nums">{formatExpiryDate(session.subscription.validUntil)}</strong>
              </span>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-[#4F6A8C]">
            Seluruh data kelas, siswa, presensi, jurnal mengajar, dan perangkat ajar Anda tetap tersimpan dengan aman
            dan akan langsung dapat diakses kembali setelah masa aktif diperpanjang.
          </p>

          {feedback ? (
            <div className="rounded-lg border border-[#F2CA7E] bg-[#FDECC8] px-3.5 py-2.5 text-xs font-medium text-[#8A4B08]">
              {feedback}
            </div>
          ) : null}
        </div>

        {/* Footer aksi */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-end gap-2 border-t border-[#BFD2EA] bg-[#DCE7F5] px-6 py-4">
          <Button size="sm" variant="secondary" onClick={onLogout}>
            <LogOut className="h-3.5 w-3.5" />
            <span>Keluar Akun</span>
          </Button>
          <Button size="sm" variant="primary" onClick={() => void handleCheck()} disabled={checking}>
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? 'Memeriksa...' : 'Periksa Status Akun'}</span>
          </Button>
        </div>
      </div>
    </div>
  );
};
