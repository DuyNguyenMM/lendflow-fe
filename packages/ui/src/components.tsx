import {
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  cloneElement,
  isValidElement,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ');

/* ---------- Button ---------- */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  loading?: boolean;
  block?: boolean;
}
export function Button({ variant = 'primary', size = 'md', loading, block, className, children, disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={cx('lf-btn', `lf-btn-${variant}`, size === 'sm' && 'lf-btn-sm', block && 'lf-btn-block', className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading && <span className="lf-spinner" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <span role="status" className="lf-row lf-muted">
      <span className="lf-spinner" aria-hidden="true" />
      <span>{label}…</span>
    </span>
  );
}

/* ---------- Field wrapper ---------- */
export interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  required?: boolean;
  children: ReactNode;
  id?: string;
  className?: string;
}
/** Wires label, hint and error to the single form control passed as child. */
export function Field({ label, hint, error, required, children, id, className }: FieldProps) {
  const autoId = useId();
  const controlId = id ?? `f${autoId.replace(/:/g, '')}`;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  const control = isValidElement<Record<string, unknown>>(children)
    ? cloneElement(children, {
        id: controlId,
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : undefined,
        'aria-required': required || undefined,
      })
    : children;
  return (
    <div className={cx('lf-field', className)}>
      <label className="lf-label" htmlFor={controlId}>
        {label}
        {required && <span className="lf-required" aria-hidden="true">*</span>}
      </label>
      {control}
      {hint && <span id={hintId} className="lf-hint">{hint}</span>}
      {error && <span id={errorId} className="lf-error" data-testid={`${controlId}-error`}>{error}</span>}
    </div>
  );
}

export function TextInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cx('lf-input', className)} {...rest} />;
}
export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cx('lf-select', className)} {...rest}>{children}</select>;
}
export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx('lf-textarea', className)} {...rest} />;
}
export function Checkbox({ label, error, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode; error?: string | null }) {
  const id = useId();
  const errId = error ? `${id}-err` : undefined;
  return (
    <div className="lf-stack-sm" style={{ gap: 4 }}>
      <label className="lf-check">
        <input type="checkbox" aria-invalid={error ? true : undefined} aria-describedby={errId} {...rest} />
        <span>{label}</span>
      </label>
      {error && <span id={errId} className="lf-error">{error}</span>}
    </div>
  );
}

export interface RadioOption<T extends string> { value: T; label: ReactNode; description?: ReactNode; disabled?: boolean }
export function RadioCards<T extends string>({ legend, name, value, onChange, options, error }: {
  legend: ReactNode; name: string; value: T | ''; onChange: (v: T) => void; options: RadioOption<T>[]; error?: string | null;
}) {
  const id = useId();
  return (
    <fieldset className="lf-radio-group" aria-describedby={error ? `${id}-err` : undefined}>
      <legend>{legend}</legend>
      <div className="lf-radio-cards">
        {options.map((o) => (
          <label key={o.value} className="lf-radio-card">
            <input type="radio" name={name} value={o.value} checked={value === o.value} disabled={o.disabled} onChange={() => onChange(o.value)} />
            <span><strong>{o.label}</strong>{o.description && <span>{o.description}</span>}</span>
          </label>
        ))}
      </div>
      {error && <span id={`${id}-err`} className="lf-error">{error}</span>}
    </fieldset>
  );
}

/* ---------- Surfaces ---------- */
export function Card({ title, subtitle, actions, children, className, flush, ...rest }: {
  title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children?: ReactNode; className?: string; flush?: boolean; 'data-testid'?: string;
}) {
  return (
    <section className={cx('lf-card', flush && 'lf-card-flush', className)} {...rest}>
      {(title || actions) && (
        <div className="lf-card-head" style={flush ? { padding: '20px 24px 0' } : undefined}>
          <div>
            {title && <h2>{title}</h2>}
            {subtitle && <p>{subtitle}</p>}
          </div>
          {actions && <div className="lf-row">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export type Tone = 'info' | 'success' | 'warning' | 'error';
const ICON: Record<Tone, string> = { info: 'i', success: '✓', warning: '!', error: '!' };
export function Alert({ tone = 'info', title, children, 'data-testid': testId }: { tone?: Tone; title?: ReactNode; children?: ReactNode; 'data-testid'?: string }) {
  return (
    <div className={`lf-alert lf-alert-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <span className="lf-alert-icon" aria-hidden="true">{ICON[tone]}</span>
      <div data-testid={testId}>
        {title && <strong>{title}</strong>}
        {children}
      </div>
    </div>
  );
}

export type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'brand';
export function Badge({ tone = 'neutral', children, ...rest }: { tone?: BadgeTone; children: ReactNode; 'data-testid'?: string }) {
  return <span className={`lf-badge lf-badge-${tone}`} {...rest}>{children}</span>;
}

export function DescriptionList({ items, columns = 1 }: { items: Array<{ term: ReactNode; value: ReactNode; testId?: string }>; columns?: 1 | 2 }) {
  return (
    <dl className={cx('lf-dl', columns === 2 && 'lf-dl-2')}>
      {items.map((it, i) => (
        <div key={i} style={{ display: 'contents' }}>
          <dt>{it.term}</dt>
          <dd data-testid={it.testId}>{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export interface StepItem { label: string; state: 'done' | 'current' | 'todo' }
export function Stepper({ steps, label = 'Progress' }: { steps: StepItem[]; label?: string }) {
  return (
    <ol className="lf-stepper" aria-label={label}>
      {steps.map((s, i) => (
        <li key={s.label} data-state={s.state} aria-current={s.state === 'current' ? 'step' : undefined}>
          <span className="lf-step-dot" aria-hidden="true">{s.state === 'done' ? '✓' : i + 1}</span>
          <span className="lf-step-label">{s.label}</span>
          <span className="lf-sr-only">{s.state === 'done' ? ' (completed)' : s.state === 'current' ? ' (current step)' : ''}</span>
        </li>
      ))}
    </ol>
  );
}

export function Timeline({ items }: { items: Array<{ title: ReactNode; meta?: ReactNode; tone?: 'success' | 'danger' | 'warning' | 'info'; body?: ReactNode }> }) {
  return (
    <ol className="lf-timeline">
      {items.map((it, i) => (
        <li key={i} data-tone={it.tone}>
          <span className="lf-timeline-dot" aria-hidden="true" />
          <div>
            <div className="lf-timeline-title">{it.title}</div>
            {it.meta && <div className="lf-timeline-meta">{it.meta}</div>}
            {it.body && <div style={{ marginTop: 4, fontSize: 14 }}>{it.body}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function EmptyState({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="lf-empty">
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action && <div style={{ marginTop: 16 }}>{action}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, back }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; back?: ReactNode }) {
  return (
    <div className="lf-page-head">
      <div>
        {back}
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="lf-row">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, testId }: { label: ReactNode; value: ReactNode; testId?: string }) {
  return (
    <div className="lf-stat">
      <span className="lf-stat-label">{label}</span>
      <span className="lf-stat-value" data-testid={testId}>{value}</span>
    </div>
  );
}

export function Progress({ value, label }: { value: number; label: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="lf-progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)}>
      <span style={{ width: `${v}%` }} />
    </div>
  );
}

export function Syncing({ label = 'Syncing' }: { label?: string }) {
  return (
    <span className="lf-syncing" role="status" data-testid="syncing">
      <span className="lf-spinner" aria-hidden="true" />
      {label}…
    </span>
  );
}

/* ---------- Modal (native dialog) ---------- */
export function Modal({ open, title, onClose, children, footer }: {
  open: boolean; title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="lf-modal" aria-labelledby={titleId} onClose={onClose} onCancel={onClose}>
      {open && (
        <>
          <div className="lf-modal-body">
            <h2 id={titleId}>{title}</h2>
            {children}
          </div>
          {footer && <div className="lf-modal-foot">{footer}</div>}
        </>
      )}
    </dialog>
  );
}

/* ---------- File picker ---------- */
export interface PickedFile {
  id: string; name: string; size: number; status?: ReactNode;
  /** 0 to 100 while the file is on its way; left out once it has arrived. */
  progress?: number;
  removeLabel?: string;
}
export function FilePicker({ label, hint, accept, multiple, files, onFiles, onRemove, error, disabled, required, testId, camera }: {
  label: ReactNode; hint?: ReactNode; accept: string; multiple?: boolean; files: PickedFile[];
  onFiles: (files: File[]) => void; onRemove?: (id: string) => void; error?: string | null; disabled?: boolean; required?: boolean; testId?: string;
  /** Offers the phone's camera as well as the file browser. */
  camera?: boolean;
}) {
  const inputId = useId();
  const [dragging, setDragging] = useState(false);
  const describedBy = [hint ? `${inputId}-hint` : '', error ? `${inputId}-err` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className="lf-field" data-testid={testId}>
      <span className="lf-label" id={`${inputId}-label`}>
        {label}
        {required && <span className="lf-required" aria-hidden="true">*</span>}
      </span>
      <div
        className="lf-file-drop"
        data-dragging={dragging}
        aria-invalid={error ? true : undefined}
        onDragOver={(e) => { e.preventDefault(); if (!disabled) setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault(); setDragging(false);
          if (!disabled && e.dataTransfer.files.length) onFiles(Array.from(e.dataTransfer.files));
        }}
      >
        <span className="lf-muted lf-small">Drag a file here, or</span>
        <label className={cx('lf-btn', 'lf-btn-secondary', 'lf-btn-sm')} aria-disabled={disabled || undefined}>
          Choose file{multiple ? 's' : ''}
          <input
            id={inputId}
            type="file"
            className="lf-sr-only"
            accept={accept}
            multiple={multiple}
            disabled={disabled}
            aria-labelledby={`${inputId}-label`}
            aria-describedby={describedBy}
            aria-invalid={error ? true : undefined}
            onChange={(e) => {
              const list = e.currentTarget.files;
              if (list && list.length) onFiles(Array.from(list));
              e.currentTarget.value = '';
            }}
          />
        </label>
        {camera && (
          <label className={cx('lf-btn', 'lf-btn-ghost', 'lf-btn-sm', 'lf-camera-only')} aria-disabled={disabled || undefined}>
            Take a photo
            <input
              type="file"
              className="lf-sr-only"
              accept="image/jpeg,image/png"
              capture="environment"
              disabled={disabled}
              aria-labelledby={`${inputId}-label`}
              onChange={(e) => {
                const list = e.currentTarget.files;
                if (list && list.length) onFiles(Array.from(list));
                e.currentTarget.value = '';
              }}
            />
          </label>
        )}
      </div>
      {hint && <span id={`${inputId}-hint`} className="lf-hint">{hint}</span>}
      {error && <span id={`${inputId}-err`} className="lf-error" role="alert">{error}</span>}
      {files.length > 0 && (
        <ul className="lf-file-list" aria-label="Uploaded files">
          {files.map((f) => (
            <li key={f.id}>
              <span className="lf-file-name" title={f.name}>
                {f.name}
                {typeof f.progress === 'number' && (
                  <span
                    className="lf-file-progress"
                    role="progressbar"
                    aria-label={`Uploading ${f.name}`}
                    aria-valuenow={Math.round(f.progress)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <span style={{ width: `${Math.max(2, Math.min(100, f.progress))}%` }} />
                  </span>
                )}
              </span>
              <span className="lf-row" style={{ flexWrap: 'nowrap' }}>
                <span className="lf-muted lf-small">{formatBytes(f.size)}</span>
                {f.status}
                {onRemove && !disabled && (
                  <Button variant="ghost" size="sm" onClick={() => onRemove(f.id)} aria-label={`${f.removeLabel ?? 'Remove'} ${f.name}`}>{f.removeLabel ?? 'Remove'}</Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
