import { type ReactNode, useEffect } from 'react'

export const STATUS_LABELS: Record<string, string> = {
  reported: 'Reported',
  rescued: 'Rescued',
  under_care: 'Under care',
  available_for_adoption: 'Available for adoption',
  adopted: 'Adopted',
  fostered: 'Fostered',
  deceased: 'Deceased',
  pending: 'Pending',
  assigned: 'Assigned',
  closed: 'Closed',
  rejected: 'Rejected',
  inquiry: 'Inquiry',
  application_submitted: 'Application submitted',
  approved: 'Approved',
  home_visit_scheduled: 'Visit scheduled',
  home_visit_completed: 'Visit completed',
  cancelled: 'Cancelled',
  active: 'Active',
  inactive: 'Inactive',
  completed: 'Completed',
  paid: 'Paid',
  verified: 'Verified',
  unverified: 'Unverified',
  flagged: 'Flagged',
  overdue: 'Overdue',
  failed: 'Failed',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  monetary: 'Monetary',
  in_kind: 'In kind',
}

export function label(value?: string) {
  if (!value) return '—'
  return STATUS_LABELS[value] ?? value.replace(/_/g, ' ')
}

export function formatDate(value?: string) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
}

export function formatDateTime(value?: string) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function toDateTimeLocal(value?: string) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

const peso = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  maximumFractionDigits: 2,
})

export function money(value?: number) {
  return typeof value === 'number' ? peso.format(value) : '—'
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
}) {
  return (
    <header className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle ? <p className="muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="page-actions">{actions}</div> : null}
    </header>
  )
}

export function StatusPill({ value }: { value?: string }) {
  return <span className={`pill status-${value ?? 'unknown'}`}>{label(value)}</span>
}

export function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p className="alert" role="alert">
      {message}
    </p>
  )
}

export function SuccessBanner({ message }: { message: string | null }) {
  if (!message) return null
  return <p className="alert success">{message}</p>
}

export function EmptyState({
  icon = '🐾',
  title,
  message,
  action,
}: {
  icon?: string
  title: string
  message?: string
  action?: ReactNode
}) {
  return (
    <div className="card empty-state">
      <span aria-hidden="true">{icon}</span>
      <h2>{title}</h2>
      {message ? <p className="muted">{message}</p> : null}
      {action}
    </div>
  )
}

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  wide = false,
}: {
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
}) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <div
        className={wide ? 'modal modal-wide' : 'modal'}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="modal-head">
          <div>
            <h2>{title}</h2>
            {subtitle ? <p className="muted small">{subtitle}</p> : null}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}

export function Field({
  label: text,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: ReactNode
}) {
  return (
    <label className="field">
      <span>{text}</span>
      {children}
      {hint ? <span className="muted small">{hint}</span> : null}
    </label>
  )
}

export function FormGrid({ children }: { children: ReactNode }) {
  return <div className="form-grid">{children}</div>
}

export function RowActions({ children }: { children: ReactNode }) {
  return <div className="row-actions">{children}</div>
}

const ADOPTION_STEPS: { status: string; label: string }[] = [
  { status: 'inquiry', label: 'Inquiry' },
  { status: 'application_submitted', label: 'Application' },
  { status: 'approved', label: 'Approved' },
  { status: 'home_visit_scheduled', label: 'Home visit' },
  { status: 'home_visit_completed', label: 'Visit done' },
  { status: 'adopted', label: 'Adopted' },
]

export function AdoptionTimeline({ status }: { status: string }) {
  if (status === 'rejected' || status === 'cancelled') {
    return (
      <div className="timeline">
        <span className="timeline-step is-done">{label(status)}</span>
      </div>
    )
  }
  const current = ADOPTION_STEPS.findIndex((step) => step.status === status)
  return (
    <div className="timeline">
      {ADOPTION_STEPS.map((step, index) => (
        <span
          key={step.status}
          className={`timeline-step${index <= current ? ' is-done' : ''}${
            index === current ? ' is-current' : ''
          }`}
        >
          {step.label}
        </span>
      ))}
    </div>
  )
}

export function ImageStrip({ urls }: { urls?: string[] }) {
  if (!urls?.length) return <p className="muted small">No photos attached.</p>
  return (
    <div className="image-strip">
      {urls.map((url) => (
        <img key={url} src={url} alt="Attachment" loading="lazy" />
      ))}
    </div>
  )
}
