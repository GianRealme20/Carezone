import { type FormEvent, useEffect, useState } from 'react'
import { api, ApiError, refLabel, type MedicalRecordPayload } from '../api'
import {
  ErrorBanner,
  Field,
  formatDate,
  Modal,
  PageHeader,
} from '../components/ui'
import { useResource } from '../hooks'
import { isStaff } from '../roles'
import type { Animal, MedicalRecord, Role } from '../types'

interface MedicalPageProps {
  role: Role
  focusId?: string
}

function animalName(record: MedicalRecord) {
  if (!record.animalId || typeof record.animalId === 'string') return 'Animal'
  return record.animalId.name ?? 'Unnamed animal'
}

export default function MedicalPage({ role, focusId }: MedicalPageProps) {
  const [animalId, setAnimalId] = useState(focusId ?? '')
  const [editing, setEditing] = useState<MedicalRecord | 'new' | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (focusId) setAnimalId(focusId)
  }, [focusId])

  const { data, loading, error: loadError, reload } = useResource(
    async () => {
      const [records, animals] = await Promise.all([
        api.medicalRecords({ animalId: animalId || undefined, limit: 100 }),
        api.animals({ limit: 100 }),
      ])
      return { records: records.records, animals: animals.animals }
    },
    [animalId]
  )

  const records = data?.records ?? []
  const animals = data?.animals ?? []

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
        title="Medical records"
        subtitle="Vaccinations, treatments and spay/neuter history for every animal."
        actions={
          isStaff(role) ? (
            <button className="btn btn-primary" onClick={() => setEditing('new')}>
              + Add record
            </button>
          ) : null
        }
      />

      <section className="card filters filters-three">
        <label className="field">
          <span>Animal</span>
          <select value={animalId} onChange={(event) => setAnimalId(event.target.value)}>
            <option value="">All animals</option>
            {animals.map((animal) => (
              <option key={animal._id} value={animal._id}>
                {animal.name ?? `${animal.type} in care`}
              </option>
            ))}
          </select>
        </label>
      </section>

      <ErrorBanner message={error ?? loadError} />
      {message ? <p className="alert success">{message}</p> : null}

      {loading ? (
        <p className="muted">Loading medical records…</p>
      ) : records.length === 0 ? (
        <div className="card empty-state">
          <span aria-hidden="true">🩺</span>
          <h2>No medical records</h2>
          <p className="muted">Records added by staff will appear here.</p>
        </div>
      ) : (
        <section className="card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Animal</th>
                  <th>Date</th>
                  <th>Diagnosis</th>
                  <th>Treatment</th>
                  <th>Veterinarian</th>
                  <th>Cost</th>
                  <th>Recorded by</th>
                  {isStaff(role) ? <th /> : null}
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record._id}>
                    <td>{animalName(record)}</td>
                    <td>{formatDate(record.createdAt)}</td>
                    <td>{record.diagnosis ?? '—'}</td>
                    <td>{record.treatment ?? '—'}</td>
                    <td>{record.veterinarian ?? '—'}</td>
                    <td>{record.cost ? `₱${record.cost}` : '—'}</td>
                    <td>{refLabel(record.recordedBy)}</td>
                    {isStaff(role) ? (
                      <td>
                        <div className="row-actions">
                          <button className="link-btn" onClick={() => setEditing(record)}>
                            Edit
                          </button>
                          <button
                            className="link-btn danger"
                            onClick={() => {
                              if (!window.confirm('Delete this medical record?')) return
                              void runAction(
                                () => api.deleteMedicalRecord(record._id),
                                'Medical record deleted.'
                              )
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {editing ? (
        <MedicalFormModal
          record={editing === 'new' ? null : editing}
          animals={animals}
          busy={busy}
          onClose={() => setEditing(null)}
          onSave={async (payload) => {
            if (editing === 'new') {
              await runAction(
                () => api.createMedicalRecord(payload as MedicalRecordPayload),
                'Medical record added.'
              )
            } else {
              await runAction(
                () => api.updateMedicalRecord(editing._id, payload as Partial<MedicalRecordPayload>),
                'Medical record updated.'
              )
            }
            setEditing(null)
          }}
        />
      ) : null}
    </div>
  )
}

function MedicalFormModal({
  record,
  animals,
  busy,
  onClose,
  onSave,
}: {
  record: MedicalRecord | null
  animals: Animal[]
  busy: boolean
  onClose: () => void
  onSave: (payload: Record<string, unknown>) => Promise<void>
}) {
  const [form, setForm] = useState({
    animalId: typeof record?.animalId === 'object' ? record.animalId._id : (record?.animalId as string) ?? animals[0]?._id ?? '',
    veterinarian: record?.veterinarian ?? '',
    diagnosis: record?.diagnosis ?? '',
    treatment: record?.treatment ?? '',
    medications: record?.medications?.join(', ') ?? '',
    vaccinationDate: record?.vaccinationDate?.slice(0, 10) ?? '',
    vaccinationType: record?.vaccinationType ?? '',
    spayNeuterDate: record?.spayNeuterDate?.slice(0, 10) ?? '',
    notes: record?.notes ?? '',
    cost: record?.cost?.toString() ?? '',
  })
  const [error, setError] = useState<string | null>(null)

  function set(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    try {
      const payload: Record<string, unknown> = {
        animalId: form.animalId,
        veterinarian: form.veterinarian || undefined,
        diagnosis: form.diagnosis || undefined,
        treatment: form.treatment || undefined,
        medications: form.medications
          ? form.medications.split(',').map((item) => item.trim()).filter(Boolean)
          : [],
        vaccinationDate: form.vaccinationDate
          ? new Date(form.vaccinationDate).toISOString()
          : undefined,
        vaccinationType: form.vaccinationType || undefined,
        spayNeuterDate: form.spayNeuterDate ? new Date(form.spayNeuterDate).toISOString() : undefined,
        notes: form.notes || undefined,
        cost: form.cost ? Number(form.cost) : undefined,
      }
      if (record) delete payload.animalId
      await onSave(payload)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save the record.')
    }
  }

  return (
    <Modal title={record ? 'Edit medical record' : 'Add medical record'} onClose={onClose} wide>
      <form className="stack" onSubmit={submit}>
        {!record ? (
          <Field label="Animal">
            <select required value={form.animalId} onChange={(e) => set('animalId', e.target.value)}>
              <option value="">Choose an animal…</option>
              {animals.map((animal) => (
                <option key={animal._id} value={animal._id}>
                  {animal.name ?? `${animal.type} in care`}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        <div className="form-grid">
          <Field label="Veterinarian">
            <input value={form.veterinarian} onChange={(e) => set('veterinarian', e.target.value)} />
          </Field>
          <Field label="Diagnosis">
            <input value={form.diagnosis} onChange={(e) => set('diagnosis', e.target.value)} />
          </Field>
          <Field label="Treatment">
            <input value={form.treatment} onChange={(e) => set('treatment', e.target.value)} />
          </Field>
          <Field label="Medications" hint="Separate with commas.">
            <input value={form.medications} onChange={(e) => set('medications', e.target.value)} />
          </Field>
          <Field label="Vaccination date">
            <input type="date" value={form.vaccinationDate} onChange={(e) => set('vaccinationDate', e.target.value)} />
          </Field>
          <Field label="Vaccine type">
            <input value={form.vaccinationType} onChange={(e) => set('vaccinationType', e.target.value)} />
          </Field>
          <Field label="Spay/neuter date">
            <input type="date" value={form.spayNeuterDate} onChange={(e) => set('spayNeuterDate', e.target.value)} />
          </Field>
          <Field label="Cost (PHP)">
            <input type="number" min="0" value={form.cost} onChange={(e) => set('cost', e.target.value)} />
          </Field>
        </div>
        <Field label="Notes">
          <textarea rows={3} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
        </Field>
        <ErrorBanner message={error} />
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save record'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
