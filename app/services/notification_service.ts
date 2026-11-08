import type { ServerResponse } from 'node:http'
import Notification from '../models/notification.js'

type Client = {
  userId: string
  res: ServerResponse
}

/**
 * Tiny in-process pub/sub used to push real-time notifications over
 * Server-Sent Events (SSE). For multi-instance deployments swap the
 * in-memory map for Redis pub/sub.
 */
class NotificationService {
  private clients = new Map<string, Set<Client>>()

  subscribe(userId: string, res: ServerResponse) {
    const client: Client = { userId, res }
    if (!this.clients.has(userId)) {
      this.clients.set(userId, new Set())
    }
    this.clients.get(userId)!.add(client)

    res.on('close', () => {
      this.clients.get(userId)?.delete(client)
      if (this.clients.get(userId)?.size === 0) {
        this.clients.delete(userId)
      }
    })
  }

  broadcastToUser(userId: string, payload: Record<string, any>) {
    const clients = this.clients.get(userId)
    if (!clients) {
      return
    }
    const data = `data: ${JSON.stringify(payload)}\n\n`
    for (const client of clients) {
      client.res.write(data)
    }
  }

  /**
   * Persists the notification then pushes it to any connected client.
   */
  async notify(userId: string, title: string, message: string, type = 'info', link?: string) {
    const notification = await Notification.create({ userId, title, message, type, link })
    this.broadcastToUser(userId, {
      event: 'notification',
      notification: notification.toObject(),
    })
    return notification
  }

  /**
   * Send the same notification to many users (e.g. all admins).
   */
  async notifyMany(
    userIds: string[],
    title: string,
    message: string,
    type = 'info',
    link?: string
  ) {
    return Promise.all(userIds.map((id) => this.notify(id, title, message, type, link)))
  }
}

export const notificationService = new NotificationService()
export default notificationService
