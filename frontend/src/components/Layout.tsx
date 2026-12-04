import { type ReactNode, useMemo } from 'react'
import { useNotifications } from '../hooks'
import { navigationFor, ROLE_LABELS, type View } from '../roles'
import type { User } from '../types'

interface LayoutProps {
  user: User
  view: View
  focusId?: string
  onNavigate: (view: View, id?: string) => void
  onSignOut: () => void
  children: ReactNode
}

export default function Layout({
  user,
  view,
  focusId,
  onNavigate,
  onSignOut,
  children,
}: LayoutProps) {
  const items = useMemo(() => navigationFor(user.role), [user.role])
  const { unread } = useNotifications()

  const groups = items.reduce<Record<string, typeof items>>((acc, item) => {
    if (!acc[item.group]) acc[item.group] = []
    acc[item.group].push(item)
    return acc
  }, {})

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

        <div className="user-box">
          {user.avatar ? (
            <img className="avatar" src={user.avatar} alt="" />
          ) : (
            <span className="avatar avatar-fallback" aria-hidden="true">
              {user.fullName.slice(0, 1).toUpperCase()}
            </span>
          )}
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

      <div className="app-body">
        <aside className="sidebar" aria-label="Workspace navigation">
          {Object.entries(groups).map(([group, groupItems]) => (
            <div className="nav-group" key={group}>
              <span className="nav-group-title">{group}</span>
              {groupItems.map((item) => (
                <button
                  type="button"
                  key={item.view}
                  className={
                    view === item.view ? 'nav-link is-active' : 'nav-link'
                  }
                  onClick={() => onNavigate(item.view)}
                >
                  <span aria-hidden="true">{item.icon}</span>
                  <span>{item.label}</span>
                  {item.view === 'notifications' && unread > 0 ? (
                    <span className="nav-count">{unread}</span>
                  ) : null}
                </button>
              ))}
            </div>
          ))}
          <div className="sidebar-foot">
            Signed in as <strong>{ROLE_LABELS[user.role] ?? user.role}</strong>
            <br />
            {focusId ? 'Record view' : 'Carezone workspace'}
          </div>
        </aside>

        <main className="page">{children}</main>
      </div>
    </div>
  )
}
