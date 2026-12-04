import { type FormEvent, useEffect, useState } from 'react'
import { api, ApiError, refLabel } from '../api'
import {
  ErrorBanner,
  Field,
  formatDate,
  label,
  Modal,
  PageHeader,
  StatusPill,
} from '../components/ui'
import { useResource } from '../hooks'
import { isAdmin, isStaff } from '../roles'
import type { Animal, Foster, Role, User } from '../types'

interface FostersPageProps {
  role: Role
  focusId?: string
}

function animalName(foster: Foster) {
  if (!foster.animalId || typeof foster.animalId === 'string') return 'Animal'
  return foster.animalId.name ?? label(foster.animalId.type)
}

export default function FostersPage({ role, focusId }: FostersPageProps) {
  const [status, setStatus] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const { data, loading, error: loadError, reload } = useResource(
    async () => {
      const response = await api.fosters({ status: status || undefined })
      return response.fosters
    },
    [status]
  )

  useEffect(() => {
    if (focusId) setSelectedId(focusId)
  }, [focusId])

  const fosters = data ?? []
  const selected = fosters.find((foster) => foster._id === selectedId) ?? null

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
        title={isStaff(role) ? 'Foster care' : 'My foster care'}
        subtitle={
          isStaff(role)
            ? 'Place animals with temporary caregivers and monitor each placement.'
            : 'Animals currently in your care.'
        }
        actions={
          isStaff(role) ? (
            <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
              + Assign foster
            </button>
          ) : null
        }
      />

      <section className="card filters filters-three">
        <label className="field">
          <span>Status</span>
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All placements</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </label>
      </section>

      <ErrorBanner message={error ?? loadError} />
      {message ? <p className="alert success">{message}</p> : null}

      {loading ? (
        <p className="muted">Loading foster records…</p>
      ) : fosters.length === 0 ? (
        <div className="card empty-state">
          <span aria-hidden="true">🤲</span>
          <h2>No foster placements</h2>
          <p className="muted">
            {isStaff(role)
              ? 'Assign an animal to a foster caregiver to get started.'
              : 'Staff will show up here when you are assigned a foster animal.'}
          </p>
        </div>
      ) : (
        <section className="card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Animal</th>
                  <th>Foster caregiver</th>
                  <th>Start</th>
                  <th>End</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {fosters.map((foster) => (
                  <tr key={foster._id}>
                    <td>{animalName(foster)}</td>
                    <td>{refLabel(foster.fosterId)}</td>
                    <td>{formatDate(foster.startDate)}</td>
                    <td>{formatDate(foster.endDate)}</td>
                    <td>
                      <StatusPill value={foster.status} />
                    </td>
                    <td>
                      <button className="link-btn" onClick={() => setSelectedId(foster._id)}>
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
        <CreateFosterModal
          role={role}
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            setShowCreate(false)
            setMessage('Foster assignment created.')
            reload()
          }}
        />
      ) : null}

      {selected ? (
        <FosterDetailModal
          foster={selected}
          isStaff={isStaff(role)}
          busy={busy}
          onClose={() => setSelectedId(null)}
          onAction={runAction}
        />
      ) : null}
    </div>
  )
}

async function loadFosterOptions(role: Role) {
  const [animals, adoptions, users] = await Promise.all([
    api.animals({ limit: 100 }),
    api.adoptions({ limit: 100 }),
    isAdmin(role) ? api.users({ limit: 100 }) : Promise.resolve(null),
  ])

  const candidates = new Map<string, User>()
  users?.users.forEach((user) => candidates.set(user._id, user))
  adoptions.adoptions.forEach((adoption) => {
    if (adoption.adopterId && typeof adoption.adopterId === 'object') {
      candidates.set(adoption.adopterId._id, adoption.adopterId as User)
    }
  })

  return {
    animals: animals.animals.filter((animal) => animal.status !== 'adopted'),
    users: Array.from(candidates.values()),
  }
}

function CreateFosterModal({
  role,
  onClose,
  onCreated,
}: {
  role: Role
  onClose: () => void
  onCreated: () => void
}) {
  const [options, setOptions] = useState<{ animals: Animal[]; users: User[] }>({
    animals: [],
    users: [],
  })
  const [animalId, setAnimalId] = useState('')
  const [fosterId, setFosterId] = useState('')
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10))
  const [endDate, setEndDate] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    loadFosterOptions(role)
      .then(setOptions)
      .catch((err: unknown) => setError(err instanceof ApiError ? err.message : 'Could not load options.'))
  }, [role])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api.createFoster({
        animalId,
        fosterId,
        startDate: new Date(startDate).toISOString(),
        endDate: endDate ? new Date(endDate).toISOString() : undefined,
        notes: notes || undefined,
      })
      onCreated()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not assign the foster.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Assign a foster animal" onClose={onClose} wide>
      <form className="stack" onSubmit={submit}>
        <div className="form-grid">
          <Field label="Animal">
            <select required value={animalId} onChange={(e) => setAnimalId(e.target.value)}>
              <option value="">Choose an animal…</option>
              {options.animals.map((animal) => (
                <option key={animal._id} value={animal._id}>
                  {animal.name ?? `${label(animal.type)} in care`} · {label(animal.status)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Foster caregiver" hint={isAdmin(role) ? undefined : 'Adopters with applications are listed here.'}>
            <select required value={fosterId} onChange={(e) => setFosterId(e.target.value)}>
              <option value="">Choose a person…</option>
              {options.users.map((user) => (
                <option key={user._id} value={user._id}>
                  {user.fullName} · {user.email}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Start date">
            <input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </Field>
          <Field label="Expected end date">
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </Field>
        </div>
        <Field label="Notes">
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <ErrorBanner message={error} />
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : 'Assign foster'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function FosterDetailModal({
  foster,
  isStaff,
  busy,
  onClose,
  onAction,
}: {
  foster: Foster
  isStaff: boolean
  busy: boolean
  onClose: () => void
  onAction: (action: () => Promise<unknown>, success: string) => Promise<void>
}) {
  return (
    <Modal title={`Foster · ${animalName(foster)}`} onClose={onClose} wide>
      <div className="detail-grid">
        <div className="stack">
          <p>
            <strong>Status:</strong> <StatusPill value={foster.status} />
          </p>
          <p>
            <strong>Caregiver:</strong> {refLabel(foster.fosterId)}
          </p>
          <p>
            <strong>Assigned by:</strong> {refLabel(foster.assignedBy)}
          </p>
          <p>
            <strong>Start:</strong> {formatDate(foster.startDate)}
          </p>
          <p>
            <strong>End:</strong> {formatDate(foster.endDate)}
          </p>
          {foster.notes ? <p className="muted">{foster.notes}</p> : null}
        </div>
        <div className="action-panel">
          <h3>Actions</h3>
          <div className="stack">
            {isStaff && foster.status === 'active' ? (
              <>
                <button
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={() =>
                    onAction(() => api.completeFoster(foster._id), 'Foster placement completed.')
                  }
                >
                  Complete foster
                </button>
                <button
                  className="btn btn-ghost"
                  disabled={busy}
                  onClick={() =>
                    onAction(() => api.cancelFoster(foster._id), 'Foster placement cancelled.')
                  }
                >
                  Cancel placement
                </button>
              </>
            ) : null}
            {isStaff ? (
              <button
                className="btn btn-danger"
                disabled={busy}
                onClick={() => {
                  if (!window.confirm('Delete this foster record?')) return
                  void onAction(() => api.deleteFoster(foster._id), 'Foster record deleted.').then(onClose)
                }}
              >
                Delete record
              </button>
            ) : null}
            {!isStaff ? (
              <p className="muted small">Staff manage this placement. Contact them for changes.</p>
            ) : null}
          </div>
        </div>
      </div>
    </Modal>
  )
}
