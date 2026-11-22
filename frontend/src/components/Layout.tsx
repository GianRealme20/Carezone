import type { ReactNode } from 'react'
import type { User } from '../types'

export type View = 'dashboard' | 'animals'

const ROLE_LABELS: Record<string, string> = {
  admin: 'Admin',
  staff: 'Staff',
  rescuer: 'Rescuer',
  barangay_official: 'Barangay Official',
  adopter: 'Adopter',
}

interface LayoutProps {
  user: User
  view: View
  onNavigate: (view: View) => void
  onSignOut: () => void
  children: ReactNode
}

export default function Layout({ user, view, onNavigate, onSignOut, children }: LayoutProps) {
  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-logo" aria-hidden="true">
            🐾
          </span>
          <div className="brand-text">
            <strong>Carezone</strong>
            <span>Adoption Center</span>
          </div>
        </div>

        <nav className="nav" aria-label="Main navigation">
          <button
            type="button"
            className={view === 'dashboard' ? 'nav-link is-active' : 'nav-link'}
            onClick={() => onNavigate('dashboard')}
          >
            Dashboard
          </button>
          <button
            type="button"
            className={view === 'animals' ? 'nav-link is-active' : 'nav-link'}
            onClick={() => onNavigate('animals')}
          >
            Animals
          </button>
        </nav>

        <div className="user-box">
          <div className="user-meta">
            <strong>{user.fullName}</strong>
            <span className={`role-badge role-${user.role}`}>
              {ROLE_LABELS[user.role] ?? user.role}
            </span>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </header>

      <main className="page">{children}</main>
    </div>
  )
}
