import type { HttpContext } from '@adonisjs/core/http'
import Foster from '../models/foster.js'
import Animal from '../models/animal.js'
import User from '../models/user.js'
import { currentUserId, isStaff } from '../helpers/auth.js'
import { recordAudit } from '../helpers/audit.js'
import { paginatedResult } from '../helpers/pagination.js'
import notificationService from '../services/notification_service.js'

export default class FostersController {
  async index(ctx: HttpContext) {
    const { status, fosterId, animalId, mine } = ctx.request.qs()
    const query: any = {}
    if (status) query.status = status
    if (fosterId) query.fosterId = fosterId
    if (animalId) query.animalId = animalId
    if (mine === 'true') query.fosterId = currentUserId(ctx)

    // Foster parents only see their own records; staff/admin see everything.
    if (!isStaff(ctx)) {
      query.fosterId = currentUserId(ctx)
    }

    const queryBuilder = Foster.find(query)
      .populate('animalId', 'name type status')
      .populate('fosterId', 'fullName email phoneNumber')
      .populate('assignedBy', 'fullName')
      .sort({ createdAt: -1 })

    const { data: fosters, meta } = await paginatedResult(ctx, queryBuilder, () =>
      Foster.countDocuments(query)
    )
    return ctx.response.ok({ fosters, ...(meta ? { meta } : {}) })
  }

  async show(ctx: HttpContext) {
    const foster = await Foster.findById(ctx.params.id)
      .populate('animalId', 'name type status')
      .populate('fosterId', 'fullName email phoneNumber')
    if (!foster) {
      return ctx.response.notFound({ message: 'Foster record not found' })
    }

    if (!isStaff(ctx) && foster.fosterId?.toString() !== currentUserId(ctx)) {
      return ctx.response.forbidden({ message: 'You cannot view this foster record' })
    }

    return ctx.response.ok({ foster })
  }

  async store(ctx: HttpContext) {
    if (!isStaff(ctx)) {
      return ctx.response.forbidden({ message: 'Only staff and admins can assign fosters' })
    }

    const data = ctx.request.only(['animalId', 'fosterId', 'startDate', 'endDate', 'notes'])
    if (!data.animalId || !data.fosterId || !data.startDate) {
      return ctx.response.badRequest({ message: 'animalId, fosterId and startDate are required' })
    }
    if (Number.isNaN(new Date(data.startDate).getTime())) {
      return ctx.response.badRequest({ message: 'startDate must be a valid date' })
    }
    if (data.endDate && Number.isNaN(new Date(data.endDate).getTime())) {
      return ctx.response.badRequest({ message: 'endDate must be a valid date' })
    }

    const animal = await Animal.findById(data.animalId)
    if (!animal) {
      return ctx.response.notFound({ message: 'Animal not found' })
    }
    if (animal.status === 'adopted') {
      return ctx.response.badRequest({ message: 'An adopted animal cannot be fostered' })
    }

    const fosterUser = await User.findById(data.fosterId).select('role isActive')
    if (!fosterUser || !fosterUser.isActive) {
      return ctx.response.badRequest({ message: 'fosterId must be an active user' })
    }

    // An animal can only have one active foster at a time.
    const activeForAnimal = await Foster.findOne({ animalId: data.animalId, status: 'active' })
    if (activeForAnimal) {
      return ctx.response.badRequest({ message: 'This animal already has an active foster' })
    }

    const foster = await Foster.create({
      ...data,
      assignedBy: currentUserId(ctx),
      status: 'active',
    })
    animal.status = 'fostered'
    await animal.save()

    await notificationService.notify(
      data.fosterId.toString(),
      'Foster assignment',
      'You have been assigned a new foster animal.',
      'foster',
      `/fosters/${foster._id}`
    )

    await recordAudit(ctx, {
      entity: 'foster',
      action: 'create',
      entityId: foster._id,
      summary: `Foster placement created for ${animal.name ?? animal.type}`,
      metadata: { animalId: animal._id, fosterId: data.fosterId, startDate: data.startDate },
    })

    return ctx.response.created({ foster })
  }

  async complete(ctx: HttpContext) {
    if (!isStaff(ctx)) {
      return ctx.response.forbidden({ message: 'Only staff and admins can complete fosters' })
    }

    const foster = await Foster.findById(ctx.params.id)
    if (!foster) {
      return ctx.response.notFound({ message: 'Foster record not found' })
    }
    if (foster.status !== 'active') {
      return ctx.response.badRequest({
        message: `Cannot complete a ${foster.status} foster record`,
      })
    }

    foster.status = 'completed'
    foster.endDate = new Date()
    await foster.save()

    const animal = await Animal.findById(foster.animalId)
    if (animal && animal.status === 'fostered') {
      animal.status = 'under_care'
      await animal.save()
    }

    await recordAudit(ctx, {
      entity: 'foster',
      action: 'complete',
      entityId: foster._id,
      summary: 'Foster placement completed',
      changes: { status: { from: 'active', to: 'completed' } },
    })

    return ctx.response.ok({ foster })
  }

  async cancel(ctx: HttpContext) {
    if (!isStaff(ctx)) {
      return ctx.response.forbidden({ message: 'Only staff and admins can cancel fosters' })
    }

    const foster = await Foster.findById(ctx.params.id)
    if (!foster) {
      return ctx.response.notFound({ message: 'Foster record not found' })
    }
    if (foster.status !== 'active') {
      return ctx.response.badRequest({ message: `Cannot cancel a ${foster.status} foster record` })
    }

    foster.status = 'cancelled'
    foster.endDate = new Date()
    await foster.save()

    const animal = await Animal.findById(foster.animalId)
    if (animal && animal.status === 'fostered') {
      animal.status = 'under_care'
      await animal.save()
    }

    await recordAudit(ctx, {
      entity: 'foster',
      action: 'update',
      entityId: foster._id,
      summary: 'Foster placement cancelled',
      changes: { status: { from: 'active', to: 'cancelled' } },
    })

    return ctx.response.ok({ foster })
  }

  async destroy(ctx: HttpContext) {
    if (!isStaff(ctx)) {
      return ctx.response.forbidden({ message: 'Only staff and admins can delete fosters' })
    }

    const foster = await Foster.findByIdAndDelete(ctx.params.id)
    if (!foster) {
      return ctx.response.notFound({ message: 'Foster record not found' })
    }
    await recordAudit(ctx, {
      entity: 'foster',
      action: 'delete',
      entityId: ctx.params.id,
      summary: 'Foster record deleted',
      metadata: { animalId: foster.animalId, fosterId: foster.fosterId },
    })
    return ctx.response.ok({ message: 'Foster record deleted' })
  }
}
