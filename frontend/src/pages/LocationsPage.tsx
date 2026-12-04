import { type FormEvent, useState } from 'react'
import { api, ApiError, refLabel } from '../api'
import { ErrorBanner, Field, Modal, PageHeader, StatusPill } from '../components/ui'
import { useResource } from '../hooks'
import type { Barangay, Municipality } from '../types'

type Editing =
  | { kind: 'municipality'; value: Municipality | 'new' }
  | { kind: 'barangay'; value: Barangay | 'new' }
  | null

export default function LocationsPage() {
  const [editing, setEditing] = useState<Editing>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const { data, loading, error: loadError, reload } = useResource(async () => {
    const [municipalities, barangays] = await Promise.all([api.municipalities(), api.barangays()])
    return { municipalities: municipalities.municipalities, barangays: barangays.barangays }
  }, [])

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

  const municipalities = data?.municipalities ?? []
  const barangays = data?.barangays ?? []

  return (
    <div className="stack-lg">
      <PageHeader
        title="Barangays & municipalities"
        subtitle="Manage the service areas used for reports, rescuer assignments and district insights."
        actions={
          <div className="row-actions">
            <button className="btn btn-ghost" onClick={() => setEditing({ kind: 'municipality', value: 'new' })}>
              + Municipality
            </button>
            <button className="btn btn-primary" onClick={() => setEditing({ kind: 'barangay', value: 'new' })}>
              + Barangay
            </button>
          </div>
        }
      />

      <ErrorBanner message={error ?? loadError} />
      {message ? <p className="alert success">{message}</p> : null}
      {loading ? <p className="muted">Loading locations…</p> : null}

      <section className="card">
        <h2>Municipalities</h2>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Province</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {municipalities.map((item) => (
                <tr key={item._id}>
                  <td>{item.name}</td>
                  <td>{item.province ?? '—'}</td>
                  <td>
                    <StatusPill value={item.isActive === false ? 'inactive' : 'active'} />
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        className="link-btn"
                        onClick={() => setEditing({ kind: 'municipality', value: item })}
                      >
                        Edit
                      </button>
                      <button
                        className="link-btn danger"
                        onClick={() => {
                          if (!window.confirm(`Delete ${item.name} and all its barangays?`)) return
                          void runAction(() => api.deleteMunicipality(item._id), 'Municipality deleted.')
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2>Barangays</h2>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>District</th>
                <th>Municipality</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {barangays.map((item) => (
                <tr key={item._id}>
                  <td>{item.name}</td>
                  <td>{item.district ?? '—'}</td>
                  <td>{refLabel(item.municipalityId)}</td>
                  <td>
                    <StatusPill value={item.isActive === false ? 'inactive' : 'active'} />
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        className="link-btn"
                        onClick={() => setEditing({ kind: 'barangay', value: item })}
                      >
                        Edit
                      </button>
                      <button
                        className="link-btn danger"
                        onClick={() => {
                          if (!window.confirm(`Delete ${item.name}?`)) return
                          void runAction(() => api.deleteBarangay(item._id), 'Barangay deleted.')
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {editing?.kind === 'municipality' ? (
        <MunicipalityModal
          value={editing.value === 'new' ? null : editing.value}
          busy={busy}
          onClose={() => setEditing(null)}
          onSave={async (payload) => {
            if (editing.value === 'new') {
              await runAction(() => api.createMunicipality(payload), 'Municipality created.')
            } else {
              await runAction(
                () => api.updateMunicipality((editing.value as Municipality)._id, payload),
                'Municipality updated.'
              )
            }
            setEditing(null)
          }}
        />
      ) : null}

      {editing?.kind === 'barangay' ? (
        <BarangayModal
          value={editing.value === 'new' ? null : editing.value}
          municipalities={municipalities}
          busy={busy}
          onClose={() => setEditing(null)}
          onSave={async (payload) => {
            if (editing.value === 'new') {
              await runAction(
                () => api.createBarangay(payload as { name: string; municipalityId: string; district?: string }),
                'Barangay created.'
              )
            } else {
              await runAction(
                () => api.updateBarangay((editing.value as Barangay)._id, payload),
                'Barangay updated.'
              )
            }
            setEditing(null)
          }}
        />
      ) : null}
    </div>
  )
}

function MunicipalityModal({
  value,
  busy,
  onClose,
  onSave,
}: {
  value: Municipality | null
  busy: boolean
  onClose: () => void
  onSave: (payload: { name: string; province?: string; isActive?: boolean }) => Promise<void>
}) {
  const [name, setName] = useState(value?.name ?? '')
  const [province, setProvince] = useState(value?.province ?? '')
  const [isActive, setIsActive] = useState(value?.isActive !== false)

  return (
    <Modal title={value ? 'Edit municipality' : 'Add municipality'} onClose={onClose}>
      <form
        className="stack"
        onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault()
          void onSave({ name, province: province || undefined, isActive })
        }}
      >
        <Field label="Name">
          <input required value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Province">
          <input value={province} onChange={(e) => setProvince(e.target.value)} />
        </Field>
        <label className="checkbox-field">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          Active
        </label>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            Save
          </button>
        </div>
      </form>
    </Modal>
  )
}

function BarangayModal({
  value,
  municipalities,
  busy,
  onClose,
  onSave,
}: {
  value: Barangay | null
  municipalities: Municipality[]
  busy: boolean
  onClose: () => void
  onSave: (payload: Record<string, unknown>) => Promise<void>
}) {
  const [name, setName] = useState(value?.name ?? '')
  const [district, setDistrict] = useState(value?.district ?? '')
  const [municipalityId, setMunicipalityId] = useState(
    typeof value?.municipalityId === 'object' ? value.municipalityId._id : (value?.municipalityId as string) ?? municipalities[0]?._id ?? ''
  )
  const [isActive, setIsActive] = useState(value?.isActive !== false)

  return (
    <Modal title={value ? 'Edit barangay' : 'Add barangay'} onClose={onClose}>
      <form
        className="stack"
        onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault()
          void onSave({
            name,
            district: district || undefined,
            isActive,
            ...(value ? {} : { municipalityId }),
          })
        }}
      >
        <Field label="Name">
          <input required value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="District">
          <input value={district} onChange={(e) => setDistrict(e.target.value)} />
        </Field>
        {!value ? (
          <Field label="Municipality">
            <select required value={municipalityId} onChange={(e) => setMunicipalityId(e.target.value)}>
              <option value="">Choose…</option>
              {municipalities.map((item) => (
                <option key={item._id} value={item._id}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        <label className="checkbox-field">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          Active
        </label>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            Save
          </button>
        </div>
      </form>
    </Modal>
  )
}
