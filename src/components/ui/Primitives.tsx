import React, { useEffect, useRef } from 'react';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  FileText,
  Upload,
  X,
  ChevronLeft,
  ChevronRight,
  Lock,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AnimatedCounter } from '../motion/MotionPrimitives';
import {
  buttonTapTransition,
  modalBackdropVariants,
  modalPanelVariants,
  MOTION_DURATIONS,
  MOTION_EASINGS,
  staggerGroupVariants,
  staggerItemVariants,
  VIEWPORT_ONCE,
} from '../../lib/motion';

export function formatDateId(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatDateTimeId(value: string | null | undefined): string {
  if (!value) return '—';
  const normalized = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const STATUS_META: Record<
  string,
  { label: string; colorClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  active: { label: 'Aktif', colorClass: 'text-emerald-700', Icon: CheckCircle2 },
  inactive: { label: 'Nonaktif', colorClass: 'text-[#64748B]', Icon: XCircle },
  draft: { label: 'Draf', colorClass: 'text-[#5A6B82]', Icon: FileText },
  scheduled: { label: 'Terjadwal', colorClass: 'text-[#B57B00]', Icon: Clock },
  open: { label: 'Dibuka', colorClass: 'text-emerald-700', Icon: CheckCircle2 },
  closed: { label: 'Ditutup', colorClass: 'text-[#5A6B82]', Icon: Lock },
  pending: { label: 'Belum Diunggah', colorClass: 'text-[#64748B]', Icon: Clock },
  uploaded: { label: 'Terunggah', colorClass: 'text-[#1D63B8]', Icon: Upload },
  submitted: { label: 'Terkirim', colorClass: 'text-[#1D63B8]', Icon: CheckCircle2 },
  under_review: { label: 'Sedang Ditinjau', colorClass: 'text-[#133C6D]', Icon: Clock },
  revision_required: { label: 'Perlu Revisi', colorClass: 'text-[#B57B00]', Icon: AlertTriangle },
  approved: { label: 'Disetujui', colorClass: 'text-emerald-700', Icon: CheckCircle2 },
  rejected: { label: 'Ditolak', colorClass: 'text-red-700', Icon: XCircle },
  reopened: { label: 'Dibuka Kembali', colorClass: 'text-[#B57B00]', Icon: AlertTriangle },
};

/**
 * Accessible status indicator — conveys meaning with icon + explicit text label
 * and smooth subtle transition when status state updates.
 */
export function StatusBadge({ status }: { status: string }) {
  const prefersReduced = useReducedMotion();
  const meta = STATUS_META[status] || {
    label: status,
    colorClass: 'text-[#5A6B82]',
    Icon: FileText,
  };
  const Icon = meta.Icon;
  return (
    <motion.span
      key={status}
      initial={prefersReduced ? false : { opacity: 0.4, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: MOTION_DURATIONS.hover, ease: MOTION_EASINGS.out }}
      className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${meta.colorClass}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </motion.span>
  );
}

/**
 * Clean Komdigi ice-blue monogram for Media Partners.
 */
export function MediaMonogram({
  monogram,
  size = 'md',
}: {
  monogram: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dims =
    size === 'sm'
      ? 'w-9 h-9 text-xs'
      : size === 'lg'
        ? 'w-14 h-14 text-lg'
        : 'w-11 h-11 text-sm';

  return (
    <div
      aria-hidden="true"
      className={`${dims} shrink-0 rounded-lg border border-[#D4E0EE] bg-[#EFF4FA] text-[#0B2545] font-bold font-mono flex items-center justify-center tracking-tight`}
    >
      {(monogram || 'MP').slice(0, 2).toUpperCase()}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-6 border-b border-[#E2E8F0]">
      <div className="min-w-0">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[#0F1E33]">
          {title}
        </h1>
        {description && (
          <p className="mt-2 text-sm text-[#5A6B82] max-w-2xl leading-relaxed">{description}</p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  );
}

export function StatStrip({
  items,
}: {
  items: Array<{ label: string; value: string | number; detail?: string }>;
}) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#E2E8F0] bg-white rounded-xl shadow-[0_8px_26px_rgba(11,37,69,0.05)] divide-y sm:divide-y-0 sm:divide-x divide-[#E8EEF5] overflow-hidden">
      {items.map((item) => (
        <div
          key={item.label}
          className="px-5 py-4 transition-colors hover:bg-[#F6F9FD]"
        >
          <p className="text-[11px] font-bold tracking-[0.08em] uppercase text-[#133C6D]">
            {item.label}
          </p>
          <p className="mt-2 font-display text-3xl font-bold text-[#0F1E33] tabular-nums">
            {typeof item.value === 'number' ? (
              <AnimatedCounter value={item.value} />
            ) : (
              item.value
            )}
          </p>
          {item.detail && <p className="mt-1 text-xs text-[#5A6B82]">{item.detail}</p>}
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="border border-dashed border-[#CBD5E1] rounded-xl bg-white px-6 py-12 text-center">
      <p className="font-display text-lg font-bold text-[#0F1E33]">{title}</p>
      <p className="mt-1.5 text-sm text-[#5A6B82] max-w-md mx-auto leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Memuat data">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="h-12 w-full rounded-lg civic-shimmer" />
      ))}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const raf = window.requestAnimationFrame(() => closeBtnRef.current?.focus());

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
      window.cancelAnimationFrame(raf);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="modal-backdrop"
          variants={modalBackdropVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B2545]/55 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
        >
          <motion.div
            key="modal-panel"
            variants={modalPanelVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="w-full max-w-lg rounded-xl bg-white border border-[#E2E8F0] shadow-2xl max-h-[90vh] flex flex-col"
          >
            <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#E8EEF5]">
              <div>
                <h2 id="modal-title" className="font-display text-lg font-bold text-[#0F1E33]">
                  {title}
                </h2>
                {description && <p className="mt-1 text-xs text-[#5A6B82]">{description}</p>}
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                aria-label="Tutup jendela"
                className="text-[#5A6B82] hover:text-[#0F1E33] hover:bg-[#EFF4FA] p-1.5 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Konfirmasi',
  variant = 'primary',
  busy = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  variant?: 'primary' | 'danger';
  busy?: boolean;
}) {
  const prefersReduced = useReducedMotion();

  return (
    <Modal open={open} onClose={onClose} title={title}>
      <p className="text-sm text-[#5A6B82] leading-relaxed">{message}</p>
      <div className="mt-6 flex items-center justify-end gap-3">
        <motion.button
          type="button"
          onClick={onClose}
          disabled={busy}
          whileTap={prefersReduced ? undefined : { scale: 0.98 }}
          transition={buttonTapTransition}
          className="px-4 py-2 text-xs font-bold tracking-[0.1em] uppercase text-[#0B2545] border border-[#CBD5E1] rounded-md hover:bg-[#EFF4FA] whitespace-nowrap"
        >
          Batal
        </motion.button>
        <motion.button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          whileTap={prefersReduced ? undefined : { scale: 0.98 }}
          transition={buttonTapTransition}
          className={`px-5 py-2 text-xs font-bold tracking-[0.1em] uppercase text-white rounded-md whitespace-nowrap disabled:opacity-50 ${
            variant === 'danger'
              ? 'bg-red-700 hover:bg-red-800'
              : 'bg-[#0B2545] hover:bg-[#133C6D]'
          }`}
        >
          {busy ? 'Memproses...' : confirmLabel}
        </motion.button>
      </div>
    </Modal>
  );
}

export function Pagination({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <nav
      aria-label="Navigasi halaman"
      className="flex items-center justify-between pt-5 mt-5 border-t border-[#E2E8F0]"
    >
      <p className="text-xs text-[#5A6B82] font-mono tabular-nums">
        Halaman {page} dari {totalPages}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 px-4 py-2 text-xs font-bold tracking-[0.08em] uppercase text-[#0B2545] bg-white border border-[#CBD5E1] rounded-md hover:bg-[#EFF4FA] active:scale-[0.98] disabled:opacity-40 whitespace-nowrap"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Sebelumnya
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 px-4 py-2 text-xs font-bold tracking-[0.08em] uppercase text-[#0B2545] bg-white border border-[#CBD5E1] rounded-md hover:bg-[#EFF4FA] active:scale-[0.98] disabled:opacity-40 whitespace-nowrap"
        >
          Berikutnya
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </nav>
  );
}

export function Timeline({
  entries,
}: {
  entries: Array<{
    id: string | number;
    title: string;
    subtitle?: string;
    timestamp: string;
    notes?: string | null;
    status?: string;
  }>;
}) {
  const prefersReduced = useReducedMotion();

  if (entries.length === 0) {
    return <p className="text-sm text-[#5A6B82] py-4">Belum ada riwayat catatan.</p>;
  }

  return (
    <motion.ol
      variants={prefersReduced ? undefined : staggerGroupVariants}
      initial={prefersReduced ? false : 'hidden'}
      whileInView={prefersReduced ? undefined : 'visible'}
      viewport={VIEWPORT_ONCE}
      className="divide-y divide-[#E8EEF5] border border-[#E2E8F0] rounded-xl bg-white overflow-hidden"
    >
      {entries.map((entry) => (
        <motion.li
          key={entry.id}
          variants={prefersReduced ? undefined : staggerItemVariants}
          className="px-5 py-4 hover:bg-[#F6F9FD] transition-colors"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-sm font-semibold text-[#0F1E33]">{entry.title}</span>
              {entry.status && <StatusBadge status={entry.status} />}
            </div>
            <time className="text-xs text-[#5A6B82] font-mono tabular-nums">
              {formatDateTimeId(entry.timestamp)}
            </time>
          </div>
          {entry.subtitle && <p className="mt-1 text-xs text-[#5A6B82]">{entry.subtitle}</p>}
          {entry.notes && (
            <p className="mt-2 text-sm text-[#334155] leading-relaxed">{entry.notes}</p>
          )}
        </motion.li>
      ))}
    </motion.ol>
  );
}
