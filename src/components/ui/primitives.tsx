import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, MoreHorizontal, Trash2, X } from 'lucide-react';

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'ai' | 'excel' | 'pdf';
  size?: 'sm' | 'md';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  size = 'md',
  className,
  type = 'button',
  ...props
}) => {
  const base =
    'inline-flex items-center justify-center gap-1.5 font-medium rounded-lg whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed';
  const sizes = {
    sm: 'text-xs px-3 py-1.5 min-h-[34px]',
    md: 'text-sm px-4 py-2 min-h-[40px]',
  };
  const variants = {
    primary: 'bg-[#1D4ED8] text-[#F0F6FF] hover:bg-[#1E40AF] shadow-xs',
    secondary: 'bg-[#E4EDF9] text-[#0F2440] border border-[#94B2D8] hover:bg-[#D5E3F6] hover:border-[#6E92BE]',
    ghost: 'bg-transparent text-[#334E6F] hover:bg-[#D6E4F7] hover:text-[#0F2440]',
    danger: 'bg-[#FADAD8]/75 text-[#8B1E1E] border border-[#EEA4A0] hover:bg-[#FADAD8]',
    ai: 'bg-[#FDECC8] text-[#8A4B08] border border-[#EAB85D] hover:bg-[#FCE0A6]',
    excel: 'bg-[#F2F6FC] text-[#0E5A36] border border-[#86D9B1] hover:bg-[#D1F2E1]',
    pdf: 'bg-[#F2F6FC] text-[#8B1E1E] border border-[#EEA4A0] hover:bg-[#FADAD8]',
  };
  return <button type={type} className={cn(base, sizes[size], variants[variant], className)} {...props} />;
};

export type BadgeTone = 'emerald' | 'amber' | 'rose' | 'blue' | 'slate';

export const StatusBadge: React.FC<{
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}> = ({ tone = 'slate', children, className }) => {
  const tones: Record<BadgeTone, string> = {
    emerald: 'bg-[#D1F2E1] text-[#0E5A36] border-[#86D9B1]',
    amber: 'bg-[#FDECC8] text-[#8A4B08] border-[#F2CA7E]',
    rose: 'bg-[#FADAD8] text-[#8B1E1E] border-[#EEA4A0]',
    blue: 'bg-[#D5E5FA] text-[#133C8A] border-[#93B8EA]',
    slate: 'bg-[#DCE7F5] text-[#334E6F] border-[#B2C8E4]',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0 tabular-nums',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
};

export const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className, ...props }) => (
  <div
    className={cn('rounded-xl border border-[#BFD2EA] bg-[#F2F6FC] shadow-[0_1px_2px_rgba(15,41,74,0.05)]', className)}
    {...props}
  />
);

export const Input: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = ({ className, ...props }) => (
  <input
    className={cn(
      'w-full rounded-lg border border-[#94B2D8] bg-[#EBF2FB] px-3 py-2 text-sm text-[#0F2440] placeholder:text-[#647E9E] min-h-[40px] hover:border-[#6E92BE] focus:border-[#1D4ED8] focus:bg-[#F5F9FF] focus:ring-2 focus:ring-[#1D4ED8]/20 focus:outline-none disabled:bg-[#DCE7F5] disabled:text-[#4F6A8C] disabled:border-[#B2C8E4]',
      className,
    )}
    {...props}
  />
);

export const Select: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({ className, children, ...props }) => (
  <select
    className={cn(
      'w-full rounded-lg border border-[#94B2D8] bg-[#EBF2FB] px-3 py-2 text-sm text-[#0F2440] min-h-[40px] hover:border-[#6E92BE] focus:border-[#1D4ED8] focus:bg-[#F5F9FF] focus:ring-2 focus:ring-[#1D4ED8]/20 focus:outline-none disabled:bg-[#DCE7F5] disabled:text-[#4F6A8C]',
      className,
    )}
    {...props}
  >
    {children}
  </select>
);

export const Textarea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement>> = ({ className, ...props }) => (
  <textarea
    className={cn(
      'w-full rounded-lg border border-[#94B2D8] bg-[#EBF2FB] px-3 py-2 text-sm text-[#0F2440] placeholder:text-[#647E9E] hover:border-[#6E92BE] focus:border-[#1D4ED8] focus:bg-[#F5F9FF] focus:ring-2 focus:ring-[#1D4ED8]/20 focus:outline-none leading-relaxed',
      className,
    )}
    {...props}
  />
);

export const Field: React.FC<{
  label: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}> = ({ label, hint, required, children, className }) => (
  <label className={cn('block space-y-1.5', className)}>
    <span className="flex items-center justify-between text-xs font-medium text-[#243D5C]">
      <span>
        {label}
        {required ? <span className="text-[#B91C1C] ml-0.5">*</span> : null}
      </span>
      {hint ? <span className="font-normal text-[#4F6A8C]">{hint}</span> : null}
    </span>
    {children}
  </label>
);

export interface TabItem {
  id: string;
  label: string;
  count?: number;
  icon?: React.FC<{ className?: string }>;
}

export const SegmentedTabs: React.FC<{
  tabs: TabItem[];
  active: string;
  onChange: (id: string) => void;
  className?: string;
}> = ({ tabs, active, onChange, className }) => {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const idx = tabs.findIndex((t) => t.id === active);
    if (idx === -1 || tabs.length === 0) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      onChange(tabs[(idx + 1) % tabs.length].id);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onChange(tabs[(idx - 1 + tabs.length) % tabs.length].id);
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(tabs[0].id);
    } else if (e.key === 'End') {
      e.preventDefault();
      onChange(tabs[tabs.length - 1].id);
    }
  };

  return (
    <div
      role="tablist"
      onKeyDown={handleKeyDown}
      className={cn(
        'inline-flex items-center gap-1 rounded-lg border border-[#B2C8E4] bg-[#D3E1F4] p-1 overflow-x-auto max-w-full no-scrollbar',
        className,
      )}
    >
      {tabs.map((tab) => {
        const isActive = tab.id === active;
        const Icon = tab.icon;
        return (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange(tab.id)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[34px]',
              isActive
                ? 'bg-[#1D4ED8] text-[#F0F6FF] shadow-xs'
                : 'text-[#2C4768] hover:bg-[#E4EDF9] hover:text-[#0F2440]',
            )}
          >
            {Icon ? <Icon className={cn('h-3.5 w-3.5 shrink-0', isActive ? 'text-[#FDE68A]' : 'text-[#3B5980]')} /> : null}
            <span>{tab.label}</span>
            {typeof tab.count === 'number' ? (
              <span
                className={cn(
                  'inline-flex min-w-[20px] items-center justify-center rounded px-1.5 py-0.5 font-mono tabular-nums text-[11px] leading-none',
                  isActive ? 'bg-white/20 text-[#FDE68A]' : 'bg-[#E6EEF8] text-[#334E6F]',
                )}
              >
                {tab.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
};

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  icon: React.FC<{ className?: string }>;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}> = ({ title, subtitle, icon: Icon, meta, actions, className }) => (
  <div className={cn('ca-page-header flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between', className)}>
    <div className="ca-page-header-identity flex items-center gap-3 min-w-0">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F294A] text-[#FDE68A] shadow-xs">
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-bold tracking-tight text-[#0F2440] leading-tight">{title}</h1>
          {meta}
        </div>
        {subtitle ? <p className="mt-0.5 text-xs text-[#4F6A8C] leading-snug line-clamp-1">{subtitle}</p> : null}
      </div>
    </div>
    {actions ? <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div> : null}
  </div>
);

export type KpiTone = 'blue' | 'emerald' | 'amber' | 'slate';

export interface KpiStatItem {
  id: string;
  label: string;
  value: React.ReactNode;
  sublabel?: string;
  icon: React.FC<{ className?: string }>;
  tone?: KpiTone;
  onClick?: () => void;
}

const KPI_ICON_TONES: Record<KpiTone, string> = {
  blue: 'bg-[#D5E5FA] text-[#1D4ED8] border-[#93B8EA]',
  emerald: 'bg-[#D1F2E1] text-[#0E5A36] border-[#86D9B1]',
  amber: 'bg-[#FDECC8] text-[#8A4B08] border-[#F2CA7E]',
  slate: 'bg-[#DCE7F5] text-[#334E6F] border-[#B2C8E4]',
};

export const KpiStrip: React.FC<{ items: KpiStatItem[]; className?: string }> = ({ items, className }) => (
  <section
    aria-label="Ringkasan statistik"
    className={cn('grid grid-cols-2 gap-2.5 lg:grid-cols-4 md:gap-3', className)}
  >
    {items.map((item) => {
      const Icon = item.icon;
      const toneCls = KPI_ICON_TONES[item.tone || 'blue'];
      const content = (
        <>
          <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border', toneCls)}>
            <Icon className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold text-[#4F6A8C] leading-tight truncate">{item.label}</p>
            <div className="mt-0.5 text-xl font-bold tracking-tight text-[#0F2440] tabular-nums leading-tight">
              {item.value}
            </div>
            {item.sublabel ? (
              <p className="mt-0.5 hidden sm:block text-[11px] text-[#4F6A8C] truncate tabular-nums">
                {item.sublabel}
              </p>
            ) : null}
          </div>
        </>
      );
      const baseCls =
        'flex items-center gap-3 rounded-xl border border-[#BFD2EA] bg-[#F2F6FC] px-3.5 py-2.5 text-left shadow-[0_1px_2px_rgba(15,41,74,0.04)]';

      if (item.onClick) {
        return (
          <button
            key={item.id}
            type="button"
            onClick={item.onClick}
            className={cn(baseCls, 'hover:border-[#6E92BE] hover:bg-[#EBF2FB] active:scale-[0.99]')}
          >
            {content}
          </button>
        );
      }
      return (
        <div key={item.id} className={baseCls}>
          {content}
        </div>
      );
    })}
  </section>
);

export const Drawer: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  widthClass?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, widthClass = 'max-w-xl', footer, children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className={cn(
          'relative z-10 flex w-full flex-col bg-white md:bg-[#F2F6FC] shadow-2xl',
          'max-h-[92dvh] rounded-t-3xl border-t border-slate-200',
          'md:h-full md:max-h-none md:rounded-none md:border-t-0 md:border-l md:border-[#94B2D8]',
          widthClass,
        )}
      >
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2.5 pb-1 md:hidden" aria-hidden="true">
          <span className="h-1.5 w-10 rounded-full bg-slate-300" />
        </div>
        <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 md:border-[#BFD2EA] bg-white md:bg-[#DCE7F5] px-4 py-3 md:px-6 md:py-4 rounded-t-3xl md:rounded-none">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 md:text-[#0F2440] truncate">{title}</h2>
            {subtitle ? <p className="text-xs text-slate-500 md:text-[#4F6A8C] mt-0.5 line-clamp-2 md:line-clamp-none">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 md:text-[#334E6F] md:hover:bg-[#CFDFF3] md:hover:text-[#0F2440] -mr-1"
          >
            <X className="h-5 w-5 md:h-4 md:w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4 md:px-6 md:py-5">{children}</div>
        {footer ? (
          <div className="flex items-center justify-end gap-2 border-t border-slate-200/80 md:border-[#BFD2EA] bg-slate-50 md:bg-[#DCE7F5] px-4 py-3 pb-safe md:px-6 md:py-3.5">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
};

export const ActionMenu: React.FC<{
  items: Array<{ label: string; onClick: () => void; danger?: boolean; disabled?: boolean }>;
  label?: string;
  compact?: boolean;
}> = ({ items, label = 'Aksi lainnya', compact = false }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative inline-flex">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={label}
        aria-expanded={open}
        className={cn(
          'inline-flex items-center justify-center rounded-lg text-[#334E6F] hover:bg-[#D6E4F7] hover:text-[#0F2440]',
          compact ? 'h-8 w-8 border border-[#B2C8E4] bg-[#EBF2FB]' : 'h-10 w-10 border border-[#94B2D8] bg-[#E4EDF9] hover:bg-[#D5E3F6]',
        )}
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>
      {open ? (
        <div className="absolute right-0 top-full mt-1.5 w-52 rounded-lg border border-[#94B2D8] bg-[#F2F6FC] py-1 shadow-lg z-30">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              disabled={item.disabled}
              onClick={() => {
                setOpen(false);
                item.onClick();
              }}
              className={cn(
                'flex w-full items-center px-3.5 py-2 text-left text-xs font-medium disabled:opacity-50',
                item.danger ? 'text-[#8B1E1E] hover:bg-[#FADAD8]' : 'text-[#243D5C] hover:bg-[#DCE7F5]',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
};

export const Accordion: React.FC<{
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}> = ({ title, subtitle, defaultOpen = false, children }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-t border-[#BFD2EA] pt-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between text-left py-1.5 rounded-md hover:bg-[#E4EDF9]/70 px-2 -mx-2"
      >
        <div>
          <span className="text-sm font-semibold text-[#0F2440]">{title}</span>
          {subtitle ? <span className="ml-2 text-xs text-[#4F6A8C]">{subtitle}</span> : null}
        </div>
        <ChevronDown className={cn('h-4 w-4 text-[#4F6A8C]', open && 'rotate-180')} />
      </button>
      {open ? <div className="pt-3">{children}</div> : null}
    </div>
  );
};

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ icon, title, description, actionLabel, onAction }) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#94B2D8] bg-[#EDF3FB] px-6 py-12 text-center">
    <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg bg-[#D5E5FA] text-[#1D4ED8] border border-[#93B8EA]">
      {icon}
    </div>
    <h3 className="text-sm font-semibold text-[#0F2440]">{title}</h3>
    <p className="mt-1 max-w-sm text-sm text-[#4F6A8C] leading-relaxed">{description}</p>
    {actionLabel && onAction ? (
      <div className="mt-4">
        <Button variant="primary" size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      </div>
    ) : null}
  </div>
);

export const ConfirmBar: React.FC<{
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({
  title = 'Konfirmasi Hapus',
  message,
  confirmLabel = 'Hapus',
  cancelLabel = 'Batal',
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      aria-describedby="confirm-modal-desc"
    >
      <div
        className="fixed inset-0 bg-[#0F2440]/45 backdrop-blur-[1px]"
        onClick={onCancel}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-md rounded-xl border border-[#94B2D8] bg-[#F2F6FC] shadow-2xl overflow-hidden">
        <div className="flex items-start gap-3.5 px-6 pt-5 pb-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#FADAD8] text-[#8B1E1E] border border-[#EEA4A0]">
            <Trash2 className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 id="confirm-modal-title" className="text-base font-semibold text-[#0F2440] leading-snug">
              {title}
            </h3>
            <p id="confirm-modal-desc" className="mt-1.5 text-sm text-[#334E6F] leading-relaxed">
              {message}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Tutup dialog"
            className="rounded-lg p-1.5 text-[#4F6A8C] hover:bg-[#DCE7F5] hover:text-[#0F2440] -mr-1.5 -mt-1"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-[#BFD2EA] bg-[#DCE7F5] px-6 py-3.5">
          <Button size="sm" variant="secondary" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <button
            type="button"
            onClick={onConfirm}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#B91C1C] px-3.5 py-1.5 min-h-[36px] text-xs font-medium text-[#FEF2F2] hover:bg-[#991B1B] whitespace-nowrap shrink-0"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
