import { type FormEvent, useEffect, useState } from 'react'
import { api, ApiError, refLabel } from '../api'
import {
  ErrorBanner,
  Field,
  ImageStrip,
  label,
  Modal,
  PageHeader,
  StatusPill,
  formatDateTime,
} from '../components/ui'
import { useResource } from '../hooks'
import { isRescueTeam, isStaff, type View } from '../roles'
import type { Barangay, Report, ReportStatus, Rescuer, Role } from '../types'

interface ReportsPageProps {
  role: Role
  focusId?: string
  onNavigate: (view: View, id?: string) => void
}

const STATUS_OPTIONS: ReportStatus[] = ['pending', 'assigned', 'rescued', 'closed', 'rejected']

export default function ReportsPage({ role, focusId, onNavigate }: ReportsPageProps) {
  const [status, setStatus] = useState('')
  const [mineOnly, setMineOnly] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const { data, loading, error: loadError, reload } = useResource(
    async () => {
      const [reports, barangays, rescuers] = await Promise.all([
        api.reports({ status: status || undefined, mine: mineOnly || undefined }),
        api.barangays(),
        isRescueTeam(role) ? api.rescuers() : Promise.resolve(null),
      ])
      return { reports: reports.reports, barangays: barangays.barangays, rescuers: rescuers?.rescuers ?? [] }
    },
    [role, status, mineOnly]
  )

  useEffect(() => {
    if (focusId) setSelectedId(focusId)
  }, [focusId])

  const reports = data?.reports ?? []
  const barangays = data?.barangays ?? []
  const rescuers = data?.rescuers ?? []
  const selected = reports.find((report) => report._id === selectedId) ?? null

  async function runAction(action: () => Promise<unknown>, success: string) {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await action()
      setMessage(success)
      reload()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'The action could not be completed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack-lg">
      <PageHeader
        title="Stray reports"
        subtitle={
          isRescueTeam(role)
            ? 'Verify reports, claim them, dispatch rescuers and record rescues with proof.'
            : 'Report stray cats and dogs and follow what happens next.'
        }
        actions={
          <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
            + Report a stray
          </button>
        }
      />

      <section className="card filters filters-three">
        <label className="field">
          <span>Status</span>
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            {STATUS_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {label(option)}
              </option>
            ))}
          </select>
        </label>
        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={mineOnly}
            onChange={(event) => setMineOnly(event.target.checked)}
          />
          Only reports I submitted / am assigned to
        </label>
      </section>

      <ErrorBanner message={error ?? loadError} />
      {message ? <p className="alert success">{message}</p> : null}

      {loading ? (
        <p className="muted">Loading reports…</p>
      ) : reports.length === 0 ? (
        <div className="card empty-state">
          <span aria-hidden="true">📍</span>
          <h2>No reports found</h2>
          <p className="muted">Be the first to report a stray animal in your area.</p>
        </div>
      ) : (
        <section className="card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Animal</th>
                  <th>Location</th>
                  <th>Priority</th>
                  <th>Verification</th>
                  <th>Status</th>
                  <th>Reported</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {reports.map((report) => (
                  <tr key={report._id}>
                    <td className="capitalize">
                      {report.animalType === 'cat' ? '🐱 Cat' : '🐶 Dog'}
                    </td>
                    <td>{report.location}</td>
                    <td>
                      <span className={`pill priority-${report.priority ?? 'medium'}`}>
                        {label(report.priority)}
                      </span>
                    </td>
                    <td>
                      <span className={`pill status-${report.verification?.status ?? 'unverified'}`}>
                        {label(report.verification?.status ?? 'unverified')}
                      </span>
                    </td>
                    <td>
                      <StatusPill value={report.status} />
                    </td>
                    <td>{formatDateTime(report.createdAt)}</td>
                    <td>
                      <button className="link-btn" onClick={() => setSelectedId(report._id)}>
                        Open
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {showCreate ? (
        <CreateReportModal
          barangays={barangays}
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            setShowCreate(false)
            setMessage('Report submitted. The rescue team has been notified.')
            reload()
          }}
        />
      ) : null}

      {selected ? (
        <ReportDetailModal
          report={selected}
          rescuers={rescuers}
          canRescue={isRescueTeam(role)}
          canVerify={isStaff(role) || role === 'barangay_official'}
          isStaff={isStaff(role)}
          busy={busy}
          onClose={() => setSelectedId(null)}
          onAction={runAction}
          onMessage={() => onNavigate('messages', `report:${selected._id}`)}
        />
      ) : null}
    </div>
  )
}

function CreateReportModal({
  barangays,
  onClose,
  onCreated,
}: {
  barangays: Barangay[]
  onClose: () => void
  onCreated: () => void
}) {
  const [animalType, setAnimalType] = useState<'cat' | 'dog'>('cat')
  const [description, setDescription] = useState('')
  const [location, setLocation] = useState('')
  const [barangayId, setBarangayId] = useState('')
  const [contactNumber, setContactNumber] = useState('')
  const [priority, setPriority] = useState('medium')
  const [files, setFiles] = useState<File[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const images = await Promise.all(
        files.map(async (file) => (await api.uploadImage(file, 'reports')).url)
      )
      await api.createReport({
        animalType,
        description,
        location,
        barangayId: barangayId || undefined,
        contactNumber: contactNumber || undefined,
        priority: priority as 'low' | 'medium' | 'high',
        images,
      })
      onCreated()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not submit the report.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Report a stray animal" subtitle="This form is open to everyone." onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <div className="form-grid">
          <Field label="Animal">
            <select value={animalType} onChange={(event) => setAnimalType(event.target.value as 'cat' | 'dog')}>
              <option value="cat">Cat</option>
              <option value="dog">Dog</option>
            </select>
          </Field>
          <Field label="Urgency">
            <select value={priority} onChange={(event) => setPriority(event.target.value)}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </Field>
        </div>
        <Field label="Where is it?">
          <input
            required
            placeholder="e.g. beside La Paz public market"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
          />
        </Field>
        <Field label="Barangay">
          <select value={barangayId} onChange={(event) => setBarangayId(event.target.value)}>
            <option value="">Not sure</option>
            {barangays.map((barangay) => (
              <option key={barangay._id} value={barangay._id}>
                {barangay.name} {barangay.district ? `· ${barangay.district}` : ''}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Description">
          <textarea
            required
            rows={3}
            placeholder="Describe the animal and the situation"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        <Field label="Contact number" hint="Optional, but it helps rescuers follow up.">
          <input
            value={contactNumber}
            onChange={(event) => setContactNumber(event.target.value)}
            placeholder="09XXXXXXXXX"
          />
        </Field>
        <Field label="Photos" hint="Up to 10 images, 5 MB each.">
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={(event) => setFiles(Array.from(event.target.files ?? []))}
          />
        </Field>
        <ErrorBanner message={error} />
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Submitting…' : 'Submit report'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function ReportDetailModal({
  report,
  rescuers,
  canRescue,
  canVerify,
  isStaff,
  busy,
  onClose,
  onAction,
  onMessage,
}: {
  report: Report
  rescuers: Rescuer[]
  canRescue: boolean
  canVerify: boolean
  isStaff: boolean
  busy: boolean
  onClose: () => void
  onAction: (action: () => Promise<unknown>, success: string) => Promise<void>
  onMessage: () => void
}) {
  const [assignTo, setAssignTo] = useState('')
  const [reason, setReason] = useState('')
  const [rescueNotes, setRescueNotes] = useState(report.rescueNotes ?? '')
  const [proofFiles, setProofFiles] = useState<File[]>([])
  const [verifyNotes, setVerifyNotes] = useState(report.verification?.notes ?? '')
  const [rescueOpen, setRescueOpen] = useState(false)
  const open = !['rescued', 'closed', 'rejected'].includes(report.status)

  async function rescue() {
    const rescueProofImages = await Promise.all(
      proofFiles.map(async (file) => (await api.uploadImage(file, 'reports')).url)
    )
    await onAction(
      () =>
        api.rescueReport(report._id, {
          rescueNotes: rescueNotes || undefined,
          rescueProofImages,
        }),
      'Marked as rescued. An animal record was created with the rescue proof.'
    )
    setRescueOpen(false)
    setProofFiles([])
  }

  return (
    <Modal
      title={`${report.animalType === 'cat' ? 'Cat' : 'Dog'} report`}
      subtitle={`Reported ${formatDateTime(report.createdAt)}`}
      onClose={onClose}
      wide
    >
      <div className="detail-grid">
        <div>
          <p>
            <strong>Status:</strong> <StatusPill value={report.status} />
          </p>
          <p>
            <strong>Priority:</strong>{' '}
            <span className={`pill priority-${report.priority ?? 'medium'}`}>
              {label(report.priority)}
            </span>
          </p>
          <p>
            <strong>Location:</strong> {report.location}
          </p>
          <p>
            <strong>Barangay:</strong> {typeof report.barangayId === 'object' ? report.barangayId.name : '—'}
          </p>
          <p>
            <strong>Reported by:</strong> {refLabel(report.reporterId)}
          </p>
          <p>
            <strong>Assigned to:</strong> {refLabel(report.assignedTo)}
          </p>
          <p>
            <strong>Verification:</strong>{' '}
            <span className={`pill status-${report.verification?.status ?? 'unverified'}`}>
              {label(report.verification?.status ?? 'unverified')}
            </span>
            {report.verification?.notes ? (
              <span className="muted small"> · {report.verification.notes}</span>
            ) : null}
          </p>
          {canRescue ? (
            <p>
              <strong>Contact:</strong> {report.contactNumber ?? 'Not provided'}
            </p>
          ) : null}
          <p className="muted">{report.description}</p>
          <ImageStrip urls={report.images} />

          {report.rescueNotes ? (
            <div className="info-block">
              <h3>Rescue notes</h3>
              <p>{report.rescueNotes}</p>
            </div>
          ) : null}
          {report.rescueProofImages?.length ? (
            <div className="info-block">
              <h3>Rescue proof</h3>
              <ImageStrip urls={report.rescueProofImages} />
            </div>
          ) : null}
        </div>

        <div className="action-panel">
          <h3>Actions</h3>
          <div className="stack">
            <button className="btn btn-ghost" onClick={onMessage}>
              💬 Message about this report
            </button>

            {canVerify ? (
              <div className="nested-panel stack">
                <h4>Barangay verification</h4>
                <Field label="Verification notes">
                  <textarea
                    rows={2}
                    value={verifyNotes}
                    onChange={(event) => setVerifyNotes(event.target.value)}
                  />
                </Field>
                <div className="row-actions">
                  <button
                    className="btn btn-primary btn-small"
                    disabled={busy}
                    onClick={() =>
                      onAction(
                        () => api.verifyReport(report._id, 'verified', verifyNotes),
                        'Report verified.'
                      )
                    }
                  >
                    ✅ Verify
                  </button>
                  <button
                    className="btn btn-danger btn-small"
                    disabled={busy}
                    onClick={() =>
                      onAction(
                        () => api.verifyReport(report._id, 'flagged', verifyNotes),
                        'Report flagged for follow-up.'
                      )
                    }
                  >
                    ⚠ Flag
                  </button>
                </div>
              </div>
            ) : null}

            {!canRescue ? (
              <p className="muted small">
                Staff and rescuers handle these reports. You will be notified when this one is rescued.
              </p>
            ) : (
              <>
                {open ? (
                  <>
                    {isStaff ? (
                      <Field label="Assign to rescuer">
                        <select value={assignTo} onChange={(event) => setAssignTo(event.target.value)}>
                          <option value="">Choose a rescuer…</option>
                          {rescuers.map((rescuer) => (
                            <option key={rescuer._id} value={rescuer._id}>
                              {rescuer.fullName} · {rescuer.role}
                            </option>
                          ))}
                        </select>
                      </Field>
                    ) : null}
                    <button
                      className="btn btn-primary"
                      disabled={busy}
                      onClick={() =>
                        onAction(
                          () => api.assignReport(report._id, assignTo || undefined),
                          assignTo ? 'Report assigned.' : 'You claimed this report.'
                        )
                      }
                    >
                      {isStaff && assignTo ? 'Assign report' : 'Claim this report'}
                    </button>

                    {rescueOpen ? (
                      <div className="nested-panel stack">
                        <h4>Rescue completion</h4>
                        <Field label="Rescue notes">
                          <textarea
                            rows={3}
                            placeholder="Condition of the animal, where it was taken, who assisted…"
                            value={rescueNotes}
                            onChange={(event) => setRescueNotes(event.target.value)}
                          />
                        </Field>
                        <Field label="Rescue proof photos" hint="Optional. Stored with the animal record.">
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            onChange={(event) => setProofFiles(Array.from(event.target.files ?? []))}
                          />
                        </Field>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn-ghost btn-small"
                            onClick={() => setRescueOpen(false)}
                          >
                            Cancel
                          </button>
                          <button
                            className="btn btn-primary btn-small"
                            disabled={busy}
                            onClick={() => void rescue()}
                          >
                            {busy ? 'Saving…' : 'Confirm rescue'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        className="btn btn-ghost"
                        disabled={busy}
                        onClick={() => setRescueOpen(true)}
                      >
                        🚑 Mark as rescued
                      </button>
                    )}

                    <Field label="Reason for rejection">
                      <input value={reason} onChange={(event) => setReason(event.target.value)} />
                    </Field>
                    <button
                      className="btn btn-ghost"
                      disabled={busy}
                      onClick={() =>
                        onAction(() => api.rejectReport(report._id, reason), 'Report rejected.')
                      }
                    >
                      Reject report
                    </button>
                  </>
                ) : null}
                {report.status !== 'closed' ? (
                  <button
                    className="btn btn-ghost"
                    disabled={busy}
                    onClick={() => onAction(() => api.closeReport(report._id), 'Report closed.')}
                  >
                    Close report
                  </button>
                ) : null}
              </>
            )}
          </div>
        </div>
      </div>
    </Modal>
  )
}
