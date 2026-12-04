import type { HttpContext } from '@adonisjs/core/http'
import AuditLog from '../models/audit_log.js'
import { paginatedResult } from '../helpers/pagination.js'

export default class AuditController {
  async index(ctx: HttpContext) {
    const { entity, action, actorId, from, to, search } = ctx.request.qs()
    const query: any = {}
    if (entity) query.entity = entity
    if (action) query.action = action
    if (actorId) query.actorId = actorId
    if (search) {
      query.$or = [
        { summary: { $regex: search, $options: 'i' } },
        { entityId: { $regex: search, $options: 'i' } },
      ]
    }
    if (from || to) {
      query.createdAt = {}
      if (from && !Number.isNaN(new Date(from).getTime())) query.createdAt.$gte = new Date(from)
      if (to && !Number.isNaN(new Date(to).getTime())) query.createdAt.$lte = new Date(to)
    }

    const queryBuilder = AuditLog.find(query)
      .populate('actorId', 'fullName email role')
      .sort({ createdAt: -1 })

    const { data: logs, meta } = await paginatedResult(ctx, queryBuilder, () =>
      AuditLog.countDocuments(query)
    )

    return ctx.response.ok({ logs, ...(meta ? { meta } : {}) })
  }
}
