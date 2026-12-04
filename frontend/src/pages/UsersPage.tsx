import { type FormEvent, useState } from 'react'
import { api, ApiError, refLabel, type UserPayload } from '../api'
import { ErrorBanner, Field, formatDate, Modal, PageHeader, StatusPill } from '../components/ui'
import { useResource } from '../hooks'
import { ROLE_LABELS } from '../roles'
import type { Role, User } from '../types'

const ROLES: Role[] = ['admin', 'staff', 'rescuer', 'barangay_official', 'adopter']

export default function UsersPage() {
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('')
  const [editing, setEditing] = useState<User | 'new' | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const { data, loading, error: loadError, reload } = useResource(
    async () => {
      const response = await api.users({ search: search || undefined, role: role || undefined, limit: 100 })
      return response.users
    },
    [search, role]
  )

  const users = data ?? []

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
        title="Users & roles"
        subtitle="Create team accounts and control what each person can access."
        actions={
          <button className="btn btn-primary" onClick={() => setEditing('new')}>
            + Add user
          </button>
        }
      />

      <section className="card filters filters-three">
        <label className="field">
          <span>Search</span>
          <input
            type="search"
            placeholder="Name or email"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label className="field">
          <span>Role</span>
          <select value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="">All roles</option>
            {ROLES.map((item) => (
              <option key={item} value={item}>
                {ROLE_LABELS[item]}
              </option>
            ))}
          </select>
        </label>
      </section>

      <ErrorBanner message={error ?? loadError} />
      {message ? <p className="alert success">{message}</p> : null}

      {loading ? (
        <p className="muted">Loading users…</p>
      ) : (
        <section className="card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Barangay</th>
                  <th>Status</th>
                  <th>Joined</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user._id}>
                    <td>{user.fullName}</td>
                    <td>{user.email}</td>
                    <td>
                      <span className={`role-badge role-${user.role}`}>
                        {ROLE_LABELS[user.role] ?? user.role}
                      </span>
                    </td>
                    <td>{refLabel(user.barangayId)}</td>
                    <td>
                      <StatusPill value={user.isActive === false ? 'inactive' : 'active'} />
                    </td>
                    <td>{formatDate(user.createdAt)}</td>
                    <td>
                      <button className="link-btn" onClick={() => setEditing(user)}>
                        Manage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {editing ? (
        <UserFormModal
          user={editing === 'new' ? null : editing}
          busy={busy}
          onClose={() => setEditing(null)}
          onSave={async (payload) => {
            if (editing === 'new') {
              await runAction(() => api.createUser(payload as UserPayload), 'User account created.')
            } else {
              await runAction(() => api.updateUser(editing._id, payload as UserPayload), 'User updated.')
            }
            setEditing(null)
          }}
          onDelete={
            editing === 'new'
              ? undefined
              : async () => {
                  if (!window.confirm(`Delete ${editing.fullName}'s account?`)) return
                  await runAction(() => api.deleteUser(editing._id), 'User deleted.')
                  setEditing(null)
                }
          }
        />
      ) : null}
    </div>
  )
}

function UserFormModal({
  user,
  busy,
  onClose,
  onSave,
  onDelete,
}: {
  user: User | null
  busy: boolean
  onClose: () => void
  onSave: (payload: Record<string, unknown>) => Promise<void>
  onDelete?: () => Promise<void>
}) {
  const [form, setForm] = useState({
    fullName: user?.fullName ?? '',
    email: user?.email ?? '',
    password: '',
    role: user?.role ?? 'staff',
    phoneNumber: user?.phoneNumber ?? '',
    address: user?.address ?? '',
    isActive: user?.isActive !== false,
    isVerified: user?.isVerified !== false,
  })
  const [error, setError] = useState<string | null>(null)

  function set(key: keyof typeof form, value: string | boolean) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    const payload: Record<string, unknown> = {
      fullName: form.fullName,
      role: form.role,
      phoneNumber: form.phoneNumber || undefined,
      address: form.address || undefined,
    }
    if (!user) {
      Object.assign(payload, {
        email: form.email,
        password: form.password,
      })
    } else {
      Object.assign(payload, {
        isActive: form.isActive,
        isVerified: form.isVerified,
      })
    }
    try {
      await onSave(payload)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save the user.')
    }
  }

  return (
    <Modal title={user ? `Manage ${user.fullName}` : 'Add a team member'} onClose={onClose} wide>
      <form className="stack" onSubmit={submit}>
        <div className="form-grid">
          <Field label="Full name">
            <input required value={form.fullName} onChange={(e) => set('fullName', e.target.value)} />
          </Field>
          {!user ? (
            <>
              <Field label="Email">
                <input required type="email" value={form.email} onChange={(e) => set('email', e.target.value)} />
              </Field>
              <Field label="Temporary password" hint="At least 8 characters.">
                <input required type="password" minLength={8} value={form.password} onChange={(e) => set('password', e.target.value)} />
              </Field>
            </>
          ) : null}
          <Field label="Role">
            <select value={form.role} onChange={(e) => set('role', e.target.value)}>
              {ROLES.map((item) => (
                <option key={item} value={item}>
                  {ROLE_LABELS[item]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Phone number">
            <input value={form.phoneNumber} onChange={(e) => set('phoneNumber', e.target.value)} />
          </Field>
        </div>
        <Field label="Address">
          <input value={form.address} onChange={(e) => set('address', e.target.value)} />
        </Field>
        {user ? (
          <div className="check-row">
            <label className="checkbox-field">
              <input type="checkbox" checked={form.isActive} onChange={(e) => set('isActive', e.target.checked)} />
              Account active
            </label>
            <label className="checkbox-field">
              <input type="checkbox" checked={form.isVerified} onChange={(e) => set('isVerified', e.target.checked)} />
              Email verified
            </label>
          </div>
        ) : null}
        <ErrorBanner message={error} />
        <div className="modal-actions">
          {onDelete ? (
            <button type="button" className="btn btn-danger" onClick={() => void onDelete()}>
              Delete user
            </button>
          ) : null}
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save user'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
