import { useState } from 'react'
import { ApiError } from '../api'
import { EmptyState, ErrorBanner, formatDateTime, PageHeader } from '../components/ui'
import { useNotifications } from '../hooks'
import type { View } from '../roles'

interface NotificationsPageProps {
  onNavigate: (view: View, id?: string) => void
}

const LINK_VIEWS: Record<string, View> = {
  reports: 'reports',
  animals: 'animals',
  adoptions: 'adoptions',
  donations: 'donations',
  fosters: 'fosters',
  messages: 'messages',
}

export default function NotificationsPage({ onNavigate }: NotificationsPageProps) {
  const { notifications, unread, loading, markRead, markAllRead } = useNotifications()
  const [error, setError] = useState<string | null>(null)

  function follow(notificationId: string, link?: string) {
    void markRead(notificationId).catch(() => undefined)
    if (!link) return
    const [, section, ...rest] = link.split('/')
    const view = LINK_VIEWS[section]
    if (view) onNavigate(view, rest.join('/') || undefined)
  }

  async function handleMarkAll() {
    setError(null)
    try {
      await markAllRead()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not mark notifications as read.')
    }
  }

  return (
    <div className="stack-lg">
      <PageHeader
        title="Notifications"
        subtitle={`${unread} unread · updates arrive here in real time.`}
        actions={
          <button className="btn btn-ghost" disabled={unread === 0} onClick={() => void handleMarkAll()}>
            Mark all as read
          </button>
        }
      />

      <ErrorBanner message={error} />
      {loading ? <p className="muted">Loading notifications…</p> : null}
      {!loading && notifications.length === 0 ? (
        <EmptyState
          icon="🔔"
          title="You're all caught up"
          message="Adoption updates, rescue assignments and donation confirmations will appear here."
        />
      ) : null}

      {!loading && notifications.length > 0 ? (
        <section className="card notification-list">
          {notifications.map((notification) => (
            <button
              type="button"
              key={notification._id}
              className={`notification-item${notification.isRead ? '' : ' is-unread'}`}
              onClick={() => follow(notification._id, notification.link)}
            >
              <span className="notification-icon" aria-hidden="true">
                {notification.type === 'adoption'
                  ? '🏡'
                  : notification.type === 'rescue'
                    ? '🚑'
                    : notification.type === 'donation'
                      ? '💛'
                      : notification.type === 'report'
                        ? '📍'
                        : '🔔'}
              </span>
              <span className="notification-copy">
                <strong>{notification.title}</strong>
                <span>{notification.message}</span>
                <small className="muted">{formatDateTime(notification.createdAt)}</small>
              </span>
              {!notification.isRead ? <span className="unread-dot" aria-label="Unread" /> : null}
            </button>
          ))}
        </section>
      ) : null}
    </div>
  )
}
