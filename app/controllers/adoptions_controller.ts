import type { HttpContext } from '@adonisjs/core/http'
import mongoose from 'mongoose'
import logger from '@adonisjs/core/services/logger'
import Adoption from '../models/adoption.js'
import Animal from '../models/animal.js'
import User from '../models/user.js'
import { currentUserRole, currentUserId, isStaff } from '../helpers/auth.js'
import { paginatedResult } from '../helpers/pagination.js'
import notificationService from '../services/notification_service.js'

/**
 * Business rule: an adopter may keep at most 2 cats/dogs through the system.
 */
const MAX_ADOPTIONS_PER_ADOPTER = 2

/**
 * The adoption workflow is a state machine. Every action may only move an
 * application to a state that is explicitly listed here. This prevents staff
 * from skipping steps (for example finalizing straight from `inquiry`).
 */
const ADOPTION_TRANSITIONS: Record<string, string[]> = {
  inquiry: ['application_submitted', 'rejected', 'cancelled'],
  application_submitted: ['approved', 'rejected', 'cancelled'],
  approved: ['home_visit_scheduled', 'rejected', 'cancelled'],
  home_visit_scheduled: ['home_visit_completed', 'rejected', 'cancelled'],
  home_visit_completed: ['adopted', 'rejected', 'cancelled'],
  rejected: [],
  adopted: [],
  cancelled: [],
}

function canTransition(from: string, to: string) {
  return (ADOPTION_TRANSITIONS[from] ?? []).includes(to)
}

/**
 * Error used to abort a transaction while carrying the HTTP status and
 * message that should be returned to the client.
 */
class AdoptionRuleError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
    this.name = 'AdoptionRuleError'
  }
}

/**
 * Runs the callback inside a MongoDB transaction when the server supports it
 * (Atlas / replica sets) and transparently falls back to a normal execution
 * on standalone MongoDB deployments that do not support transactions.
 */
async function withOptionalTransaction<T>(
  fn: (session?: mongoose.ClientSession) => Promise<T>
): Promise<T> {
  const session = await mongoose.startSession()
  try {
    try {
      let result!: T
      await session.withTransaction(async () => {
        result = await fn(session)
      })
      return result
    } catch (error: any) {
      const transactionsUnsupported =
        error?.code === 20 || /Transaction numbers are only allowed/i.test(error?.message ?? '')
      if (!transactionsUnsupported) {
        throw error
      }
      logger.warn(
        '[adoptions] MongoDB transactions are not supported by this server; finalizing without a transaction'
      )
      return fn(undefined)
    }
  } finally {
    await session.endSession()
  }
}

function ruleErrorResponse(ctx: HttpContext, error: AdoptionRuleError) {
  if (error.status === 404) {
    return ctx.response.notFound({ message: error.message })
  }
  return ctx.response.badRequest({ message: error.message })
}

export default class AdoptionsController {
  async index(ctx: HttpContext) {
    const { status, adopterId, animalId, mine } = ctx.request.qs()
    const query: any = {}
    if (status) query.status = status
    if (adopterId) query.adopterId = adopterId
    if (animalId) query.animalId = animalId
    if (mine === 'true') query.adopterId = currentUserId(ctx)

    // Adopters can only list their own applications.
    if (!isStaff(ctx)) {
      query.adopterId = currentUserId(ctx)
    }

    const queryBuilder = Adoption.find(query)
      .populate('animalId')
      .populate('adopterId', 'fullName email phoneNumber address')
      .populate('approvedBy', 'fullName')
      .populate('homeVisitBy', 'fullName')
      .sort({ createdAt: -1 })

    const { data: adoptions, meta } = await paginatedResult(ctx, queryBuilder, () =>
      Adoption.countDocuments(query)
    )
    return ctx.response.ok({ adoptions, ...(meta ? { meta } : {}) })
  }

  async show(ctx: HttpContext) {
    const adoption = await Adoption.findById(ctx.params.id)
      .populate('animalId')
      .populate('adopterId', 'fullName email phoneNumber address')
      .populate('approvedBy', 'fullName')
      .populate('homeVisitBy', 'fullName')
    if (!adoption) {
      return ctx.response.notFound({ message: 'Adoption not found' })
    }

    if (!isStaff(ctx) && adoption.adopterId?.toString() !== currentUserId(ctx)) {
      return ctx.response.forbidden({ message: 'You cannot view this adoption' })
    }

    return ctx.response.ok({ adoption })
  }

  /**
   * Step 1: inquiry. Verifies the 2-pet limit and that the animal is available.
   */
  async inquire(ctx: HttpContext) {
    const { animalId } = ctx.request.only(['animalId'])
    const adopterId = currentUserId(ctx)
    if (!animalId || !adopterId) {
      return ctx.response.badRequest({ message: 'animalId is required' })
    }

    const animal = await Animal.findById(animalId)
    if (!animal) {
      return ctx.response.notFound({ message: 'Animal not found' })
    }
    if (animal.status === 'adopted') {
      return ctx.response.badRequest({ message: 'Animal has already been adopted' })
    }
    if (animal.status !== 'available_for_adoption') {
      return ctx.response.badRequest({
        message: 'This animal is not currently available for adoption',
      })
    }

    const adoptedCount = await Adoption.countDocuments({ adopterId, status: 'adopted' })
    if (adoptedCount >= MAX_ADOPTIONS_PER_ADOPTER) {
      return ctx.response.badRequest({
        message: `An adopter may keep at most ${MAX_ADOPTIONS_PER_ADOPTER} animals through Carezone.`,
      })
    }

    const existing = await Adoption.findOne({
      animalId,
      adopterId,
      status: { $nin: ['rejected', 'cancelled'] },
    })
    if (existing) {
      return ctx.response.badRequest({
        message: 'You already have an active application for this animal',
      })
    }

    const adoption = await Adoption.create({ animalId, adopterId, status: 'inquiry' })

    const admins = await User.find({ role: { $in: ['admin', 'staff'] } }).select('_id')
    await notificationService.notifyMany(
      admins.map((u) => u._id.toString()),
      'New adoption inquiry',
      `A new adoption inquiry was submitted for ${animal.name ?? animal.type}.`,
      'adoption',
      `/adoptions/${adoption._id}`
    )

    return ctx.response.created({ adoption })
  }

  async submitApplication(ctx: HttpContext) {
    const adoption = await Adoption.findById(ctx.params.id)
    if (!adoption) {
      return ctx.response.notFound({ message: 'Adoption not found' })
    }

    const role = currentUserRole(ctx)
    if (
      adoption.adopterId?.toString() !== currentUserId(ctx) &&
      !['admin', 'staff'].includes(role ?? '')
    ) {
      return ctx.response.forbidden({ message: 'You can only update your own application' })
    }

    if (!canTransition(adoption.status, 'application_submitted')) {
      return ctx.response.badRequest({
        message: `Cannot submit an application from the "${adoption.status}" state`,
      })
    }

    const applicationForm = ctx.request.only([
      'fullName',
      'age',
      'address',
      'phoneNumber',
      'occupation',
      'householdMembers',
      'hasOtherPets',
      'experienceWithPets',
      'reasonForAdoption',
      'agreeToHomeVisit',
    ])

    adoption.applicationForm = applicationForm
    adoption.status = 'application_submitted'
    await adoption.save()
    return ctx.response.ok({ adoption })
  }

  async approve(ctx: HttpContext) {
    if (!isStaff(ctx)) {
      return ctx.response.forbidden({ message: 'Only staff and admins can approve applications' })
    }

    const adoption = await Adoption.findById(ctx.params.id)
    if (!adoption) {
      return ctx.response.notFound({ message: 'Adoption not found' })
    }
    if (!canTransition(adoption.status, 'approved')) {
      return ctx.response.badRequest({
        message: `Cannot approve an application from the "${adoption.status}" state`,
      })
    }

    adoption.status = 'approved'
    adoption.approvedBy = currentUserId(ctx) as any
    await adoption.save()

    if (adoption.adopterId) {
      await notificationService.notify(
        adoption.adopterId.toString(),
        'Adoption approved',
        'Your adoption application has been approved. A home visit will be scheduled next.',
        'adoption',
        `/adoptions/${adoption._id}`
      )
    }

    return ctx.response.ok({ adoption })
  }

  async scheduleHomeVisit(ctx: HttpContext) {
    if (!isStaff(ctx)) {
      return ctx.response.forbidden({ message: 'Only staff and admins can schedule home visits' })
    }

    const adoption = await Adoption.findById(ctx.params.id)
    if (!adoption) {
      return ctx.response.notFound({ message: 'Adoption not found' })
    }
    if (!canTransition(adoption.status, 'home_visit_scheduled')) {
      return ctx.response.badRequest({
        message: `Cannot schedule a home visit from the "${adoption.status}" state`,
      })
    }

    const { homeVisitDate, homeVisitBy } = ctx.request.only(['homeVisitDate', 'homeVisitBy'])
    if (!homeVisitDate || Number.isNaN(new Date(homeVisitDate).getTime())) {
      return ctx.response.badRequest({ message: 'A valid homeVisitDate is required' })
    }

    adoption.homeVisitDate = homeVisitDate
    if (homeVisitBy) adoption.homeVisitBy = homeVisitBy
    adoption.status = 'home_visit_scheduled'
    await adoption.save()

    if (adoption.adopterId) {
      await notificationService.notify(
        adoption.adopterId.toString(),
        'Home visit scheduled',
        `Your home visit is scheduled for ${new Date(homeVisitDate).toLocaleString()}.`,
        'adoption',
        `/adoptions/${adoption._id}`
      )
    }

    return ctx.response.ok({ adoption })
  }

  async completeHomeVisit(ctx: HttpContext) {
    if (!isStaff(ctx)) {
      return ctx.response.forbidden({ message: 'Only staff and admins can complete home visits' })
    }

    const adoption = await Adoption.findById(ctx.params.id)
    if (!adoption) {
      return ctx.response.notFound({ message: 'Adoption not found' })
    }
    if (!canTransition(adoption.status, 'home_visit_completed')) {
      return ctx.response.badRequest({
        message: `Cannot complete a home visit from the "${adoption.status}" state`,
      })
    }

    const { homeVisitNotes } = ctx.request.only(['homeVisitNotes'])

    adoption.homeVisitNotes = homeVisitNotes
    adoption.homeVisitBy = currentUserId(ctx) as any
    adoption.status = 'home_visit_completed'
    await adoption.save()
    return ctx.response.ok({ adoption })
  }

  /**
   * Final step: mark as adopted, update animal status, and enforce the
   * 2-pet limit once more before committing. Runs inside a transaction so two
   * concurrent requests cannot both finalize the same animal or exceed the
   * per-adopter limit.
   */
  async finalizeAdoption(ctx: HttpContext) {
    if (!isStaff(ctx)) {
      return ctx.response.forbidden({ message: 'Only staff and admins can finalize adoptions' })
    }

    let adoption: any
    try {
      adoption = await withOptionalTransaction(async (session) => {
        const record = await Adoption.findById(ctx.params.id).session(session ?? null)
        if (!record) {
          throw new AdoptionRuleError(404, 'Adoption not found')
        }
        if (!canTransition(record.status, 'adopted')) {
          throw new AdoptionRuleError(
            400,
            `Cannot finalize an adoption from the "${record.status}" state`
          )
        }

        const animal = await Animal.findById(record.animalId).session(session ?? null)
        if (!animal) {
          throw new AdoptionRuleError(404, 'Animal not found')
        }
        if (animal.status === 'adopted') {
          throw new AdoptionRuleError(400, 'Animal has already been adopted')
        }

        const adoptedCount = await Adoption.countDocuments({
          adopterId: record.adopterId,
          status: 'adopted',
        }).session(session ?? null)
        if (adoptedCount >= MAX_ADOPTIONS_PER_ADOPTER) {
          throw new AdoptionRuleError(
            400,
            `An adopter may keep at most ${MAX_ADOPTIONS_PER_ADOPTER} animals through Carezone.`
          )
        }

        record.status = 'adopted'
        await record.save({ session: session ?? null })
        animal.status = 'adopted'
        await animal.save({ session: session ?? null })

        return record
      })
    } catch (error) {
      if (error instanceof AdoptionRuleError) {
        return ruleErrorResponse(ctx, error)
      }
      throw error
    }

    if (adoption.adopterId) {
      await notificationService.notify(
        adoption.adopterId.toString(),
        'Adoption complete',
        'Congratulations! The adoption has been finalized.',
        'adoption',
        `/adoptions/${adoption._id}`
      )
    }

    return ctx.response.ok({ adoption })
  }

  async reject(ctx: HttpContext) {
    if (!isStaff(ctx)) {
      return ctx.response.forbidden({ message: 'Only staff and admins can reject applications' })
    }

    const adoption = await Adoption.findById(ctx.params.id)
    if (!adoption) {
      return ctx.response.notFound({ message: 'Adoption not found' })
    }
    if (!canTransition(adoption.status, 'rejected')) {
      return ctx.response.badRequest({
        message: `Cannot reject an application from the "${adoption.status}" state`,
      })
    }

    const { rejectionReason } = ctx.request.only(['rejectionReason'])

    adoption.status = 'rejected'
    adoption.rejectionReason = rejectionReason
    adoption.approvedBy = currentUserId(ctx) as any
    await adoption.save()

    if (adoption.adopterId) {
      await notificationService.notify(
        adoption.adopterId.toString(),
        'Adoption application rejected',
        rejectionReason || 'Your adoption application was rejected.',
        'adoption',
        `/adoptions/${adoption._id}`
      )
    }

    return ctx.response.ok({ adoption })
  }

  async cancel(ctx: HttpContext) {
    const adoption = await Adoption.findById(ctx.params.id)
    if (!adoption) {
      return ctx.response.notFound({ message: 'Adoption not found' })
    }

    const role = currentUserRole(ctx)
    if (
      adoption.adopterId?.toString() !== currentUserId(ctx) &&
      !['admin', 'staff'].includes(role ?? '')
    ) {
      return ctx.response.forbidden({ message: 'You can only cancel your own application' })
    }

    if (!canTransition(adoption.status, 'cancelled')) {
      return ctx.response.badRequest({
        message: `Cannot cancel an application from the "${adoption.status}" state`,
      })
    }

    adoption.status = 'cancelled'
    await adoption.save()
    return ctx.response.ok({ adoption })
  }
}
