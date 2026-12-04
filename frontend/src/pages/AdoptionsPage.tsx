import { type FormEvent, useEffect, useState } from 'react'
import { api, ApiError, refLabel } from '../api'
import {
  AdoptionTimeline,
  ErrorBanner,
  Field,
  formatDate,
  formatDateTime,
  label,
  Modal,
  money,
  PageHeader,
  StatusPill,
  toDateTimeLocal,
} from '../components/ui'
import { useResource } from '../hooks'
import { isStaff, type View } from '../roles'
import type { Adoption, AdoptionStatus, ApplicationForm, Role } from '../types'

interface AdoptionsPageProps {
  role: Role
  focusId?: string
  onNavigate: (view: View, id?: string) => void
}

const STATUS_OPTIONS: AdoptionStatus[] = [
  'inquiry',
  'application_submitted',
  'approved',
  'home_visit_scheduled',
  'home_visit_completed',
  'adopted',
  'rejected',
  'cancelled',
]

function animalName(adoption: Adoption) {
  if (!adoption.animalId || typeof adoption.animalId === 'string') return 'Animal'
  return adoption.animalId.name ?? `${label(adoption.animalId.type)} in care`
}

export default function AdoptionsPage({ role, focusId, onNavigate }: AdoptionsPageProps) {
  const [status, setStatus] = useState('')
  const [mineOnly, setMineOnly] = useState(!isStaff(role))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [formId, setFormId] = useState<string | null>(null)

  const { data, loading, error: loadError, reload } = useResource(
    async () => {
      const [adoptions, animals] = await Promise.all([
        api.adoptions({ status: status || undefined, mine: mineOnly || undefined }),
        api.animals({ status: 'available_for_adoption', limit: 100 }),
      ])
      return { adoptions: adoptions.adoptions, animals: animals.animals }
    },
    [role, status, mineOnly]
  )

  useEffect(() => {
    if (focusId) setSelectedId(focusId)
  }, [focusId])

  const adoptions = data?.adoptions ?? []
  const selected = adoptions.find((item) => item._id === selectedId) ?? null
  const formTarget = adoptions.find((item) => item._id === formId) ?? null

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
        title={isStaff(role) ? 'Adoption applications' : 'My adoptions'}
        subtitle={
          isStaff(role)
            ? 'Move each application through the approved workflow: application, approval, home visit and adoption.'
            : 'Follow your applications from inquiry to adoption.'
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
        {isStaff(role) ? (
          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={mineOnly}
              onChange={(event) => setMineOnly(event.target.checked)}
            />
            Only my applications
          </label>
        ) : null}
      </section>

      <ErrorBanner message={error ?? loadError} />
      {message ? <p className="alert success">{message}</p> : null}

      {loading ? (
        <p className="muted">Loading applications…</p>
      ) : adoptions.length === 0 ? (
        <div className="card empty-state">
          <span aria-hidden="true">🏡</span>
          <h2>No applications found</h2>
          <p className="muted">
            {isStaff(role)
              ? 'New inquiries and applications will show up here.'
              : 'Browse the animals page and express interest in a pet to get started.'}
          </p>
        </div>
      ) : (
        <section className="card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Animal</th>
                  <th>{isStaff(role) ? 'Applicant' : 'Submitted'}</th>
                  <th>Application form</th>
                  <th>Home visit</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {adoptions.map((item) => (
                  <tr key={item._id}>
                    <td>{animalName(item)}</td>
                    <td>
                      {isStaff(role) ? refLabel(item.adopterId) : formatDate(item.createdAt)}
                    </td>
                    <td>{item.applicationForm ? 'Submitted ✓' : 'Not yet submitted'}</td>
                    <td>{item.homeVisitDate ? formatDateTime(item.homeVisitDate) : '—'}</td>
                    <td>
                      <StatusPill value={item.status} />
                    </td>
                    <td>
                      <button className="link-btn" onClick={() => setSelectedId(item._id)}>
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

      {selected ? (
        <AdoptionDetailModal
          adoption={selected}
          isStaff={isStaff(role)}
          busy={busy}
          onClose={() => setSelectedId(null)}
          onAction={runAction}
          onFillForm={() => setFormId(selected._id)}
          onMessage={() => onNavigate('messages', `adoption:${selected._id}`)}
        />
      ) : null}

      {formTarget ? (
        <ApplicationFormModal
          adoption={formTarget}
          busy={busy}
          onClose={() => setFormId(null)}
          onSubmit={(form) =>
            runAction(
              () => api.submitApplication(formTarget._id, form as unknown as ApplicationForm),
              'Application submitted for review.'
            ).then(() => {
              setFormId(null)
              setSelectedId(formTarget._id)
            })
          }
        />
      ) : null}
    </div>
  )
}

function AdoptionDetailModal({
  adoption,
  isStaff,
  busy,
  onClose,
  onAction,
  onFillForm,
  onMessage,
}: {
  adoption: Adoption
  isStaff: boolean
  busy: boolean
  onClose: () => void
  onAction: (action: () => Promise<unknown>, success: string) => Promise<void>
  onFillForm: () => void
  onMessage: () => void
}) {
  const [visitDate, setVisitDate] = useState(toDateTimeLocal(adoption.homeVisitDate))
  const [visitNotes, setVisitNotes] = useState(adoption.homeVisitNotes ?? '')
  const [reason, setReason] = useState('')
  const [recordsOpen, setRecordsOpen] = useState(false)
  const [fee, setFee] = useState(
    adoption.adoptionFee === undefined ? '' : String(adoption.adoptionFee)
  )
  const [feePaid, setFeePaid] = useState(Boolean(adoption.feePaidAt))
  const [contractSigned, setContractSigned] = useState(Boolean(adoption.contractSignedAt))
  const [contractNotes, setContractNotes] = useState(adoption.contractNotes ?? '')
  const [pickupDate, setPickupDate] = useState(toDateTimeLocal(adoption.pickupDate))
  const [pickupLocation, setPickupLocation] = useState(adoption.pickupLocation ?? '')
  const [followUpDate, setFollowUpDate] = useState(toDateTimeLocal(adoption.followUpDate))
  const [followUpNotes, setFollowUpNotes] = useState(adoption.followUpNotes ?? '')

  const closed = ['adopted', 'rejected', 'cancelled'].includes(adoption.status)

  function saveRecords() {
    void onAction(
      () =>
        api.updateAdoptionRecords(adoption._id, {
          adoptionFee: fee === '' ? undefined : Number(fee),
          feePaid,
          contractSigned,
          contractNotes: contractNotes || undefined,
          pickupDate: pickupDate ? new Date(pickupDate).toISOString() : undefined,
          pickupLocation: pickupLocation || undefined,
          followUpDate: followUpDate ? new Date(followUpDate).toISOString() : undefined,
          followUpNotes: followUpNotes || undefined,
        }),
      'Adoption paperwork and follow-up saved.'
    )
  }

  return (
    <Modal
      title={`Adoption application · ${animalName(adoption)}`}
      subtitle={`Started ${formatDate(adoption.createdAt)}`}
      onClose={onClose}
      wide
    >
      <AdoptionTimeline status={adoption.status} />

      <div className="detail-grid">
        <div className="stack">
          <p>
            <strong>Status:</strong> <StatusPill value={adoption.status} />
          </p>
          <p>
            <strong>Applicant:</strong> {refLabel(adoption.adopterId)}
          </p>
          <p>
            <strong>Approved by:</strong> {refLabel(adoption.approvedBy)}
          </p>
          <p>
            <strong>Home visit:</strong> {formatDateTime(adoption.homeVisitDate)}
          </p>
          {adoption.homeVisitNotes ? (
            <p>
              <strong>Visit notes:</strong> {adoption.homeVisitNotes}
            </p>
          ) : null}
          <p>
            <strong>Visit acknowledged:</strong>{' '}
            {adoption.homeVisitAcknowledgedAt
              ? formatDateTime(adoption.homeVisitAcknowledgedAt)
              : 'Not yet'}
          </p>
          {adoption.rejectionReason ? (
            <p className="muted">Reason: {adoption.rejectionReason}</p>
          ) : null}

          <div className="info-block">
            <h3>Adoption paperwork</h3>
            <dl className="detail-list">
              <div>
                <dt>Adoption fee</dt>
                <dd>
                  {money(adoption.adoptionFee)} ·{' '}
                  {adoption.feePaidAt ? `paid ${formatDate(adoption.feePaidAt)}` : 'unpaid'}
                </dd>
              </div>
              <div>
                <dt>Contract</dt>
                <dd>
                  {adoption.contractSignedAt
                    ? `signed ${formatDate(adoption.contractSignedAt)}`
                    : 'not signed'}
                  {adoption.contractNotes ? ` · ${adoption.contractNotes}` : ''}
                </dd>
              </div>
              <div>
                <dt>Pickup</dt>
                <dd>
                  {adoption.pickupDate ? formatDateTime(adoption.pickupDate) : 'not scheduled'}
                  {adoption.pickupLocation ? ` · ${adoption.pickupLocation}` : ''}
                </dd>
              </div>
              <div>
                <dt>Follow-up</dt>
                <dd>
                  {adoption.followUpDate ? formatDate(adoption.followUpDate) : 'not scheduled'}
                  {adoption.followUpNotes ? ` · ${adoption.followUpNotes}` : ''}
                </dd>
              </div>
            </dl>
          </div>

          <div className="info-block">
            <h3>Application form</h3>
            {adoption.applicationForm ? (
              <dl className="detail-list">
                {Object.entries(adoption.applicationForm).map(([key, value]) => (
                  <div key={key}>
                    <dt>{key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())}</dt>
                    <dd>{String(value ?? '—')}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="muted small">The adopter has not submitted the application form yet.</p>
            )}
          </div>
        </div>

        <div className="action-panel">
          <h3>Next step</h3>
          <div className="stack">
            <button className="btn btn-ghost" onClick={onMessage}>
              💬 Message the adopter / staff
            </button>

            {!isStaff && adoption.status === 'inquiry' ? (
              <button className="btn btn-primary" onClick={onFillForm} disabled={busy}>
                Fill in application form
              </button>
            ) : null}

            {!isStaff && adoption.status === 'home_visit_completed' ? (
              adoption.homeVisitAcknowledgedAt ? (
                <p className="muted small">
                  You acknowledged this home visit on{' '}
                  {formatDateTime(adoption.homeVisitAcknowledgedAt)}. Staff can now finalize.
                </p>
              ) : (
                <button
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={() =>
                    onAction(
                      () => api.acknowledgeVisit(adoption._id),
                      'Home visit acknowledged. Thank you!'
                    )
                  }
                >
                  ✅ Acknowledge completed home visit
                </button>
              )
            ) : null}

            {!isStaff && !closed ? (
              <button
                className="btn btn-ghost"
                disabled={busy}
                onClick={() =>
                  onAction(() => api.cancelAdoption(adoption._id), 'Application cancelled.')
                }
              >
                Cancel my application
              </button>
            ) : null}

            {isStaff && !closed ? (
              <>
                {adoption.status === 'application_submitted' ? (
                  <button
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() =>
                      onAction(() => api.approveAdoption(adoption._id), 'Application approved.')
                    }
                  >
                    ✅ Approve application
                  </button>
                ) : null}

                {adoption.status === 'approved' ? (
                  <>
                    <Field label="Schedule home visit">
                      <input
                        type="datetime-local"
                        value={visitDate}
                        onChange={(event) => setVisitDate(event.target.value)}
                      />
                    </Field>
                    <button
                      className="btn btn-primary"
                      disabled={busy || !visitDate}
                      onClick={() =>
                        onAction(
                          () =>
                            api.scheduleVisit(
                              adoption._id,
                              new Date(visitDate).toISOString()
                            ),
                          'Home visit scheduled.'
                        )
                      }
                    >
                      📅 Schedule visit
                    </button>
                  </>
                ) : null}

                {adoption.status === 'home_visit_scheduled' ? (
                  <>
                    <Field label="Visit notes">
                      <textarea
                        rows={3}
                        value={visitNotes}
                        onChange={(event) => setVisitNotes(event.target.value)}
                      />
                    </Field>
                    <button
                      className="btn btn-primary"
                      disabled={busy}
                      onClick={() =>
                        onAction(
                          () => api.completeVisit(adoption._id, visitNotes),
                          'Home visit completed.'
                        )
                      }
                    >
                      Complete home visit
                    </button>
                  </>
                ) : null}

                {adoption.status === 'home_visit_completed' ? (
                  <>
                    <button
                      className="btn btn-primary"
                      disabled={busy || !adoption.homeVisitAcknowledgedAt}
                      onClick={() =>
                        onAction(() => api.finalizeAdoption(adoption._id), 'Adoption finalized! 🎉')
                      }
                    >
                      🎉 Finalize adoption
                    </button>
                    {!adoption.homeVisitAcknowledgedAt ? (
                      <p className="muted small">
                        Waiting for the adopter to acknowledge the home visit before finalizing.
                      </p>
                    ) : null}
                  </>
                ) : null}

                <Field label="Reason if rejecting">
                  <input value={reason} onChange={(event) => setReason(event.target.value)} />
                </Field>
                <button
                  className="btn btn-ghost"
                  disabled={busy}
                  onClick={() =>
                    onAction(
                      () => api.rejectAdoption(adoption._id, reason),
                      'Application rejected.'
                    )
                  }
                >
                  Reject application
                </button>
              </>
            ) : null}

            {isStaff ? (
              <div className="nested-panel stack">
                <div className="section-head">
                  <h4>Fee, contract & follow-up</h4>
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => setRecordsOpen((open) => !open)}
                  >
                    {recordsOpen ? 'Hide' : 'Edit'}
                  </button>
                </div>
                {recordsOpen ? (
                  <>
                    <div className="form-grid">
                      <Field label="Adoption fee (PHP)">
                        <input
                          type="number"
                          min="0"
                          value={fee}
                          onChange={(event) => setFee(event.target.value)}
                        />
                      </Field>
                      <Field label="Pickup location">
                        <input
                          value={pickupLocation}
                          onChange={(event) => setPickupLocation(event.target.value)}
                        />
                      </Field>
                    </div>
                    <label className="checkbox-field">
                      <input
                        type="checkbox"
                        checked={feePaid}
                        onChange={(event) => setFeePaid(event.target.checked)}
                      />
                      Adoption fee paid
                    </label>
                    <label className="checkbox-field">
                      <input
                        type="checkbox"
                        checked={contractSigned}
                        onChange={(event) => setContractSigned(event.target.checked)}
                      />
                      Adoption contract signed
                    </label>
                    <Field label="Contract notes">
                      <input
                        value={contractNotes}
                        onChange={(event) => setContractNotes(event.target.value)}
                      />
                    </Field>
                    <div className="form-grid">
                      <Field label="Pickup date">
                        <input
                          type="datetime-local"
                          value={pickupDate}
                          onChange={(event) => setPickupDate(event.target.value)}
                        />
                      </Field>
                      <Field label="Follow-up date">
                        <input
                          type="datetime-local"
                          value={followUpDate}
                          onChange={(event) => setFollowUpDate(event.target.value)}
                        />
                      </Field>
                    </div>
                    <Field label="Follow-up notes">
                      <textarea
                        rows={2}
                        value={followUpNotes}
                        onChange={(event) => setFollowUpNotes(event.target.value)}
                      />
                    </Field>
                    <button
                      type="button"
                      className="btn btn-primary btn-small"
                      disabled={busy}
                      onClick={saveRecords}
                    >
                      {busy ? 'Saving…' : 'Save paperwork'}
                    </button>
                  </>
                ) : null}
              </div>
            ) : null}

            {closed ? (
              <p className="muted small">This application is closed. No further action is needed.</p>
            ) : null}
          </div>
        </div>
      </div>
    </Modal>
  )
}


interface ApplicationFormState {
  fullName: string
  age: string
  address: string
  phoneNumber: string
  occupation: string
  householdMembers: string
  hasOtherPets: string
  experienceWithPets: string
  reasonForAdoption: string
  agreeToHomeVisit: boolean
}

function ApplicationFormModal({
  adoption,
  busy,
  onClose,
  onSubmit,
}: {
  adoption: Adoption
  busy: boolean
  onClose: () => void
  onSubmit: (form: ApplicationFormState) => void
}) {
  const [form, setForm] = useState<ApplicationFormState>({
    fullName: '',
    age: '',
    address: '',
    phoneNumber: '',
    occupation: '',
    householdMembers: '',
    hasOtherPets: '',
    experienceWithPets: '',
    reasonForAdoption: '',
    agreeToHomeVisit: false,
  })

  function set<K extends keyof ApplicationFormState>(key: K, value: ApplicationFormState[K]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSubmit(form)
  }

  return (
    <Modal
      title="Adoption application"
      subtitle={`Tell us why you would be a good home for ${animalName(adoption)}.`}
      onClose={onClose}
      wide
    >
      <form className="stack" onSubmit={submit}>
        <div className="form-grid">
          <Field label="Full name">
            <input required value={form.fullName} onChange={(e) => set('fullName', e.target.value)} />
          </Field>
          <Field label="Age">
            <input required value={form.age} onChange={(e) => set('age', e.target.value)} />
          </Field>
          <Field label="Phone number">
            <input required value={form.phoneNumber} onChange={(e) => set('phoneNumber', e.target.value)} />
          </Field>
          <Field label="Occupation">
            <input value={form.occupation} onChange={(e) => set('occupation', e.target.value)} />
          </Field>
        </div>
        <Field label="Home address">
          <input required value={form.address} onChange={(e) => set('address', e.target.value)} />
        </Field>
        <div className="form-grid">
          <Field label="Household members">
            <input value={form.householdMembers} onChange={(e) => set('householdMembers', e.target.value)} />
          </Field>
          <Field label="Other pets at home?">
            <select value={String(form.hasOtherPets)} onChange={(e) => set('hasOtherPets', e.target.value)}>
              <option value="">Select…</option>
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </select>
          </Field>
        </div>
        <Field label="Experience with pets">
          <textarea rows={2} value={form.experienceWithPets} onChange={(e) => set('experienceWithPets', e.target.value)} />
        </Field>
        <Field label="Why do you want to adopt?">
          <textarea rows={3} required value={form.reasonForAdoption} onChange={(e) => set('reasonForAdoption', e.target.value)} />
        </Field>
        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={Boolean(form.agreeToHomeVisit)}
            onChange={(e) => set('agreeToHomeVisit', e.target.checked)}
          />
          I agree to a home visit before the adoption is finalized.
        </label>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Submitting…' : 'Submit application'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
