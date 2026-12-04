import { useCallback, useEffect, useState } from 'react'
import { api, ApiError } from './api'
import type { AppNotification } from './types'

/**
 * Small data-loading helper used by every workflow screen. `reload()` is
 * called after a mutation so the list always reflects what the API stored.
 */
export function useResource<T>(fetcher: () => Promise<T>, deps: readonly unknown[] = []) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)

  const reload = useCallback(() => setVersion((current) => current + 1), [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)

    fetcher()
      .then((result) => {
        if (!cancelled) setData(result)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof ApiError || err instanceof Error
              ? err.message
              : 'Could not load this information.'
          )
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
    // The fetcher is recreated on render; `deps` + `version` control refreshes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version])

  return { data, setData, loading, error, reload }
}

interface NotificationState {
  notifications: AppNotification[]
  unread: number
  loading: boolean
}

let notificationState: NotificationState = { notifications: [], unread: 0, loading: true }
const notificationListeners = new Set<(state: NotificationState) => void>()
let notificationSource: EventSource | null = null

function publishNotifications(next: NotificationState) {
  notificationState = next
  notificationListeners.forEach((listener) => listener(next))
}

async function refreshNotifications() {
  try {
    const response = await api.notifications()
    publishNotifications({
      notifications: response.notifications,
      unread: response.unread,
      loading: false,
    })
  } catch {
    publishNotifications({ ...notificationState, loading: false })
  }
}

function ensureNotificationStream() {
  if (notificationSource || typeof EventSource === 'undefined') return

  const source = new EventSource('/api/notifications/stream', { withCredentials: true })
  notificationSource = source
  source.addEventListener('message', () => {
    void refreshNotifications()
  })
  source.onerror = () => {
    // EventSource reconnects on its own; the REST list remains available.
  }
}

/** Close the per-user stream when the session changes (e.g. demo role switch). */
export function resetNotifications() {
  notificationSource?.close()
  notificationSource = null
  publishNotifications({ notifications: [], unread: 0, loading: true })
}

/** Shared notification store: one SSE connection no matter how many screens use it. */
export function useNotifications() {
  const [state, setState] = useState(notificationState)

  useEffect(() => {
    notificationListeners.add(setState)
    void refreshNotifications()
    ensureNotificationStream()
    return () => {
      notificationListeners.delete(setState)
    }
  }, [])

  const markRead = useCallback(async (id: string) => {
    await api.markNotificationRead(id)
    await refreshNotifications()
  }, [])

  const markAllRead = useCallback(async () => {
    await api.markAllNotificationsRead()
    await refreshNotifications()
  }, [])

  return { ...state, refresh: refreshNotifications, markRead, markAllRead }
}
