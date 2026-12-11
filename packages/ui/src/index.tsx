import React from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// ==========================================
// 0. LtrText Component (Bidi Isolation)
// ==========================================
export interface LtrTextProps extends React.HTMLAttributes<HTMLElement> {
  children: React.ReactNode;
}

export const LtrText: React.FC<LtrTextProps> = ({ className, children, ...props }) => (
  <bdi
    dir="ltr"
    className={cn('inline-block font-mono [unicode-bidi:isolate]', className)}
    {...props}
  >
    {children}
  </bdi>
);

// ==========================================
// 1. Button Component
// ==========================================
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      isLoading = false,
      disabled,
      children,
      ...props
    },
    ref,
  ) => {
    const baseStyles =
      'inline-flex items-center justify-center font-medium rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer select-none';

    const variants = {
      primary:
        'bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-800 focus:ring-blue-500 shadow-sm',
      secondary:
        'bg-slate-100 text-slate-800 hover:bg-slate-200 active:bg-slate-300 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 focus:ring-slate-400',
      outline:
        'border border-slate-300 bg-transparent text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800/60 focus:ring-slate-400',
      ghost:
        'bg-transparent text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 focus:ring-slate-400',
      danger:
        'bg-rose-600 text-white hover:bg-rose-700 active:bg-rose-800 focus:ring-rose-500 shadow-sm',
      success:
        'bg-emerald-600 text-white hover:bg-emerald-700 active:bg-emerald-800 focus:ring-emerald-500 shadow-sm',
    };

    const sizes = {
      sm: 'text-xs px-2.5 py-1.5 gap-1.5',
      md: 'text-sm px-4 py-2 gap-2',
      lg: 'text-base px-6 py-2.5 gap-2.5',
    };

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(baseStyles, variants[variant], sizes[size], className)}
        {...props}
      >
        {isLoading && (
          <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
        )}
        {children}
      </button>
    );
  },
);
Button.displayName = 'Button';

// ==========================================
// 2. Badge Component
// ==========================================
export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';
}

export const Badge: React.FC<BadgeProps> = ({
  className,
  variant = 'default',
  children,
  ...props
}) => {
  const variants = {
    default:
      'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700',
    neutral:
      'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300 border-gray-200 dark:border-gray-700',
    primary:
      'bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 border-blue-200 dark:border-blue-800',
    success:
      'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    warning:
      'bg-amber-50 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 border-amber-200 dark:border-amber-800',
    danger:
      'bg-rose-50 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300 border-rose-200 dark:border-rose-800',
    info: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border',
        variants[variant],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
};

// ==========================================
// 3. Card Component
// ==========================================
export const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  children,
  ...props
}) => (
  <div
    className={cn(
      'rounded-xl border border-slate-200 bg-white text-slate-900 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100',
      className,
    )}
    {...props}
  >
    {children}
  </div>
);

// ==========================================
// 4. Input Component
// ==========================================
export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, helperText, id, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id || generatedId;
    return (
      <div className="w-full space-y-1.5 text-start">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            {label}
          </label>
        )}
        <input
          id={inputId}
          ref={ref}
          className={cn(
            'w-full px-3 py-2 text-sm rounded-lg border bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-colors',
            error
              ? 'border-rose-500 focus:ring-rose-500/20'
              : 'border-slate-300 dark:border-slate-700 focus:border-blue-500 focus:ring-blue-500/20',
            className,
          )}
          {...props}
        />
        {error && <p className="text-xs text-rose-500 font-medium">{error}</p>}
        {helperText && !error && (
          <p className="text-xs text-slate-500 dark:text-slate-400">{helperText}</p>
        )}
      </div>
    );
  },
);
Input.displayName = 'Input';

// ==========================================
// 5. Select Component
// ==========================================
export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, label, error, children, id, ...props }, ref) => {
    const generatedId = React.useId();
    const selectId = id || generatedId;
    return (
      <div className="w-full space-y-1.5 text-start">
        {label && (
          <label
            htmlFor={selectId}
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            {label}
          </label>
        )}
        <select
          id={selectId}
          ref={ref}
          className={cn(
            'w-full px-3 py-2 text-sm rounded-lg border bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 transition-colors cursor-pointer',
            error
              ? 'border-rose-500 focus:ring-rose-500/20'
              : 'border-slate-300 dark:border-slate-700 focus:border-blue-500 focus:ring-blue-500/20',
            className,
          )}
          {...props}
        >
          {children}
        </select>
        {error && <p className="text-xs text-rose-500 font-medium">{error}</p>}
      </div>
    );
  },
);
Select.displayName = 'Select';

// ==========================================
// 6. Odoo Statusbar Component (Pipeline Stages)
// ==========================================
export interface StatusStage {
  id: string;
  label: string;
}

export interface StatusbarProps {
  stages: StatusStage[];
  currentStageId: string;
  onSelectStage?: (stageId: string) => void;
  className?: string;
}

export const Statusbar: React.FC<StatusbarProps> = ({
  stages,
  currentStageId,
  onSelectStage,
  className,
}) => {
  const currentIndex = stages.findIndex((s) => s.id === currentStageId);

  return (
    <div
      className={cn(
        'inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-1 overflow-x-auto text-xs font-medium',
        className,
      )}
    >
      {stages.map((stage, idx) => {
        const isCurrent = stage.id === currentStageId;
        const isPast = currentIndex > idx;
        return (
          <button
            key={stage.id}
            type="button"
            disabled={!onSelectStage}
            onClick={() => onSelectStage?.(stage.id)}
            className={cn(
              'px-3 py-1.5 rounded-md transition-all whitespace-nowrap cursor-pointer select-none',
              isCurrent && 'bg-blue-600 text-white font-semibold shadow-sm',
              isPast &&
                'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800',
              !isCurrent &&
                !isPast &&
                'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-400',
            )}
          >
            {stage.label}
          </button>
        );
      })}
    </div>
  );
};

// ==========================================
// 7. Odoo SmartButton Component
// ==========================================
export interface SmartButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  count?: number | string;
  label: string;
  icon?: React.ReactNode;
}

export const SmartButton: React.FC<SmartButtonProps> = ({
  count,
  label,
  icon,
  className,
  ...props
}) => (
  <button
    type="button"
    className={cn(
      'flex items-center gap-2 px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors text-start shadow-sm cursor-pointer',
      className,
    )}
    {...props}
  >
    {icon && <div className="text-blue-600 dark:text-blue-400">{icon}</div>}
    <div>
      {count !== undefined && (
        <div className="font-bold text-sm text-slate-900 dark:text-slate-100">{count}</div>
      )}
      <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">{label}</div>
    </div>
  </button>
);

// ==========================================
// 8. Odoo Chatter Component (Timeline/Notes)
// ==========================================
export interface ChatterMessage {
  id: string;
  author: string;
  date: string;
  content: string;
  type?: 'note' | 'activity' | 'system';
}

export interface ChatterProps {
  messages: ChatterMessage[];
  onSendMessage?: (content: string, type: 'note' | 'activity') => void;
  className?: string;
}

export const Chatter: React.FC<ChatterProps> = ({ messages, onSendMessage, className }) => {
  const [content, setContent] = React.useState('');
  const [mode, setMode] = React.useState<'note' | 'activity'>('note');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    onSendMessage?.(content, mode);
    setContent('');
  };

  return (
    <div
      className={cn(
        'border-t lg:border-t-0 lg:border-s border-slate-200 dark:border-slate-800 p-4 space-y-4 bg-slate-50/50 dark:bg-slate-900/30 w-full lg:w-96 flex flex-col',
        className,
      )}
    >
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
        <h4 className="font-bold text-sm text-slate-800 dark:text-slate-200">
          گفتگو و رویدادها (Chatter)
        </h4>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setMode('note')}
            className={cn(
              'px-2 py-1 text-xs rounded font-medium transition-colors cursor-pointer',
              mode === 'note'
                ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300 font-bold'
                : 'text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800',
            )}
          >
            یادداشت داخلی
          </button>
          <button
            type="button"
            onClick={() => setMode('activity')}
            className={cn(
              'px-2 py-1 text-xs rounded font-medium transition-colors cursor-pointer',
              mode === 'activity'
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300 font-bold'
                : 'text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800',
            )}
          >
            ثبت فعالیت
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-2">
        <textarea
          rows={3}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={
            mode === 'note'
              ? 'یک یادداشت خصوصی برای همکاران بنویسید...'
              : 'تماس تلفنی، جلسه یا پیگیری بعدی را ثبت کنید...'
          }
          className="w-full text-xs p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500 resize-none"
        />
        <div className="flex justify-end">
          <Button size="sm" type="submit" disabled={!content.trim()}>
            ارسال
          </Button>
        </div>
      </form>

      <div className="flex-1 overflow-y-auto space-y-3 pe-1">
        {messages.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-6">هنوز پیامی ثبت نشده است.</p>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className="text-xs p-2.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1 shadow-2xs"
            >
              <div className="flex items-center justify-between text-slate-400 text-[11px]">
                <span className="font-semibold text-slate-700 dark:text-slate-300">{m.author}</span>
                <span>{m.date}</span>
              </div>
              <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                {m.content}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

// ==========================================
// 9. Toast Notification System
// ==========================================
export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  requestId?: string;
  variant?: ToastVariant;
  durationMs?: number;
}

export interface ToastInput {
  title: string;
  description?: string;
  requestId?: string;
  variant?: ToastVariant;
  durationMs?: number;
}

interface ToastContextValue {
  toasts: ToastItem[];
  showToast: (input: ToastInput) => string;
  dismissToast: (id: string) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

export interface ToastProviderProps {
  children: React.ReactNode;
  requestIdLabel?: string;
  dismissLabel?: string;
}

export const ToastProvider: React.FC<ToastProviderProps> = ({
  children,
  requestIdLabel = 'شناسه درخواست:',
  dismissLabel = 'بستن اعلان',
}) => {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);
  const counterRef = React.useRef(0);

  const dismissToast = React.useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = React.useCallback(
    (input: ToastInput): string => {
      counterRef.current += 1;
      const id = `toast-${Date.now()}-${counterRef.current}`;
      const durationMs = input.durationMs ?? 6000;
      const item: ToastItem = {
        id,
        title: input.title,
        description: input.description,
        requestId: input.requestId,
        variant: input.variant ?? 'info',
        durationMs,
      };
      setToasts((prev) => [...prev.slice(-4), item]);
      if (durationMs > 0) {
        setTimeout(() => {
          dismissToast(id);
        }, durationMs);
      }
      return id;
    },
    [dismissToast],
  );

  const variantClasses: Record<ToastVariant, string> = {
    info: 'border-blue-200 bg-white text-slate-900 dark:border-blue-800 dark:bg-slate-900 dark:text-slate-100',
    success:
      'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/90 dark:text-emerald-100',
    warning:
      'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/90 dark:text-amber-100',
    error:
      'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/90 dark:text-rose-100',
  };

  const value = React.useMemo(
    () => ({ toasts, showToast, dismissToast }),
    [toasts, showToast, dismissToast],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 end-4 z-50 flex flex-col gap-2 w-full max-w-sm px-4 sm:px-0 pointer-events-none"
      >
        {toasts.map((toast) => {
          const variant = toast.variant ?? 'info';
          return (
            <div
              key={toast.id}
              role={variant === 'error' ? 'alert' : 'status'}
              className={cn(
                'pointer-events-auto rounded-xl border p-3.5 shadow-lg transition-all text-start',
                variantClasses[variant],
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1 min-w-0 flex-1">
                  <p className="text-xs font-bold leading-snug">{toast.title}</p>
                  {toast.description && (
                    <p className="text-xs opacity-90 leading-relaxed">{toast.description}</p>
                  )}
                  {toast.requestId && (
                    <p className="text-[11px] opacity-75 pt-0.5">
                      <span>{requestIdLabel} </span>
                      <LtrText>{toast.requestId}</LtrText>
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  aria-label={dismissLabel}
                  onClick={() => dismissToast(toast.id)}
                  className="text-xs opacity-60 hover:opacity-100 px-1.5 py-0.5 rounded cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = React.useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}

// ==========================================
// 10. Dialog & ConfirmDialog Components
// ==========================================
export interface DialogProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClass?: string;
  closeLabel?: string;
}

export const Dialog: React.FC<DialogProps> = ({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  maxWidthClass = 'max-w-lg',
  closeLabel = 'بستن پنجره',
}) => {
  const titleId = React.useId();

  React.useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          'w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden text-start',
          maxWidthClass,
        )}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="space-y-1">
            <h3 id={titleId} className="text-base font-bold">
              {title}
            </h3>
            {description && (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label={closeLabel}
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 px-1.5 py-0.5 rounded-lg cursor-pointer"
          >
            ✕
          </button>
        </div>
        {children && <div className="p-5">{children}</div>}
        {footer && (
          <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 flex items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

export interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmVariant?: ButtonProps['variant'];
  isLoading?: boolean;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'تایید',
  cancelLabel = 'انصراف',
  confirmVariant = 'primary',
  isLoading = false,
}) => (
  <Dialog
    isOpen={isOpen}
    onClose={onClose}
    title={title}
    description={description}
    maxWidthClass="max-w-md"
    footer={
      <>
        <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isLoading}>
          {cancelLabel}
        </Button>
        <Button
          type="button"
          variant={confirmVariant}
          size="sm"
          onClick={onConfirm}
          isLoading={isLoading}
        >
          {confirmLabel}
        </Button>
      </>
    }
  />
);

// ==========================================
// 11. Searchable ComboBox Component
// ==========================================
export interface ComboBoxOption {
  value: string;
  label: string;
  subtitle?: string;
}

export interface ComboBoxProps {
  label?: string;
  value: string;
  selectedLabel?: string;
  options: ComboBoxOption[];
  onChange: (value: string, option: ComboBoxOption | null) => void;
  onSearchChange?: (query: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  loadingText?: string;
  isLoading?: boolean;
  error?: string;
  disabled?: boolean;
  id?: string;
}

export const ComboBox: React.FC<ComboBoxProps> = ({
  label,
  value,
  selectedLabel,
  options,
  onChange,
  onSearchChange,
  placeholder = 'انتخاب کنید...',
  searchPlaceholder = 'جستجو...',
  emptyText = 'موردی یافت نشد.',
  loadingText = 'در حال جستجو...',
  isLoading = false,
  error,
  disabled = false,
  id,
}) => {
  const generatedId = React.useId();
  const comboId = id || generatedId;
  const listboxId = `${comboId}-listbox`;
  const containerRef = React.useRef<HTMLDivElement>(null);
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  const [isOpen, setIsOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [activeIndex, setActiveIndex] = React.useState(0);

  const selectedOption = React.useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value],
  );

  const visibleOptions = React.useMemo(() => {
    if (onSearchChange || !query.trim()) {
      return options;
    }
    const q = query.trim().toLowerCase();
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) || (o.subtitle && o.subtitle.toLowerCase().includes(q)),
    );
  }, [options, query, onSearchChange]);

  React.useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isOpen]);

  React.useEffect(() => {
    if (isOpen) {
      setActiveIndex(0);
      searchInputRef.current?.focus();
    }
  }, [isOpen]);

  const handleToggle = () => {
    if (disabled) return;
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    if (nextOpen && onSearchChange) {
      onSearchChange(query);
    }
  };

  const handleQueryChange = (nextQuery: string) => {
    setQuery(nextQuery);
    setActiveIndex(0);
    onSearchChange?.(nextQuery);
  };

  const handleSelect = (option: ComboBoxOption) => {
    onChange(option.value, option);
    setIsOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleToggle();
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) =>
        visibleOptions.length > 0 ? (prev + 1) % visibleOptions.length : 0,
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        visibleOptions.length > 0 ? (prev - 1 + visibleOptions.length) % visibleOptions.length : 0,
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const picked = visibleOptions[activeIndex];
      if (picked) {
        handleSelect(picked);
      }
    }
  };

  const displayLabel = selectedOption?.label || selectedLabel || '';

  return (
    <div ref={containerRef} className="w-full space-y-1.5 text-start relative">
      {label && (
        <label
          htmlFor={comboId}
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          {label}
        </label>
      )}

      <button
        id={comboId}
        type="button"
        role="combobox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-haspopup="listbox"
        disabled={disabled}
        onClick={handleToggle}
        onKeyDown={handleKeyDown}
        className={cn(
          'w-full px-3 py-2 text-sm rounded-lg border bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 flex items-center justify-between gap-2 focus:outline-none focus:ring-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed text-start',
          error
            ? 'border-rose-500 focus:ring-rose-500/20'
            : 'border-slate-300 dark:border-slate-700 focus:border-blue-500 focus:ring-blue-500/20',
        )}
      >
        <span className={cn('truncate', !displayLabel && 'text-slate-400')}>
          {displayLabel || placeholder}
        </span>
        <span className="text-slate-400 text-xs">▾</span>
      </button>

      {isOpen && (
        <div className="absolute z-50 mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
          <div className="p-2 border-b border-slate-100 dark:border-slate-800">
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => handleQueryChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={searchPlaceholder}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />
          </div>

          <ul
            id={listboxId}
            role="listbox"
            className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60"
          >
            {isLoading ? (
              <li className="px-3 py-4 text-xs text-slate-500 dark:text-slate-400 text-center">
                {loadingText}
              </li>
            ) : visibleOptions.length === 0 ? (
              <li className="px-3 py-4 text-xs text-slate-500 dark:text-slate-400 text-center">
                {emptyText}
              </li>
            ) : (
              visibleOptions.map((option, idx) => {
                const isSelected = option.value === value;
                const isActive = idx === activeIndex;
                return (
                  <li
                    key={option.value}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => handleSelect(option)}
                    className={cn(
                      'px-3 py-2 text-xs cursor-pointer transition-colors flex flex-col gap-0.5',
                      isActive && 'bg-blue-50 dark:bg-blue-950/50',
                      isSelected && 'font-bold text-blue-700 dark:text-blue-300',
                    )}
                  >
                    <span>{option.label}</span>
                    {option.subtitle && (
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-normal">
                        {option.subtitle}
                      </span>
                    )}
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}

      {error && <p className="text-xs text-rose-500 font-medium">{error}</p>}
    </div>
  );
};

// ==========================================
// 12. ProgressJob Component (Background Jobs)
// ==========================================
export interface ProgressJobProps {
  title: string;
  status: 'waiting' | 'active' | 'completed' | 'failed';
  percent: number;
  step?: string;
  message?: string;
  errorMessage?: string;
  statusLabels?: {
    waiting: string;
    active: string;
    completed: string;
    failed: string;
  };
  className?: string;
}

export const ProgressJob: React.FC<ProgressJobProps> = ({
  title,
  status,
  percent,
  step,
  message,
  errorMessage,
  statusLabels = {
    waiting: 'در صف انتظار',
    active: 'در حال اجرا',
    completed: 'تکمیل شد',
    failed: 'ناموفق',
  },
  className,
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const badgeVariant: Record<ProgressJobProps['status'], BadgeProps['variant']> = {
    waiting: 'neutral',
    active: 'primary',
    completed: 'success',
    failed: 'danger',
  };

  const barClasses: Record<ProgressJobProps['status'], string> = {
    waiting: 'bg-slate-400',
    active: 'bg-blue-600',
    completed: 'bg-emerald-600',
    failed: 'bg-rose-600',
  };

  return (
    <div
      className={cn(
        'rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-2 text-start',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-800 dark:text-slate-100">{title}</span>
        <div className="flex items-center gap-2">
          <LtrText className="text-xs text-slate-500">{clamped}%</LtrText>
          <Badge variant={badgeVariant[status]}>{statusLabels[status]}</Badge>
        </div>
      </div>

      <div
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
      >
        <div
          className={cn('h-full transition-all duration-300', barClasses[status])}
          style={{ width: `${clamped}%` }}
        />
      </div>

      {(step || message) && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          {step ? `${step}${message ? ` — ${message}` : ''}` : message}
        </p>
      )}

      {errorMessage && (
        <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{errorMessage}</p>
      )}
    </div>
  );
};

// ==========================================
// 13. Legacy SamplePlaceholder
// ==========================================
export interface SamplePlaceholderProps {
  label: string;
  onClick?: () => void;
}

export const SamplePlaceholder: React.FC<SamplePlaceholderProps> = ({ label, onClick }) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className="px-4 py-2 font-medium rounded-md bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer"
    >
      {label}
    </button>
  );
};
