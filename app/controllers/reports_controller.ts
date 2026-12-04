import type { HttpContext } from '@adonisjs/core/http'
import Report from '../models/report.js'
import Animal from '../models/animal.js'
import User from '../models/user.js'
import { currentUserId, currentUserRole, isStaff, isRescueTeam } from '../helpers/auth.js'
import { recordAudit } from '../helpers/audit.js'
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
    // them or submitted by them. Staff/admin and barangay officials (who
    // verify local reports) see the wider queue.
    if (!isStaff(ctx) && currentUserRole(ctx) !== 'barangay_official') {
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

    if (!isStaff(ctx) && currentUserRole(ctx) !== 'barangay_official') {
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

    await recordAudit(ctx, {
      entity: 'report',
      action: 'create',
      entityId: report._id,
      summary: `Stray ${report.animalType} reported at ${report.location}`,
      metadata: {
        priority: report.priority,
        barangayId: report.barangayId,
        imageCount: report.images?.length ?? 0,
      },
    })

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
    const target = await User.findById(targetId).select('fullName role isActive')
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

    const previousStatus = report.status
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
    if (report.reporterId) {
      await notificationService.notify(
        report.reporterId.toString(),
        'Rescue team assigned',
        `A rescuer is now handling the ${report.animalType} you reported.`,
        'rescue',
        `/reports/${report._id}`
      )
    }

    await recordAudit(ctx, {
      entity: 'report',
      action: 'assign',
      entityId: report._id,
      summary: `Report assigned to ${target.fullName}`,
      changes: { status: { from: previousStatus, to: 'assigned' } },
      metadata: { assignedTo: targetId, assignedToName: target.fullName },
    })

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

    const { rescueNotes, rescueProofImages } = ctx.request.only([
      'rescueNotes',
      'rescueProofImages',
    ])

    report.status = 'rescued'
    report.rescuedAt = new Date()
    report.assignedTo = report.assignedTo ?? (currentUserId(ctx) as any)
    report.rescueNotes = rescueNotes ? String(rescueNotes).slice(0, 4000) : report.rescueNotes
    if (Array.isArray(rescueProofImages)) {
      report.rescueProofImages = rescueProofImages.slice(0, 10).map(String)
    }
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
      rescueNotes: report.rescueNotes,
      rescueProofImages: report.rescueProofImages,
    })

    if (report.reporterId) {
      await notificationService.notify(
        report.reporterId.toString(),
        'Stray rescued',
        `The stray ${report.animalType} you reported has been rescued and is now in Carezone care.`,
        'rescue',
        `/animals/${animal._id}`
      )
    }

    await recordAudit(ctx, {
      entity: 'report',
      action: 'rescue',
      entityId: report._id,
      summary: `Stray ${report.animalType} rescued at ${report.location}`,
      changes: { status: { from: 'pending_or_assigned', to: 'rescued' } },
      metadata: {
        animalId: animal._id,
        proofCount: report.rescueProofImages?.length ?? 0,
        rescueNotes: report.rescueNotes ? 'provided' : 'not provided',
      },
    })

    return ctx.response.ok({ report, animal })
  }

  /**
   * Barangay officials and staff can verify that a report is genuine (or flag
   * it) before rescue resources are committed. This is deliberately separate
   * from the rescue state so verification remains visible in the record.
   */
  async verify(ctx: HttpContext) {
    const role = currentUserRole(ctx)
    if (!isStaff(ctx) && role !== 'barangay_official') {
      return ctx.response.forbidden({
        message: 'Only barangay officials, staff and admins can verify reports',
      })
    }

    const report = await Report.findById(ctx.params.id)
    if (!report) {
      return ctx.response.notFound({ message: 'Report not found' })
    }

    const { status, notes } = ctx.request.only(['status', 'notes'])
    if (!['verified', 'flagged'].includes(status)) {
      return ctx.response.badRequest({ message: 'status must be verified or flagged' })
    }

    report.verification = {
      status,
      notes: notes ? String(notes).slice(0, 2000) : undefined,
      verifiedBy: currentUserId(ctx) as any,
      verifiedAt: new Date(),
    }
    await report.save()

    if (report.reporterId) {
      await notificationService.notify(
        report.reporterId.toString(),
        status === 'verified' ? 'Report verified' : 'Report needs attention',
        status === 'verified'
          ? 'A barangay official verified your stray report.'
          : 'A barangay official flagged your report for clarification.',
        'report',
        `/reports/${report._id}`
      )
    }

    await recordAudit(ctx, {
      entity: 'report',
      action: 'verify',
      entityId: report._id,
      summary: `Report marked ${status} by barangay verification`,
      changes: { verification: { from: 'unverified', to: status } },
      metadata: { notes: notes ?? null },
    })

    return ctx.response.ok({ report })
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
    const previousStatus = report.status
    report.status = 'rejected'
    report.notes = reason
    await report.save()

    if (report.reporterId) {
      await notificationService.notify(
        report.reporterId.toString(),
        'Report closed as rejected',
        reason || 'The rescue team could not accept this stray report.',
        'report',
        `/reports/${report._id}`
      )
    }

    await recordAudit(ctx, {
      entity: 'report',
      action: 'reject',
      entityId: report._id,
      summary: `Report rejected${reason ? `: ${reason}` : ''}`,
      changes: { status: { from: previousStatus, to: 'rejected' } },
    })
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
    const previousStatus = report.status
    report.status = 'closed'
    await report.save()

    await recordAudit(ctx, {
      entity: 'report',
      action: 'close',
      entityId: report._id,
      summary: 'Stray report closed',
      changes: { status: { from: previousStatus, to: 'closed' } },
    })
    return ctx.response.ok({ report })
  }
}
