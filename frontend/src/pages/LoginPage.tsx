import { type FormEvent, useEffect, useState } from 'react'
import { api, ApiError } from '../api'
import AuthLayout from '../components/AuthLayout'
import type { User } from '../types'

interface DemoAccount {
  label: string
  email: string
  password: string
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  { label: 'Admin', email: 'admin@carezone.local', password: 'Admin123!' },
  { label: 'Staff', email: 'staff@carezone.local', password: 'Staff123!' },
  { label: 'Rescuer', email: 'rescuer@carezone.local', password: 'Rescuer123!' },
  { label: 'Official', email: 'official@carezone.local', password: 'Official123!' },
  { label: 'Adopter', email: 'adopter@carezone.local', password: 'Adopter123!' },
]

const OAUTH_ERRORS: Record<string, string> = {
  google_denied: 'Google sign-in was cancelled.',
  google_state: 'Google sign-in expired. Please try again.',
  google_failed: 'Google sign-in failed. Please try again.',
  google_not_configured:
    'Google sign-in is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to the API .env file.',
  google_email_missing: 'Google did not share an email address with this app.',
  account_disabled: 'That account has been deactivated. Contact an administrator.',
  email_unverified: 'Please verify your email address before signing in.',
}

interface LoginPageProps {
  onSignedIn: (user: User) => void
}

export default function LoginPage({ onSignedIn }: LoginPageProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(
    (() => {
      const code = new URLSearchParams(window.location.search).get('error')
      return code ? (OAUTH_ERRORS[code] ?? 'Sign-in failed. Please try again.') : null
    })()
  )
  const [errorCode, setErrorCode] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [devLink, setDevLink] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // null = still checking, so the button does not flicker on first paint.
  const [googleEnabled, setGoogleEnabled] = useState<boolean | null>(null)

  useEffect(() => {
    let cancelled = false
    api
      .authConfig()
      .then((config) => {
        if (!cancelled) setGoogleEnabled(config.googleEnabled)
      })
      .catch(() => {
        // If the flags endpoint is unavailable, leave the button enabled and
        // let the normal error message explain what is wrong.
        if (!cancelled) setGoogleEnabled(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function signIn(loginEmail: string, loginPassword: string) {
    setBusy(true)
    setError(null)
    setErrorCode(null)
    setNotice(null)
    setDevLink(null)

    try {
      const response = await api.login(loginEmail.trim(), loginPassword)
      onSignedIn(response.user)
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Something went wrong. Please check the API is running and try again.'
      )
      if (err instanceof ApiError && err.code) {
        setErrorCode(err.code)
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await signIn(email, password)
  }

  /** Sends a fresh verification link when the account exists but is unverified. */
  async function resendVerification() {
    setBusy(true)
    setNotice(null)
    setDevLink(null)

    try {
      const response = await api.resendVerification(email.trim())
      setNotice(response.message)
      setDevLink(response.verificationUrl ?? null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not resend the verification email.')
    } finally {
      setBusy(false)
    }
  }

  async function useDemo(account: DemoAccount) {
    setEmail(account.email)
    setPassword(account.password)
    await signIn(account.email, account.password)
  }

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Use your Carezone account, or continue with Google."
      footer={
        <div className="auth-links">
          <a className="small" href="/browse">
            🐾 Browse pets without signing in
          </a>
          <span className="muted small">
            New here? <a href="/register">Create an account</a>
          </span>
          <a className="small" href="/forgot-password">
            Forgot password?
          </a>
        </div>
      }
    >
      {googleEnabled === false ? (
        <div className="google-unavailable">
          <button type="button" className="btn btn-google btn-block" disabled>
            <span className="google-mark" aria-hidden="true">
              G
            </span>
            Continue with Google
          </button>
          <p className="muted small">
            Google sign-in is not set up yet. Add <code>GOOGLE_CLIENT_ID</code> and{' '}
            <code>GOOGLE_CLIENT_SECRET</code> to the API <code>.env</code> and restart. Password
            sign-in below works right now.
          </p>
        </div>
      ) : (
        <a className="btn btn-google btn-block" href="/api/auth/google/redirect">
          <span className="google-mark" aria-hidden="true">
            G
          </span>
          Continue with Google
        </a>
      )}

      <div className="divider">
        <span>or sign in with email</span>
      </div>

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

        <label className="field">
          <span>Password</span>
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            placeholder="••••••••"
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

        {notice ? <p className="alert success">{notice}</p> : null}

        {devLink ? (
          <p className="small">
            SMTP is not configured, so the link was printed to the API log. You can also{' '}
            <a href={devLink}>verify your email here</a>.
          </p>
        ) : null}

        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>

        {errorCode === 'EMAIL_NOT_VERIFIED' ? (
          <button
            type="button"
            className="btn btn-block"
            onClick={resendVerification}
            disabled={busy}
          >
            Resend verification email
          </button>
        ) : null}
      </form>

      <div className="demo-accounts">
        <span className="muted small">
          Explore a role instantly (demo accounts created by <code>npm run seed</code>):
        </span>
        <div className="chip-row">
          {DEMO_ACCOUNTS.map((account) => (
            <button
              type="button"
              key={account.email}
              className="chip"
              disabled={busy}
              onClick={() => void useDemo(account)}
            >
              {busy ? 'Signing in…' : `Enter as ${account.label}`}
            </button>
          ))}
        </div>
      </div>
    </AuthLayout>
  )
}
