import { type FormEvent, useState } from 'react'
import { api, ApiError } from '../api'
import AuthLayout from '../components/AuthLayout'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [resetUrl, setResetUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setMessage(null)
    setResetUrl(null)

    try {
      const response = await api.forgotPassword(email.trim())
      setMessage(response.message)
      setResetUrl(response.resetUrl ?? null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send the reset email.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      title="Forgot password"
      subtitle="We will send a reset link if that email is registered."
      footer={
        <span className="muted small">
          Remembered it? <a href="/">Back to sign in</a>
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="stack">
        <label className="field">
          <span>Email</span>
          <input
            type="email"
            name="email"
            autoComplete="username"
            placeholder="you@carezone.local"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>

        {error ? (
          <p className="alert" role="alert">
            {error}
          </p>
        ) : null}

        {message ? <p className="alert success">{message}</p> : null}

        {resetUrl ? (
          <p className="small">
            SMTP is not configured, so the link was printed to the API log. You can also{' '}
            <a href={resetUrl}>open the reset link here</a>.
          </p>
        ) : null}

        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Sending…' : 'Send reset link'}
        </button>
      </form>
    </AuthLayout>
  )
}
