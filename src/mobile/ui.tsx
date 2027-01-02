import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { cn } from '../components/ui/primitives';

export const mCardCls =
  'rounded-xl border border-[#BFD2EA] bg-[#F2F6FC] shadow-[0_1px_2px_rgba(15,41,74,0.04)]';

export const mInputCls =
  'w-full h-10 rounded-lg border border-[#BFD2EA] bg-[#EBF2FB] px-3 text-[16px] text-[#0F2440] placeholder:text-[#6C88AA] focus:border-[#1D4ED8] focus:bg-[#F7FAFF] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15';

export const mSelectCls =
  'w-full h-10 rounded-lg border border-[#BFD2EA] bg-[#EBF2FB] px-2.5 text-[16px] text-[#0F2440] focus:border-[#1D4ED8] focus:bg-[#F7FAFF] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15';

export const mTextareaCls =
  'w-full rounded-lg border border-[#BFD2EA] bg-[#EBF2FB] px-3 py-2 text-[16px] leading-relaxed text-[#0F2440] placeholder:text-[#6C88AA] focus:border-[#1D4ED8] focus:bg-[#F7FAFF] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15';

export const mLabelCls = 'block text-[11.5px] font-semibold text-[#334E6F] mb-1';

export const mBtnPrimaryCls =
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#0F294A] px-3.5 text-[12.5px] font-semibold text-[#F0F6FF] active:scale-[0.98] transition-all hover:bg-[#173A66] disabled:opacity-50 whitespace-nowrap shrink-0';

export const mBtnAccentCls =
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 text-[12.5px] font-semibold text-[#F0F6FF] active:scale-[0.98] transition-all hover:bg-[#1E40AF] disabled:opacity-50 whitespace-nowrap shrink-0';

export const mBtnSecondaryCls =
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#B2C8E4] bg-[#F2F6FC] px-3 text-[12.5px] font-semibold text-[#1E3A5F] active:scale-[0.98] transition-all hover:bg-[#E4EDF9] disabled:opacity-50 whitespace-nowrap shrink-0';

export const mBtnDangerCls =
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#C0392B] px-3.5 text-[12.5px] font-semibold text-white active:scale-[0.98] transition-all hover:bg-[#A93226] disabled:opacity-50 whitespace-nowrap shrink-0';

export const mIconBtnCls =
  'flex h-9 w-9 items-center justify-center rounded-lg text-[#4F6A8C] active:bg-[#DCE7F5] transition-colors shrink-0';

export const mIconDangerBtnCls =
  'flex h-9 w-9 items-center justify-center rounded-lg text-[#6C88AA] active:bg-[#FADAD8] active:text-[#8B1E1E] transition-colors shrink-0';

interface MobileSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export const MobileSheet: React.FC<MobileSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
}) => {
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center" role="dialog" aria-modal="true">
      <div
        className="fixed inset-0 bg-[#0F2440]/45 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 flex w-full max-h-[86dvh] flex-col rounded-t-2xl border-t border-[#94B2D8] bg-[#F2F6FC] shadow-2xl">
        <div className="flex justify-center pt-2 pb-1 shrink-0">
          <div className="h-1 w-10 rounded-full bg-[#B2C8E4]" />
        </div>
        <div className="flex items-start justify-between gap-2 border-b border-[#D3E1F4] px-4 pb-2.5 shrink-0">
          <div className="min-w-0">
            <h2 className="text-[14.5px] font-bold text-[#0F2440] truncate">{title}</h2>
            {subtitle ? (
              <p className="mt-0.5 text-[11.5px] text-[#4F6A8C] truncate">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#4F6A8C] hover:bg-[#DCE7F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-3">{children}</div>
        {footer ? (
          <div className="border-t border-[#D3E1F4] bg-[#F2F6FC] px-4 py-2.5 pb-safe shrink-0">
            {footer}
          </div>
        ) : (
          <div className="pb-safe shrink-0" />
        )}
      </div>
    </div>
  );
};

interface MobileConfirmProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}

export const MobileConfirm: React.FC<MobileConfirmProps> = ({
  open,
  title,
  message,
  confirmLabel = 'Hapus',
  cancelLabel = 'Batal',
  tone = 'danger',
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onCancel]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="fixed inset-0 bg-[#0F2440]/45" onClick={onCancel} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-[320px] rounded-xl border border-[#94B2D8] bg-[#F2F6FC] p-4 shadow-2xl">
        <h3 className="text-[14.5px] font-bold text-[#0F2440]">{title}</h3>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#334E6F]">{message}</p>
        <div className="mt-4 flex items-center justify-end gap-2">
          <button type="button" onClick={onCancel} className={mBtnSecondaryCls}>
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={tone === 'primary' ? mBtnPrimaryCls : mBtnDangerCls}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export interface SegmentedItem<T extends string> {
  id: T;
  label: string;
  count?: number;
}

export function MobileSegmented<T extends string>({
  items,
  active,
  onChange,
  className,
}: {
  items: SegmentedItem<T>[];
  active: T;
  onChange: (id: T) => void;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={cn(
        'flex items-center gap-1 rounded-lg bg-[#D3E1F4] p-1 border border-[#B2C8E4]',
        className,
      )}
    >
      {items.map((item) => {
        const isActive = item.id === active;
        return (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            onClick={() => onChange(item.id)}
            className={cn(
              'flex-1 h-8 rounded-md px-2 text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-1',
              isActive
                ? 'bg-[#1D4ED8] text-[#F0F6FF] shadow-xs'
                : 'text-[#2C4768] active:bg-[#E4EDF9]',
            )}
          >
            <span>{item.label}</span>
            {typeof item.count === 'number' ? (
              <span
                className={cn(
                  'tabular-nums text-[10.5px] leading-none rounded px-1 py-0.5',
                  isActive ? 'bg-white/20 text-[#FDE68A]' : 'bg-[#EBF2FB] text-[#4F6A8C]',
                )}
              >
                {item.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export const MobileEmpty: React.FC<{
  title: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="rounded-xl border border-dashed border-[#94B2D8] bg-[#F2F6FC] px-4 py-6 text-center">
    <p className="text-[13px] font-semibold text-[#0F2440]">{title}</p>
    {description ? <p className="mt-1 text-[11.5px] text-[#4F6A8C] leading-relaxed">{description}</p> : null}
    {action ? <div className="mt-3 flex justify-center">{action}</div> : null}
  </div>
);

export const MobileFilterTrigger: React.FC<{
  label: string;
  onClick: () => void;
  icon?: React.ReactNode;
  rightSlot?: React.ReactNode;
  className?: string;
}> = ({ label, onClick, icon, rightSlot, className }) => (
  <button
    type="button"
    onClick={onClick}
    className={cn(
      'flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-[#BFD2EA] bg-[#F2F6FC] px-3 text-left text-[12.5px] font-semibold text-[#0F2440] active:bg-[#E4EDF9]',
      className,
    )}
  >
    <span className="flex min-w-0 items-center gap-2">
      {icon}
      <span className="truncate">{label}</span>
    </span>
    {rightSlot}
  </button>
);
