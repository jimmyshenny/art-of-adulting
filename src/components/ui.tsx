import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react'
import { AlertCircle, Loader2, X } from 'lucide-react'

/** 小小的勾選圈，實際可以點的範圍放大到約 44px */
export const hitArea = "relative before:absolute before:-inset-2.5 before:content-['']"

export function cx(...c: (string | false | null | undefined)[]): string {
  return c.filter(Boolean).join(' ')
}

/* ---------------- Button ---------------- */

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-olive text-cream hover:bg-olive-dark',
  secondary: 'border border-ink/20 bg-paper text-ink hover:border-olive hover:text-olive',
  ghost: 'text-olive hover:bg-olive/10',
  danger: 'bg-clay text-cream hover:bg-clay/90',
}

export function Button({
  variant = 'primary',
  loading = false,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button
      type={type}
      className={cx(
        'inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 text-sm font-medium tracking-wide transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive disabled:cursor-not-allowed disabled:opacity-50',
        VARIANTS[variant],
        className,
      )}
      disabled={disabled || loading}
      {...rest}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  )
}

/* ---------------- Form fields ---------------- */

const inputClass =
  'w-full rounded-lg border border-ink/15 bg-paper px-3.5 py-2.5 text-ink placeholder:text-ink/50 transition-colors focus:border-olive focus:outline-none focus:ring-2 focus:ring-olive/15 disabled:bg-cream disabled:text-ink/65'

export function Field({
  label,
  hint,
  error,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string }) {
  const id = useId()
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-ink/80">
        {label}
      </label>
      <input id={id} className={inputClass} aria-invalid={!!error} {...rest} />
      {error ? <p className="text-xs text-clay">{error}</p> : hint ? <p className="text-xs text-ink/65">{hint}</p> : null}
    </div>
  )
}

export function TextArea({
  label,
  hint,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: string }) {
  const id = useId()
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-ink/80">
        {label}
      </label>
      <textarea id={id} className={cx(inputClass, 'min-h-24 resize-y')} {...rest} />
      {hint && <p className="text-xs text-ink/65">{hint}</p>}
    </div>
  )
}

export function SelectField({
  label,
  value,
  onChange,
  options,
  disabled,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
  disabled?: boolean
}) {
  const id = useId()
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-ink/80">
        {label}
      </label>
      <select id={id} className={inputClass} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  )
}

/** 分段切換（例如 個人／共同） */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  disabled,
  label,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string; icon?: ReactNode }[]
  disabled?: boolean
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cx('inline-flex rounded-full border border-ink/15 bg-paper p-0.5', disabled && 'opacity-60')}>
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={cx(
              'inline-flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[0.8125rem] transition-colors',
              active ? 'bg-olive text-cream' : 'text-ink/75 hover:text-ink',
            )}
          >
            {o.icon}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/* ---------------- Modal ---------------- */

export function Modal({
  open,
  onClose,
  title,
  eyebrow,
  children,
  footer,
}: {
  open: boolean
  onClose: () => void
  title: string
  eyebrow?: string
  children: ReactNode
  footer?: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    // 視窗疊在一起時，只關最上面那個
    const onKey = (e: KeyboardEvent) => {
      const all = document.querySelectorAll('[role="dialog"]')
      if (e.key === 'Escape' && all[all.length - 1] === box.current) onClose()
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div ref={box} className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <div className="animate-fade absolute inset-0 bg-black/45" onClick={onClose} />
      <div className="animate-sheet relative flex max-h-[92dvh] w-full flex-col rounded-t-2xl border-t border-ink/10 bg-paper shadow-2xl shadow-ink/25 sm:border sm:max-w-lg sm:rounded-2xl">
        <div className="flex items-start justify-between gap-4 border-b hairline px-5 pb-3 pt-5">
          <div>
            {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
            <h2 className="font-serif text-[1.375rem] font-semibold leading-tight">{title}</h2>
          </div>
          <button type="button" onClick={onClose} className="-mr-2 grid size-10 place-items-center rounded-full text-ink/72 hover:bg-cream" aria-label="關閉">
            <X className="size-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer && <div className="pb-safe border-t hairline px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = '確定',
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  message: ReactNode
  confirmLabel?: string
  danger?: boolean
  loading?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onCancel} disabled={loading}>
            取消
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <div className="text-[0.9375rem] leading-relaxed text-ink/80">{message}</div>
    </Modal>
  )
}

/* ---------------- States ---------------- */

export function LoadingBlock({ label = '載入中…' }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 py-8 text-sm text-ink/65" role="status">
      <Loader2 className="size-4 animate-spin" aria-hidden />
      {label}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-clay/25 bg-clay/5 p-4 text-sm text-clay" role="alert">
      <div className="flex items-start gap-2">
        <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>{message}</span>
      </div>
      {onRetry && (
        <Button variant="secondary" className="min-h-9 px-4" onClick={onRetry}>
          重新載入
        </Button>
      )}
    </div>
  )
}

export function EmptyState({ title, en, body, action }: { title: string; en?: string; body?: string; action?: ReactNode }) {
  return (
    <div className="border-y border-dashed border-ink/15 px-2 py-8 text-center">
      <p className="font-serif text-lg font-semibold text-ink/80">{title}</p>
      {en && <p className="mt-0.5 font-serif text-sm italic text-olive">{en}</p>}
      {body && <p className="mx-auto mt-1.5 max-w-xs text-sm text-ink/70">{body}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  )
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'shared' | 'personal' | 'warn' | 'high' }) {
  const tones = {
    neutral: 'border-ink/15 text-ink/72',
    shared: 'border-olive/40 bg-olive/12 text-sage-dark',
    personal: 'border-linen bg-linen/50 text-ink/80',
    warn: 'border-clay/40 bg-clay/10 text-clay',
    high: 'border-clay/40 text-clay',
  }
  return <span className={cx('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.6875rem] leading-4', tones[tone])}>{children}</span>
}

export function SectionHeader({ eyebrow, title, action }: { eyebrow?: string; title: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3 border-b hairline pb-2">
      <div>
        {eyebrow && <p className="eyebrow mb-0.5">{eyebrow}</p>}
        <h2 className="font-serif text-lg font-semibold leading-tight">{title}</h2>
      </div>
      {action}
    </div>
  )
}

export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' }) {
  const initial = (name.trim()[0] ?? '·').toUpperCase()
  return (
    <span
      className={cx(
        'inline-grid shrink-0 place-items-center rounded-full border border-wood/60 bg-linen font-serif text-olive',
        size === 'sm' ? 'size-6 text-sm' : 'size-9 text-lg',
      )}
      aria-hidden
    >
      {initial}
    </span>
  )
}
