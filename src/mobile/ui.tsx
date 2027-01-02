import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { cn } from '../components/ui/primitives';

export const mCardCls =
  'rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.025)]';

export const mInputCls =
  'm-compact-input w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-[12.5px] text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/5';

export const mSelectCls =
  'm-compact-input w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-[12.5px] text-slate-900 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/5';

export const mTextareaCls =
  'm-compact-input w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[12.5px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/5';

export const mLabelCls = 'block text-[11px] font-medium text-slate-600 mb-1';

export const mBtnPrimaryCls =
  'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 text-[12px] font-medium text-white active:scale-[0.98] transition-all hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0';

export const mBtnSecondaryCls =
  'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-[12px] font-medium text-slate-700 active:scale-[0.98] transition-all hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0';

export const mBtnDangerCls =
  'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3 text-[12px] font-medium text-white active:scale-[0.98] transition-all hover:bg-red-700 disabled:opacity-50 whitespace-nowrap shrink-0';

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
        className="fixed inset-0 bg-slate-950/35 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 flex w-full max-h-[86dvh] flex-col rounded-t-2xl border-t border-slate-200 bg-white shadow-xl">
        <div className="flex justify-center pt-2 pb-1 shrink-0">
          <div className="h-1 w-9 rounded-full bg-slate-200" />
        </div>
        <div className="flex items-start justify-between gap-2 border-b border-slate-100 px-3.5 pb-2.5 shrink-0">
          <div className="min-w-0">
            <h2 className="text-[13.5px] font-semibold text-slate-900 truncate">{title}</h2>
            {subtitle ? (
              <p className="mt-0.5 text-[11px] text-slate-500 truncate">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-3.5 py-3">{children}</div>
        {footer ? (
          <div className="border-t border-slate-100 bg-white px-3.5 py-2.5 pb-safe shrink-0">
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
  onConfirm: () => void;
  onCancel: () => void;
}

export const MobileConfirm: React.FC<MobileConfirmProps> = ({
  open,
  title,
  message,
  confirmLabel = 'Hapus',
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="fixed inset-0 bg-slate-950/35" onClick={onCancel} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-[300px] rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl">
        <h3 className="text-[13.5px] font-semibold text-slate-900">{title}</h3>
        <p className="mt-1 text-[12px] leading-relaxed text-slate-600">{message}</p>
        <div className="mt-3.5 flex items-center justify-end gap-2">
          <button type="button" onClick={onCancel} className={mBtnSecondaryCls}>
            Batal
          </button>
          <button type="button" onClick={onConfirm} className={mBtnDangerCls}>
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
      className={cn(
        'flex items-center gap-0.5 rounded-lg bg-slate-100/90 p-0.5 border border-slate-200/70',
        className,
      )}
    >
      {items.map((item) => {
        const isActive = item.id === active;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            className={cn(
              'flex-1 h-7 rounded-md px-2 text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-1',
              isActive
                ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                : 'text-slate-600 hover:text-slate-900',
            )}
          >
            <span>{item.label}</span>
            {typeof item.count === 'number' ? (
              <span
                className={cn(
                  'tabular-nums text-[10px]',
                  isActive ? 'text-slate-500' : 'text-slate-400',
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
  <div className="rounded-xl border border-dashed border-slate-200 bg-white px-4 py-6 text-center">
    <p className="text-[12.5px] font-medium text-slate-800">{title}</p>
    {description ? <p className="mt-1 text-[11px] text-slate-500 leading-relaxed">{description}</p> : null}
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
      'flex h-8.5 w-full items-center justify-between gap-2 rounded-lg border border-slate-200/90 bg-white px-2.5 text-left text-[12px] font-medium text-slate-800 active:bg-slate-50',
      className,
    )}
  >
    <span className="flex min-w-0 items-center gap-1.5">
      {icon}
      <span className="truncate">{label}</span>
    </span>
    {rightSlot}
  </button>
);
