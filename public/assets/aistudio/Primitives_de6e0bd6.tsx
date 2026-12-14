import React, { useEffect, useId } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent';
  size?: 'sm' | 'md';
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...props
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium rounded-lg transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-app)] disabled:opacity-45 disabled:pointer-events-none whitespace-nowrap shrink-0 cursor-pointer';
  const sizes = {
    sm: 'h-8 px-3 text-xs',
    md: 'h-9 px-4 text-sm',
  };
  const variants = {
    primary:
      'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]',
    accent:
      'bg-[var(--accent-primary)] text-white dark:text-[#111214] hover:opacity-90',
    secondary:
      'bg-[var(--surface-secondary)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] hover:border-[var(--border-strong)]',
    ghost:
      'bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]',
    danger:
      'bg-[var(--semantic-danger-soft)] text-[var(--semantic-danger)] border border-[var(--semantic-danger)]/25 hover:bg-[var(--semantic-danger)] hover:text-white',
  };

  return (
    <button
      type={type}
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

interface SurfaceProps {
  children: React.ReactNode;
  className?: string;
  subtle?: boolean;
}

export function Surface({ children, className = '', subtle = false }: SurfaceProps) {
  return (
    <div
      className={`rounded-xl border border-[var(--border-subtle)] ${
        subtle ? 'bg-[var(--surface-secondary)]/70' : 'bg-[var(--surface-primary)]/75 shadow-sm'
      } ${className}`}
    >
      {children}
    </div>
  );
}

interface SegmentedOption<T extends string> {
  id: T;
  label: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className = '',
}: {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  const pillId = useId();
  return (
    <div
      className={`inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--surface-secondary)] border border-[var(--border-subtle)] overflow-x-auto max-w-full ${className}`}
      role="tablist"
    >
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            className={`relative px-3 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] ${
              active
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {active && (
              <motion.span
                layoutId={pillId}
                className="absolute inset-0 rounded-md bg-[var(--surface-elevated)] shadow-xs"
                transition={{ type: 'spring', stiffness: 500, damping: 40 }}
              />
            )}
            <span className="relative">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export function ModalDialog({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidthClass = 'max-w-lg',
}: ModalDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ scale: 0.96, y: 12 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.97, y: 8 }}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        className={`w-full ${maxWidthClass} max-h-[90vh] overflow-y-auto rounded-2xl glass-strong border shadow-2xl`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[var(--border-subtle)]">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </motion.div>
    </motion.div>
      )}
    </AnimatePresence>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <ModalDialog open={open} onClose={onCancel} title={title} maxWidthClass="max-w-md">
      <p className="text-sm text-[var(--text-secondary)] leading-relaxed mb-6">
        {description}
      </p>
      <div className="flex items-center justify-end gap-3">
        <Button variant="secondary" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button variant="danger" onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </ModalDialog>
  );
}

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ title, description, actionLabel, onAction }: EmptyStateProps) {
  return (
    <div className="py-12 px-6 text-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-primary)]/50">
      <p className="font-display text-sm font-semibold text-[var(--text-primary)]">
        {title}
      </p>
      <p className="mt-1.5 text-sm text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
        {description}
      </p>
      {actionLabel && onAction && (
        <div className="mt-5">
          <Button variant="primary" size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

export function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 pb-5 border-b border-[var(--border-subtle)]">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-sm text-[var(--text-secondary)] max-w-2xl leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2 shrink-0">{action}</div>}
    </div>
  );
}

export function FieldLabel({
  htmlFor,
  children,
}: {
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
    >
      {children}
    </label>
  );
}

export const inputClassName =
  'w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-secondary)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:outline-none focus:bg-[var(--surface-elevated)] focus:border-[var(--accent-primary)] focus:ring-2 focus:ring-[var(--accent-soft)]';

export function ActivityBarChart({
  data,
  legendLearning = 'Learning minutes',
  legendFocus = 'Focus minutes',
  legendBottom = 'Bottom row: tasks completed',
}: {
  data: Array<{ label: string; tasksCompleted: number; learningMinutes: number; focusMinutes: number }>;
  legendLearning?: string;
  legendFocus?: string;
  legendBottom?: string;
}) {
  const maxMinutes = Math.max(
    60,
    ...data.map((d) => d.learningMinutes + d.focusMinutes)
  );

  return (
    <div className="w-full">
      <div className="flex items-end justify-between gap-2 h-44 pt-4">
        {data.map((item) => {
          const totalMin = item.learningMinutes + item.focusMinutes;
          const learnHeight = Math.round((item.learningMinutes / maxMinutes) * 100);
          const focusHeight = Math.round((item.focusMinutes / maxMinutes) * 100);

          return (
            <div key={item.label} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
              <span className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
                {totalMin > 0 ? `${totalMin}m` : '0'}
              </span>
              <div className="w-full max-w-[34px] h-28 bg-[var(--surface-secondary)] rounded-md flex flex-col justify-end overflow-hidden">
                {focusHeight > 0 && (
                  <div
                    style={{ height: `${focusHeight}%` }}
                    className="w-full bg-[var(--semantic-success)]"
                    title={`Focus: ${item.focusMinutes}m`}
                  />
                )}
                {learnHeight > 0 && (
                  <div
                    style={{ height: `${learnHeight}%` }}
                    className="w-full bg-[var(--accent-primary)]"
                    title={`Learning: ${item.learningMinutes}m`}
                  />
                )}
              </div>
              <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                {item.label}
              </span>
              <span className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
                {item.tasksCompleted}t
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-5 text-xs text-[var(--text-secondary)]">
        <span className="inline-flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-xs bg-[var(--accent-primary)]" />
          {legendLearning}
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-xs bg-[var(--semantic-success)]" />
          {legendFocus}
        </span>
        <span>{legendBottom}</span>
      </div>
    </div>
  );
}
