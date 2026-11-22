import { type FormEvent, useState } from 'react'
import { api, ApiError } from '../api'
import AuthLayout from '../components/AuthLayout'
import type { User } from '../types'

interface RegisterPageProps {
  onSignedIn: (user: User) => void
}

export default function RegisterPage({ onSignedIn }: RegisterPageProps) {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const [devLink, setDevLink] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)

    try {
      const response = await api.register({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
      })

      // The API only starts a session when email verification is not required.
      try {
        const { user } = await api.me()
        window.history.replaceState({}, '', '/')
        onSignedIn(user)
        return
      } catch {
        setDone(response.message)
        setDevLink(response.verificationUrl ?? null)
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create the account.')
    } finally {
      setBusy(false)
    }
  }

  if (done) {
    return (
      <AuthLayout title="Check your email" subtitle="One more step before you can sign in.">
        <p className="alert success">{done}</p>
        {devLink ? (
          <p className="small">
            SMTP is not configured, so the verification link was printed to the API log. You can
            also <a href={devLink}>open it here</a>.
          </p>
        ) : null}
        <a className="btn btn-primary btn-block" href="/">
          Go to sign in
        </a>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Create an account"
      subtitle="Adopter accounts are created with the adopter role."
      footer={
        <span className="muted small">
          Already have an account? <a href="/">Sign in</a>
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="stack">
        <label className="field">
          <span>Full name</span>
          <input
            type="text"
            name="fullName"
            autoComplete="name"
            placeholder="Juan Dela Cruz"
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            required
          />
        </label>

        <label className="field">
          <span>Email</span>
          <input
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@gmail.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>

        <label className="field">
          <span>Password</span>
          <input
            type="password"
            name="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </label>

        {error ? (
          <p className="alert" role="alert">
            {error}
          </p>
        ) : null}

        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Creating account…' : 'Create account'}
        </button>
      </form>
    </AuthLayout>
  )
}
