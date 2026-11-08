import type { HttpContext } from '@adonisjs/core/http'
import Notification from '../models/notification.js'
import { currentUserId } from '../helpers/auth.js'
import { parsePagination, buildPaginationMeta, applyPagination } from '../helpers/pagination.js'
import notificationService from '../services/notification_service.js'

export default class NotificationsController {
  async index(ctx: HttpContext) {
    const userId = currentUserId(ctx)
    const options = parsePagination(ctx.request.qs())

    let query = Notification.find({ userId }).sort({ createdAt: -1 })
    if (options) {
      query = applyPagination(query, options)
    } else {
      // Keep the historical default when no pagination is requested.
      query = query.limit(50)
    }

    const [notifications, unread] = await Promise.all([
      query,
      Notification.countDocuments({ userId, isRead: false }),
    ])
    const meta = options
      ? buildPaginationMeta(await Notification.countDocuments({ userId }), options)
      : undefined

    return ctx.response.ok({ notifications, unread, ...(meta ? { meta } : {}) })
  }

  async markRead(ctx: HttpContext) {
    const userId = currentUserId(ctx)
    await Notification.updateOne({ _id: ctx.params.id, userId }, { isRead: true })
    return ctx.response.ok({ message: 'Notification marked as read' })
  }

  async markAllRead(ctx: HttpContext) {
    const userId = currentUserId(ctx)
    await Notification.updateMany({ userId, isRead: false }, { isRead: true })
    return ctx.response.ok({ message: 'All notifications marked as read' })
  }

  /**
   * Server-Sent Events stream for real-time notifications.
   */
  async stream(ctx: HttpContext) {
    const userId = currentUserId(ctx)
    if (!userId) {
      return ctx.response.unauthorized({ message: 'Not authenticated' })
    }

    const raw = ctx.response.response
    raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    })
    raw.write(': connected\n\n')

    notificationService.subscribe(userId, raw)

    // Keep the connection alive through proxies.
    const heartbeat = setInterval(() => raw.write(': ping\n\n'), 25000)
    raw.on('close', () => clearInterval(heartbeat))

    return new Promise<void>(() => {
      // intentionally never resolves; connection closes via client disconnect
    })
  }
}
