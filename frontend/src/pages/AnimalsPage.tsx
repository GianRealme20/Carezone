import { type FormEvent, useEffect, useState } from 'react'
import { api, ApiError, refLabel, type AnimalPayload, type VaccinationPayload } from '../api'
import {
  EmptyState,
  ErrorBanner,
  Field,
  formatDate,
  ImageStrip,
  label,
  Modal,
  PageHeader,
  StatusPill,
} from '../components/ui'
import { useResource } from '../hooks'
import { isRescueTeam, isStaff, type View } from '../roles'
import type { Animal, AnimalStatus, Barangay, MedicalRecord, Role, VaccinationDueResponse } from '../types'

interface AnimalsPageProps {
  role: Role
  focusId?: string
  onNavigate: (view: View, id?: string) => void
}

const STATUS_OPTIONS: AnimalStatus[] = [
  'reported',
  'rescued',
  'under_care',
  'available_for_adoption',
  'adopted',
  'fostered',
  'deceased',
]

function animalTitle(animal: Animal) {
  return animal.name?.trim() || (animal.type === 'cat' ? 'Unnamed cat' : 'Unnamed dog')
}

export default function AnimalsPage({ role, focusId, onNavigate }: AnimalsPageProps) {
  const [type, setType] = useState('')
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editing, setEditing] = useState<Animal | 'new' | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const { data, loading, error: loadError, reload } = useResource(
    async () => {
      const [animals, barangays] = await Promise.all([
        api.animals({
          type: type || undefined,
          status: status || undefined,
          search: search.trim() || undefined,
          limit: 100,
        }),
        api.barangays(),
      ])
      return { animals: animals.animals, barangays: barangays.barangays }
    },
    [type, status, search]
  )

  const vaccination = useResource<VaccinationDueResponse | null>(
    () => (isStaff(role) ? api.vaccinationDue(30) : Promise.resolve(null)),
    [role]
  )

  useEffect(() => {
    if (focusId) setSelectedId(focusId)
  }, [focusId])

  const animals = data?.animals ?? []
  const barangays = data?.barangays ?? []
  const selected = animals.find((animal) => animal._id === selectedId) ?? null
  const dueAnimals = vaccination.data?.animals ?? []
  const vaccinationSummary = vaccination.data?.summary

  async function runAction(action: () => Promise<unknown>, success: string) {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await action()
      setMessage(success)
      reload()
      vaccination.reload()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'The action could not be completed.')
    } finally {
      setBusy(false)
    }
  }

  async function adopt(animal: Animal) {
    setBusy(true)
    setError(null)
    try {
      const response = await api.inquire(animal._id)
      setSelectedId(null)
      onNavigate('adoptions', response.adoption._id)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start the adoption.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack-lg">
      <PageHeader
        title={role === 'adopter' || role === 'public' ? 'Find a companion' : 'Animal records'}
        subtitle={
          role === 'adopter' || role === 'public'
            ? 'Every pet here is looking for a loving home.'
            : 'Track rescued animals, medical care, foster placements and adoption status.'
        }
        actions={
          isStaff(role) ? (
            <button className="btn btn-primary" onClick={() => setEditing('new')}>
              + Add animal
            </button>
          ) : null
        }
      />

      {isStaff(role) && vaccinationSummary && vaccinationSummary.due > 0 ? (
        <section className="card attention-panel">
          <div className="section-head">
            <h2>Vaccination reminders</h2>
            <span className={`pill ${vaccinationSummary.overdue > 0 ? 'status-rejected' : 'status-pending'}`}>
              {vaccinationSummary.overdue > 0
                ? `${vaccinationSummary.overdue} overdue`
                : `${vaccinationSummary.due} due soon`}
            </span>
          </div>
          <ul className="simple-list">
            {dueAnimals.slice(0, 6).map((animal) => {
              const overdue =
                animal.vaccinationDueDate !== undefined &&
                new Date(animal.vaccinationDueDate).getTime() < Date.now()
              return (
                <li key={animal._id}>
                  <button className="link-btn" onClick={() => setSelectedId(animal._id)}>
                    {animalTitle(animal)}
                  </button>
                  <span className={`pill ${overdue ? 'status-rejected' : 'status-pending'}`}>
                    {overdue ? 'Overdue' : 'Due'} {formatDate(animal.vaccinationDueDate)}
                  </span>
                </li>
              )
            })}
          </ul>
          {dueAnimals.length > 6 ? (
            <p className="muted small">And {dueAnimals.length - 6} more on the operations calendar.</p>
          ) : null}
        </section>
      ) : null}

      <section className="card filters">
        <label className="field">
          <span>Search by name</span>
          <input
            type="search"
            placeholder="e.g. Mingming"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label className="field">
          <span>Type</span>
          <select value={type} onChange={(event) => setType(event.target.value)}>
            <option value="">All animals</option>
            <option value="cat">Cats</option>
            <option value="dog">Dogs</option>
          </select>
        </label>
        <label className="field">
          <span>Status</span>
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">Any status</option>
            {STATUS_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {label(option)}
              </option>
            ))}
          </select>
        </label>
      </section>

      <ErrorBanner message={error ?? loadError} />
      {message ? <p className="alert success">{message}</p> : null}

      {loading ? (
        <p className="muted">Loading animals…</p>
      ) : animals.length === 0 ? (
        <EmptyState title="No animals found" message="Try a different search term or clear the filters." />
      ) : (
        <section className="animal-grid">
          {animals.map((animal) => (
            <article key={animal._id} className="animal-card">
              <div className="animal-media">
                {animal.images?.[0] ? (
                  <img src={animal.images[0]} alt={animalTitle(animal)} loading="lazy" />
                ) : (
                  <span className="animal-placeholder" aria-hidden="true">
                    {animal.type === 'cat' ? '🐱' : '🐶'}
                  </span>
                )}
              </div>
              <div className="animal-body">
                <div className="animal-head">
                  <h2>{animalTitle(animal)}</h2>
                  <StatusPill value={animal.status} />
                </div>
                <p className="muted small">
                  {[
                    animal.breed,
                    animal.age,
                    animal.gender && animal.gender !== 'unknown' ? animal.gender : null,
                    animal.color,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'No details recorded'}
                </p>
                {animal.description ? <p className="animal-desc">{animal.description}</p> : null}
                <p className="animal-location">
                  📍 {animal.location || (typeof animal.barangayId === 'object' ? animal.barangayId.name : null) || 'Location not recorded'}
                </p>
                <div className="card-actions">
                  <button className="btn btn-ghost btn-small" onClick={() => setSelectedId(animal._id)}>
                    View details
                  </button>
                  {animal.status === 'available_for_adoption' && !isStaff(role) ? (
                    <button className="btn btn-primary btn-small" disabled={busy} onClick={() => void adopt(animal)}>
                      Adopt me
                    </button>
                  ) : null}
                  {isStaff(role) ? (
                    <button className="btn btn-ghost btn-small" onClick={() => setEditing(animal)}>
                      Edit
                    </button>
                  ) : null}
                </div>
              </div>
            </article>
          ))}
        </section>
      )}

      {selected ? (
        <AnimalDetailModal
          animal={selected}
          role={role}
          busy={busy}
          onClose={() => setSelectedId(null)}
          onAction={runAction}
          onEdit={() => {
            setEditing(selected)
            setSelectedId(null)
          }}
          onAdopt={() => void adopt(selected)}
          onMedical={(animalId) => onNavigate('medical', animalId)}
        />
      ) : null}

      {editing ? (
        <AnimalFormModal
          animal={editing === 'new' ? null : editing}
          barangays={barangays}
          busy={busy}
          onClose={() => setEditing(null)}
          onSave={async (payload) => {
            if (editing === 'new') {
              await runAction(
                () => api.createAnimal(payload as AnimalPayload),
                'Animal added to the system.'
              )
            } else {
              await runAction(
                () => api.updateAnimal(editing._id, payload as AnimalPayload),
                'Animal record updated.'
              )
            }
            setEditing(null)
          }}
          onDelete={
            editing === 'new'
              ? undefined
              : async () => {
                  if (!window.confirm('Delete this animal record permanently?')) return
                  await runAction(() => api.deleteAnimal(editing._id), 'Animal record deleted.')
                  setEditing(null)
                  setSelectedId(null)
                }
          }
        />
      ) : null}
    </div>
  )
}

function AnimalDetailModal({
  animal,
  role,
  busy,
  onClose,
  onAction,
  onEdit,
  onAdopt,
  onMedical,
}: {
  animal: Animal
  role: Role
  busy: boolean
  onClose: () => void
  onAction: (action: () => Promise<unknown>, success: string) => Promise<void>
  onEdit: () => void
  onAdopt: () => void
  onMedical: (animalId: string) => void
}) {
  const [records, setRecords] = useState<MedicalRecord[]>([])
  const canPublish = isRescueTeam(role) && animal.status !== 'available_for_adoption'

  useEffect(() => {
    let cancelled = false
    api
      .medicalRecords({ animalId: animal._id })
      .then((response) => {
        if (!cancelled) setRecords(response.records)
      })
      .catch(() => {
        if (!cancelled) setRecords([])
      })
    return () => {
      cancelled = true
    }
  }, [animal._id])

  return (
    <Modal
      title={animalTitle(animal)}
      subtitle={`In the system since ${formatDate(animal.createdAt)}`}
      onClose={onClose}
      wide
    >
      <div className="detail-grid">
        <div className="stack">
          <ImageStrip urls={animal.images} />
          <p>
            <strong>Status:</strong> <StatusPill value={animal.status} />
          </p>
          <p>
            <strong>Type:</strong> {label(animal.type)} · {animal.breed || 'Mixed'} · {animal.age || 'Age unknown'}
          </p>
          <p>
            <strong>Location:</strong>{' '}
            {animal.location ||
              (typeof animal.barangayId === 'object' ? animal.barangayId.name : '—')}
          </p>
          <p>
            <strong>Rescued by:</strong> {refLabel(animal.rescuedBy)}
          </p>
          <p>
            <strong>Vaccinated:</strong> {animal.isVaccinated ? 'Yes' : 'No'} ·{' '}
            <strong>Spayed/neutered:</strong> {animal.isSpayedNeutered ? 'Yes' : 'No'}
          </p>
          {animal.vaccinationDueDate ? (
            <p>
              <strong>Next vaccination:</strong> {formatDate(animal.vaccinationDueDate)}{' '}
              {new Date(animal.vaccinationDueDate).getTime() < Date.now() ? (
                <span className="pill status-rejected">Overdue</span>
              ) : null}
            </p>
          ) : null}
          {animal.rescueNotes ? (
            <p>
              <strong>Rescue notes:</strong> {animal.rescueNotes}
            </p>
          ) : null}
          {animal.rescueProofImages?.length ? (
            <div className="info-block">
              <h3>Rescue proof</h3>
              <ImageStrip urls={animal.rescueProofImages} />
            </div>
          ) : null}
          {animal.description ? <p className="muted">{animal.description}</p> : null}

          <div className="info-block">
            <h3>Medical history</h3>
            {records.length === 0 ? (
              <p className="muted small">No medical records yet.</p>
            ) : (
              <ul className="simple-list">
                {records.map((record) => (
                  <li key={record._id}>
                    <strong>{record.diagnosis || 'Check-up'}</strong>
                    <span className="muted small"> · {formatDate(record.createdAt)}</span>
                    {record.treatment ? <p className="muted small">{record.treatment}</p> : null}
                  </li>
                ))}
              </ul>
            )}
            {isStaff(role) ? (
              <button className="link-btn" onClick={() => onMedical(animal._id)}>
                Open medical records →
              </button>
            ) : null}
          </div>
        </div>

        <div className="action-panel">
          <h3>Actions</h3>
          <div className="stack">
            {animal.status === 'available_for_adoption' && !isStaff(role) ? (
              <button className="btn btn-primary" disabled={busy} onClick={onAdopt}>
                💛 I want to adopt
              </button>
            ) : null}
            {canPublish ? (
              <button
                className="btn btn-primary"
                disabled={busy}
                onClick={() =>
                  onAction(() => api.publishAnimal(animal._id), 'Animal published for adoption.')
                }
              >
                Publish for adoption
              </button>
            ) : null}
            {isStaff(role) ? (
              <VaccinationForm animalId={animal._id} onAction={onAction} busy={busy} />
            ) : null}
            {isStaff(role) ? (
              <button className="btn btn-ghost" onClick={onEdit}>
                Edit record
              </button>
            ) : null}
            {!isStaff(role) && animal.status !== 'available_for_adoption' ? (
              <p className="muted small">This animal is not currently available for adoption.</p>
            ) : null}
          </div>
        </div>
      </div>
    </Modal>
  )
}

function AnimalFormModal({
  animal,
  barangays,
  busy,
  onClose,
  onSave,
  onDelete,
}: {
  animal: Animal | null
  barangays: Barangay[]
  busy: boolean
  onClose: () => void
  onSave: (payload: Record<string, unknown>) => Promise<void>
  onDelete?: () => Promise<void>
}) {
  const [form, setForm] = useState({
    name: animal?.name ?? '',
    type: animal?.type ?? 'cat',
    breed: animal?.breed ?? '',
    age: animal?.age ?? '',
    gender: animal?.gender ?? 'unknown',
    color: animal?.color ?? '',
    description: animal?.description ?? '',
    location: animal?.location ?? '',
    barangayId: typeof animal?.barangayId === 'object' ? animal.barangayId._id : '',
    status: animal?.status ?? 'reported',
  })
  const [files, setFiles] = useState<File[]>([])
  const [error, setError] = useState<string | null>(null)

  function set(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    try {
      const uploaded = await Promise.all(
        files.map(async (file) => (await api.uploadImage(file, 'animals')).url)
      )
      const payload: Record<string, unknown> = {
        ...form,
        barangayId: form.barangayId || undefined,
        images: [...(animal?.images ?? []), ...uploaded],
      }
      if (!animal) delete payload.status
      await onSave(payload)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save the animal record.')
    }
  }

  return (
    <Modal
      title={animal ? `Edit ${animalTitle(animal)}` : 'Add an animal'}
      onClose={onClose}
      wide
    >
      <form className="stack" onSubmit={submit}>
        <div className="form-grid">
          <Field label="Name">
            <input value={form.name} onChange={(e) => set('name', e.target.value)} />
          </Field>
          <Field label="Type">
            <select value={form.type} onChange={(e) => set('type', e.target.value)}>
              <option value="cat">Cat</option>
              <option value="dog">Dog</option>
            </select>
          </Field>
          <Field label="Breed">
            <input value={form.breed} onChange={(e) => set('breed', e.target.value)} />
          </Field>
          <Field label="Age">
            <input value={form.age} onChange={(e) => set('age', e.target.value)} />
          </Field>
          <Field label="Gender">
            <select value={form.gender} onChange={(e) => set('gender', e.target.value)}>
              <option value="unknown">Unknown</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </Field>
          <Field label="Color">
            <input value={form.color} onChange={(e) => set('color', e.target.value)} />
          </Field>
        </div>
        <Field label="Description">
          <textarea rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} />
        </Field>
        <div className="form-grid">
          <Field label="Location">
            <input value={form.location} onChange={(e) => set('location', e.target.value)} />
          </Field>
          <Field label="Barangay">
            <select value={form.barangayId} onChange={(e) => set('barangayId', e.target.value)}>
              <option value="">Not specified</option>
              {barangays.map((barangay) => (
                <option key={barangay._id} value={barangay._id}>
                  {barangay.name}
                </option>
              ))}
            </select>
          </Field>
          {animal ? (
            <Field label="Status">
              <select value={form.status} onChange={(e) => set('status', e.target.value)}>
                {STATUS_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {label(option)}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
        </div>
        <Field label="Photos" hint="Add more photos to the existing gallery.">
          <input type="file" accept="image/*" multiple onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
        </Field>
        <ErrorBanner message={error} />
        <div className="modal-actions">
          {onDelete ? (
            <button type="button" className="btn btn-danger" onClick={() => void onDelete()}>
              Delete
            </button>
          ) : null}
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save animal'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function VaccinationForm({
  animalId,
  busy,
  onAction,
}: {
  animalId: string
  busy: boolean
  onAction: (action: () => Promise<unknown>, success: string) => Promise<void>
}) {
  const today = new Date().toISOString().slice(0, 10)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({
    vaccinationDate: today,
    dueDate: '',
    vaccinationType: '',
    veterinarian: '',
    notes: '',
  })

  function set(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const payload: VaccinationPayload = {
      vaccinationDate: form.vaccinationDate
        ? new Date(`${form.vaccinationDate}T00:00:00`).toISOString()
        : undefined,
      dueDate: form.dueDate ? new Date(`${form.dueDate}T00:00:00`).toISOString() : undefined,
      vaccinationType: form.vaccinationType || undefined,
      veterinarian: form.veterinarian || undefined,
      notes: form.notes || undefined,
    }
    await onAction(() => api.recordVaccination(animalId, payload), 'Vaccination recorded.')
    setOpen(false)
  }

  if (!open) {
    return (
      <button className="btn btn-ghost" onClick={() => setOpen(true)}>
        💉 Record vaccination
      </button>
    )
  }

  return (
    <form className="stack nested-panel" onSubmit={submit}>
      <h4>Record vaccination</h4>
      <div className="form-grid">
        <Field label="Given on">
          <input
            type="date"
            required
            value={form.vaccinationDate}
            onChange={(event) => set('vaccinationDate', event.target.value)}
          />
        </Field>
        <Field label="Next due">
          <input
            type="date"
            value={form.dueDate}
            onChange={(event) => set('dueDate', event.target.value)}
          />
        </Field>
      </div>
      <Field label="Vaccine">
        <input
          placeholder="e.g. Anti-rabies"
          value={form.vaccinationType}
          onChange={(event) => set('vaccinationType', event.target.value)}
        />
      </Field>
      <Field label="Veterinarian">
        <input
          value={form.veterinarian}
          onChange={(event) => set('veterinarian', event.target.value)}
        />
      </Field>
      <Field label="Notes">
        <textarea
          rows={2}
          value={form.notes}
          onChange={(event) => set('notes', event.target.value)}
        />
      </Field>
      <div className="row-actions">
        <button type="button" className="btn btn-ghost btn-small" onClick={() => setOpen(false)}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary btn-small" disabled={busy}>
          {busy ? 'Saving…' : 'Save vaccination'}
        </button>
      </div>
    </form>
  )
}
