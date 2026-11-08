import type { HttpContext } from '@adonisjs/core/http'
import Report from '../models/report.js'
import Animal from '../models/animal.js'
import User from '../models/user.js'
import { currentUserId, isStaff, isRescueTeam } from '../helpers/auth.js'
import { paginatedResult } from '../helpers/pagination.js'
import notificationService from '../services/notification_service.js'

function buildAnimalName(type: string) {
  return type === 'cat' ? 'Unnamed Cat' : 'Unnamed Dog'
}

export default class ReportsController {
  async index(ctx: HttpContext) {
    const { status, barangayId, assignedTo, mine } = ctx.request.qs()
    const query: any = {}
    if (status) query.status = status
    if (barangayId) query.barangayId = barangayId
    if (assignedTo) query.assignedTo = assignedTo
    if (mine === 'true') query.reporterId = currentUserId(ctx)

    // Adopters only see their own reports. Rescuers see reports assigned to
    // them or submitted by them. Staff/admin see everything.
    if (!isStaff(ctx)) {
      const userId = currentUserId(ctx)
      if (isRescueTeam(ctx)) {
        query.$or = [{ reporterId: userId }, { assignedTo: userId }]
      } else {
        query.reporterId = userId
      }
    }

    const queryBuilder = Report.find(query)
      .populate('reporterId', 'fullName email phoneNumber')
      .populate('barangayId', 'name district')
      .populate('assignedTo', 'fullName email')
      .sort({ createdAt: -1 })

    const { data: reports, meta } = await paginatedResult(ctx, queryBuilder, () =>
      Report.countDocuments(query)
    )
    return ctx.response.ok({ reports, ...(meta ? { meta } : {}) })
  }

  async show(ctx: HttpContext) {
    const report = await Report.findById(ctx.params.id)
      .populate('reporterId', 'fullName email phoneNumber')
      .populate('barangayId', 'name district')
      .populate('assignedTo', 'fullName email')
    if (!report) {
      return ctx.response.notFound({ message: 'Report not found' })
    }

    if (!isStaff(ctx)) {
      const userId = currentUserId(ctx)
      const reporterId = (report.reporterId as any)?._id ?? report.reporterId
      const assignedId = (report.assignedTo as any)?._id ?? report.assignedTo
      if (reporterId?.toString() !== userId && assignedId?.toString() !== userId) {
        return ctx.response.forbidden({ message: 'You cannot view this report' })
      }
    }

    return ctx.response.ok({ report })
  }

  /**
   * Public endpoint: anyone (including unauthenticated visitors) can report
   * a stray cat or dog.
   */
  async store(ctx: HttpContext) {
    const data = ctx.request.only([
      'animalType',
      'description',
      'location',
      'barangayId',
      'images',
      'contactNumber',
      'priority',
    ])

    if (!['cat', 'dog'].includes(data.animalType)) {
      return ctx.response.badRequest({ message: 'Only cats and dogs can be reported' })
    }
    if (!data.description || !data.location) {
      return ctx.response.badRequest({ message: 'description and location are required' })
    }

    const report = await Report.create({
      ...data,
      reporterId: currentUserId(ctx),
      status: 'pending',
    })

    // Notify admins and staff of the new report.
    const staff = await User.find({ role: { $in: ['admin', 'staff'] }, isActive: true }).select(
      '_id'
    )
    await notificationService.notifyMany(
      staff.map((u) => u._id.toString()),
      'New stray report',
      `A stray ${data.animalType} was reported in ${data.location}.`,
      'report',
      `/reports/${report._id}`
    )

    return ctx.response.created({ report })
  }

  /**
   * Assign a report to a rescuer. Supports the "hybrid" model where staff
   * can assign manually or a rescuer can self-claim.
   */
  async assign(ctx: HttpContext) {
    const report = await Report.findById(ctx.params.id)
    if (!report) {
      return ctx.response.notFound({ message: 'Report not found' })
    }

    const { assignedTo } = ctx.request.only(['assignedTo'])
    const targetId = assignedTo || currentUserId(ctx)
    if (!targetId) {
      return ctx.response.badRequest({ message: 'assignedTo is required' })
    }

    // Only active rescue-team members can be assigned a report.
    const target = await User.findById(targetId).select('role isActive')
    if (
      !target ||
      !target.isActive ||
      !['admin', 'staff', 'rescuer', 'barangay_official'].includes(target.role)
    ) {
      return ctx.response.badRequest({ message: 'assignedTo must be an active rescue-team member' })
    }

    if (['rescued', 'closed', 'rejected'].includes(report.status)) {
      return ctx.response.badRequest({ message: `Cannot assign a ${report.status} report` })
    }

    report.assignedTo = targetId as any
    report.status = 'assigned'
    await report.save()

    if (targetId) {
      await notificationService.notify(
        targetId.toString(),
        'Rescue assigned',
        `You have been assigned to rescue a stray ${report.animalType} at ${report.location}.`,
        'rescue',
        `/reports/${report._id}`
      )
    }

    return ctx.response.ok({ report })
  }

  async rescue(ctx: HttpContext) {
    const report = await Report.findById(ctx.params.id)
    if (!report) {
      return ctx.response.notFound({ message: 'Report not found' })
    }
    if (report.status === 'rescued') {
      return ctx.response.badRequest({ message: 'This report has already been rescued' })
    }
    if (['closed', 'rejected'].includes(report.status)) {
      return ctx.response.badRequest({ message: `Cannot rescue a ${report.status} report` })
    }

    // A rescuer may only rescue a report assigned to them; staff/admin can
    // rescue any pending report.
    if (!isStaff(ctx) && report.assignedTo) {
      const assignedId = (report.assignedTo as any)?._id ?? report.assignedTo
      if (assignedId?.toString() !== currentUserId(ctx)) {
        return ctx.response.forbidden({ message: 'This report is assigned to another rescuer' })
      }
    }

    report.status = 'rescued'
    await report.save()

    const animal = await Animal.create({
      name: buildAnimalName(report.animalType),
      type: report.animalType,
      location: report.location,
      barangayId: report.barangayId,
      rescuedBy: currentUserId(ctx),
      status: 'rescued',
      description: report.description,
      images: report.images,
    })

    if (report.reporterId) {
      await notificationService.notify(
        report.reporterId.toString(),
        'Stray rescued',
        `The stray ${report.animalType} you reported has been rescued.`,
        'rescue',
        `/animals/${animal._id}`
      )
    }

    return ctx.response.ok({ report, animal })
  }

  async reject(ctx: HttpContext) {
    const report = await Report.findById(ctx.params.id)
    if (!report) {
      return ctx.response.notFound({ message: 'Report not found' })
    }
    if (['rescued', 'closed', 'rejected'].includes(report.status)) {
      return ctx.response.badRequest({ message: `Cannot reject a ${report.status} report` })
    }
    const { reason } = ctx.request.only(['reason'])
    report.status = 'rejected'
    report.notes = reason
    await report.save()
    return ctx.response.ok({ report })
  }

  async close(ctx: HttpContext) {
    const report = await Report.findById(ctx.params.id)
    if (!report) {
      return ctx.response.notFound({ message: 'Report not found' })
    }
    if (report.status === 'closed') {
      return ctx.response.badRequest({ message: 'This report is already closed' })
    }
    report.status = 'closed'
    await report.save()
    return ctx.response.ok({ report })
  }
}
