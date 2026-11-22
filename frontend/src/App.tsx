import { useCallback, useEffect, useState } from 'react'
import { api, ApiError } from './api'
import Layout, { type View } from './components/Layout'
import AnimalsPage from './pages/AnimalsPage'
import DashboardPage from './pages/DashboardPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import VerifyEmailPage from './pages/VerifyEmailPage'
import type { User } from './types'

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [restoring, setRestoring] = useState(true)
  const [view, setView] = useState<View>('dashboard')

  // Restore an existing session on page load (the session cookie is HttpOnly).
  useEffect(() => {
    let cancelled = false

    api
      .me()
      .then((response) => {
        if (!cancelled) setUser(response.user)
      })
      .catch((error: unknown) => {
        if (!(error instanceof ApiError) || error.status !== 401) {
          console.error(error)
        }
      })
      .finally(() => {
        if (!cancelled) setRestoring(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  const handleSignOut = useCallback(async () => {
    try {
      await api.logout()
    } catch {
      // The session may have already expired; clear our local state anyway.
    }
    setUser(null)
    setView('dashboard')
  }, [])

  const handleSessionExpired = useCallback(() => {
    setUser(null)
    setView('dashboard')
  }, [])

  if (restoring) {
    return <div className="app-loading">Loading Carezone…</div>
  }

  // Public auth screens are real URLs so links from emails and Google work.
  const path = window.location.pathname.replace(/\/+$/, '') || '/'

  if (path === '/verify-email') return <VerifyEmailPage />
  if (path === '/reset-password') return <ResetPasswordPage />
  if (path === '/forgot-password') return <ForgotPasswordPage />
  if (path === '/register') return <RegisterPage onSignedIn={setUser} />

  if (!user) {
    return <LoginPage onSignedIn={setUser} />
  }

  return (
    <Layout user={user} view={view} onNavigate={setView} onSignOut={handleSignOut}>
      {view === 'dashboard' ? (
        <DashboardPage onSessionExpired={handleSessionExpired} />
      ) : (
        <AnimalsPage />
      )}
    </Layout>
  )
}
