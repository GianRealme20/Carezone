import { type ReactNode, useCallback, useEffect, useState } from 'react'
import { api, ApiError } from './api'
import { resetNotifications } from './hooks'
import Layout from './components/Layout'
import AnimalsPage from './pages/AnimalsPage'
import DashboardPage from './pages/DashboardPage'
import DistrictsPage from './pages/DistrictsPage'
import DonationsPage from './pages/DonationsPage'
import FostersPage from './pages/FostersPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import LoginPage from './pages/LoginPage'
import MedicalPage from './pages/MedicalPage'
import NotificationsPage from './pages/NotificationsPage'
import RegisterPage from './pages/RegisterPage'
import ReportsPage from './pages/ReportsPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import RescuersPage from './pages/RescuersPage'
import AdoptionsPage from './pages/AdoptionsPage'
import UsersPage from './pages/UsersPage'
import LocationsPage from './pages/LocationsPage'
import ProfilePage from './pages/ProfilePage'
import MessagesPage from './pages/MessagesPage'
import CalendarPage from './pages/CalendarPage'
import AuditPage from './pages/AuditPage'
import PublicBrowsePage from './pages/PublicBrowsePage'
import VerifyEmailPage from './pages/VerifyEmailPage'
import { canOpen, type View, VIEW_LABELS } from './roles'
import type { User } from './types'

const VIEWS = Object.keys(VIEW_LABELS) as View[]

function readRoute(): { view: View; id?: string } {
  const raw = window.location.hash.replace(/^#\/?/, '')
  const [candidate, id] = raw.split('/')
  const view = VIEWS.includes(candidate as View) ? (candidate as View) : 'dashboard'
  return { view, id }
}

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [restoring, setRestoring] = useState(true)
  const [route, setRoute] = useState(readRoute)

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

  useEffect(() => {
    const onHashChange = () => setRoute(readRoute())
    const onUnauthorized = () => {
      resetNotifications()
      setUser(null)
      window.location.hash = '#/dashboard'
    }
    window.addEventListener('hashchange', onHashChange)
    window.addEventListener('carezone:unauthorized', onUnauthorized)
    return () => {
      window.removeEventListener('hashchange', onHashChange)
      window.removeEventListener('carezone:unauthorized', onUnauthorized)
    }
  }, [])

  const handleSignedIn = useCallback((nextUser: User) => {
    resetNotifications()
    setUser(nextUser)
    window.location.hash = '#/dashboard'
  }, [])

  const handleSignOut = useCallback(async () => {
    try {
      await api.logout()
    } catch {
      // The session may have already expired; clear our local state anyway.
    }
    resetNotifications()
    setUser(null)
    window.location.hash = '#/dashboard'
  }, [])

  const navigate = useCallback((view: View, id?: string) => {
    window.location.hash = id ? `#/${view}/${id}` : `#/${view}`
    setRoute(readRoute())
  }, [])

  if (restoring) {
    return <div className="app-loading">Loading Carezone…</div>
  }

  // Public auth screens are real URLs so links from emails and Google work.
  const path = window.location.pathname.replace(/\/+$/, '') || '/'

  if (path === '/verify-email') return <VerifyEmailPage />
  if (path === '/reset-password') return <ResetPasswordPage />
  if (path === '/forgot-password') return <ForgotPasswordPage />
  if (path === '/register') return <RegisterPage onSignedIn={handleSignedIn} />

  // Public adoption browsing works without signing in. It only reads the
  // public `/animals` and `/barangays` endpoints.
  const catalogRoute = path === '/browse' || route.view === 'catalog'

  if (!user) {
    if (catalogRoute) {
      return (
        <PublicBrowsePage
          signedIn={false}
          onSignIn={() => {
            window.location.href = '/'
          }}
          onAdopt={() => undefined}
        />
      )
    }
    return <LoginPage onSignedIn={handleSignedIn} />
  }

  const view = catalogRoute
    ? 'catalog'
    : canOpen(user.role, route.view)
      ? route.view
      : 'dashboard'

  let content: ReactNode
  switch (view) {
    case 'catalog':
      content = (
        <PublicBrowsePage
          signedIn
          onSignIn={() => navigate('dashboard')}
          onAdopt={async (animalId) => {
            const response = await api.inquire(animalId)
            navigate('adoptions', response.adoption._id)
          }}
        />
      )
      break
    case 'messages':
      content = <MessagesPage focusId={route.id} />
      break
    case 'calendar':
      content = <CalendarPage onNavigate={navigate} />
      break
    case 'audit':
      content = <AuditPage />
      break
    case 'animals':
      content = <AnimalsPage role={user.role} focusId={route.id} onNavigate={navigate} />
      break
    case 'reports':
      content = <ReportsPage role={user.role} focusId={route.id} onNavigate={navigate} />
      break
    case 'adoptions':
      content = <AdoptionsPage role={user.role} focusId={route.id} onNavigate={navigate} />
      break
    case 'donations':
      content = <DonationsPage role={user.role} focusId={route.id} />
      break
    case 'fosters':
      content = <FostersPage role={user.role} focusId={route.id} />
      break
    case 'medical':
      content = <MedicalPage role={user.role} focusId={route.id} />
      break
    case 'users':
      content = <UsersPage />
      break
    case 'locations':
      content = <LocationsPage />
      break
    case 'rescuers':
      content = <RescuersPage />
      break
    case 'notifications':
      content = <NotificationsPage onNavigate={navigate} />
      break
    case 'districts':
      content = <DistrictsPage />
      break
    case 'profile':
      content = <ProfilePage user={user} onUserUpdated={setUser} />
      break
    default:
      content = <DashboardPage role={user.role} onNavigate={navigate} />
  }

  return (
    <Layout
      user={user}
      view={view}
      focusId={route.id}
      onNavigate={navigate}
      onSignOut={handleSignOut}
    >
      <div key={view}>{content}</div>
    </Layout>
  )
}
