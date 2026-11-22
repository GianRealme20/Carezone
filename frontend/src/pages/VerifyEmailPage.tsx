import { useEffect, useRef, useState } from 'react'
import { api, ApiError } from '../api'
import AuthLayout from '../components/AuthLayout'

type Status = 'working' | 'done' | 'error'

export default function VerifyEmailPage() {
  const token = new URLSearchParams(window.location.search).get('token') ?? ''
  const [status, setStatus] = useState<Status>(token ? 'working' : 'error')
  const [message, setMessage] = useState(
    token ? 'Verifying your email address…' : 'This link is missing its verification token.'
  )
  const started = useRef(false)

  useEffect(() => {
    // StrictMode runs effects twice in development; only verify once.
    if (!token || started.current) return
    started.current = true

    api
      .verifyEmail(token)
      .then((response) => {
        setStatus('done')
        setMessage(response.message)
      })
      .catch((err: unknown) => {
        setStatus('error')
        setMessage(err instanceof ApiError ? err.message : 'Verification failed. Please try again.')
      })
  }, [token])

  return (
    <AuthLayout
      title="Email verification"
      subtitle="Confirming your email address with Carezone."
      footer={
        <span className="muted small">
          Need a new link?{' '}
          <a href="/register">Create the account again</a> or ask an administrator to resend it.
        </span>
      }
    >
      <p
        className={status === 'error' ? 'alert' : status === 'done' ? 'alert success' : 'muted'}
        role="status"
      >
        {message}
      </p>

      {status !== 'working' ? (
        <a className="btn btn-primary btn-block" href="/">
          Go to sign in
        </a>
      ) : null}
    </AuthLayout>
  )
}
