import { type FormEvent, useState } from 'react'
import { api, ApiError } from '../api'
import { ErrorBanner, Field, PageHeader } from '../components/ui'
import { ROLE_LABELS } from '../roles'
import type { User } from '../types'

interface ProfilePageProps {
  user: User
  onUserUpdated: (user: User) => void
}

export default function ProfilePage({ user, onUserUpdated }: ProfilePageProps) {
  const [form, setForm] = useState({
    fullName: user.fullName,
    phoneNumber: user.phoneNumber ?? '',
    address: user.address ?? '',
  })
  const [passwords, setPasswords] = useState({ current: '', next: '' })
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const response = await api.updateProfile(form)
      onUserUpdated(response.user)
      setMessage('Profile saved.')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save your profile.')
    } finally {
      setBusy(false)
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const response = await api.changePassword(passwords.current, passwords.next)
      setPasswords({ current: '', next: '' })
      setMessage(response.message)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not change your password.')
    } finally {
      setBusy(false)
    }
  }

  async function uploadAvatar(file: File) {
    setBusy(true)
    setError(null)
    try {
      const response = await api.uploadAvatar(file)
      onUserUpdated(response.user)
      setMessage('Profile photo updated.')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not upload the photo.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack-lg">
      <PageHeader title="My profile" subtitle="Manage your personal details and password." />

      <ErrorBanner message={error} />
      {message ? <p className="alert success">{message}</p> : null}

      <div className="profile-grid">
        <section className="card profile-card">
          <div className="profile-avatar">
            {user.avatar ? (
              <img src={user.avatar} alt="Your profile" />
            ) : (
              <span aria-hidden="true">{user.fullName.slice(0, 1).toUpperCase()}</span>
            )}
          </div>
          <h2>{user.fullName}</h2>
          <p className="muted">{user.email}</p>
          <p>
            <span className={`role-badge role-${user.role}`}>
              {ROLE_LABELS[user.role] ?? user.role}
            </span>
          </p>
          <label className="btn btn-ghost upload-button">
            Change photo
            <input
              type="file"
              accept="image/*"
              hidden
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void uploadAvatar(file)
              }}
            />
          </label>
        </section>

        <div className="stack-lg">
          <section className="card">
            <h2>Personal details</h2>
            <form className="stack" onSubmit={saveProfile}>
              <div className="form-grid">
                <Field label="Full name">
                  <input
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  />
                </Field>
                <Field label="Phone number">
                  <input
                    value={form.phoneNumber}
                    onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                  />
                </Field>
              </div>
              <Field label="Address">
                <input
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </Field>
              <div>
                <button className="btn btn-primary" disabled={busy} type="submit">
                  Save changes
                </button>
              </div>
            </form>
          </section>

          <section className="card">
            <h2>Change password</h2>
            <form className="stack" onSubmit={changePassword}>
              <div className="form-grid">
                <Field label="Current password">
                  <input
                    required
                    type="password"
                    value={passwords.current}
                    onChange={(e) => setPasswords({ ...passwords, current: e.target.value })}
                  />
                </Field>
                <Field label="New password" hint="At least 8 characters.">
                  <input
                    required
                    minLength={8}
                    type="password"
                    value={passwords.next}
                    onChange={(e) => setPasswords({ ...passwords, next: e.target.value })}
                  />
                </Field>
              </div>
              <div>
                <button className="btn btn-ghost" disabled={busy} type="submit">
                  Update password
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </div>
  )
}
