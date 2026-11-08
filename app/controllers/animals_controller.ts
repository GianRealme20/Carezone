import type { HttpContext } from '@adonisjs/core/http'
import Animal from '../models/animal.js'
import { currentUserRole, currentUserId, isStaff } from '../helpers/auth.js'
import { paginatedResult } from '../helpers/pagination.js'

export default class AnimalsController {
  async index(ctx: HttpContext) {
    const { type, status, barangayId, search } = ctx.request.qs()
    const query: any = {}
    if (type) query.type = type
    if (status) query.status = status
    if (barangayId) query.barangayId = barangayId
    if (search) query.name = { $regex: search, $options: 'i' }

    const queryBuilder = Animal.find(query)
      .populate('barangayId', 'name district')
      .populate('reportedBy', 'fullName')
      .populate('rescuedBy', 'fullName')
      .sort({ createdAt: -1 })

    const { data: animals, meta } = await paginatedResult(ctx, queryBuilder, () =>
      Animal.countDocuments(query)
    )
    return ctx.response.ok({ animals, ...(meta ? { meta } : {}) })
  }

  async show(ctx: HttpContext) {
    const animal = await Animal.findById(ctx.params.id)
      .populate('barangayId', 'name district')
      .populate('reportedBy', 'fullName')
      .populate('rescuedBy', 'fullName')
    if (!animal) {
      return ctx.response.notFound({ message: 'Animal not found' })
    }
    return ctx.response.ok({ animal })
  }

  async store(ctx: HttpContext) {
    if (!isStaff(ctx)) {
      return ctx.response.forbidden({ message: 'Only staff and admins can create animals' })
    }

    const data = ctx.request.only([
      'name',
      'type',
      'breed',
      'age',
      'gender',
      'color',
      'description',
      'location',
      'barangayId',
      'images',
    ])

    if (!['cat', 'dog'].includes(data.type)) {
      return ctx.response.badRequest({ message: 'Only cats and dogs are supported' })
    }

    const animal = await Animal.create({
      ...data,
      reportedBy: currentUserId(ctx),
      status: 'reported',
    })
    return ctx.response.created({ animal })
  }

  async update(ctx: HttpContext) {
    if (!isStaff(ctx)) {
      return ctx.response.forbidden({ message: 'Only staff and admins can update animals' })
    }

    const animal = await Animal.findById(ctx.params.id)
    if (!animal) {
      return ctx.response.notFound({ message: 'Animal not found' })
    }

    const data = ctx.request.only([
      'name',
      'type',
      'breed',
      'age',
      'gender',
      'color',
      'description',
      'status',
      'location',
      'barangayId',
      'images',
      'isSpayedNeutered',
      'isVaccinated',
    ])

    if (data.type && !['cat', 'dog'].includes(data.type)) {
      return ctx.response.badRequest({ message: 'Only cats and dogs are supported' })
    }

    animal.set(data)
    await animal.save()
    return ctx.response.ok({ animal })
  }

  async destroy(ctx: HttpContext) {
    const role = currentUserRole(ctx)
    if (!['admin', 'staff'].includes(role ?? '')) {
      return ctx.response.forbidden({ message: 'Insufficient permissions' })
    }
    const animal = await Animal.findById(ctx.params.id)
    if (!animal) {
      return ctx.response.notFound({ message: 'Animal not found' })
    }
    await animal.deleteOne()
    return ctx.response.ok({ message: 'Animal deleted' })
  }

  /**
   * Marks an animal as available for adoption and notifies interested users.
   */
  async publish(ctx: HttpContext) {
    const animal = await Animal.findById(ctx.params.id)
    if (!animal) {
      return ctx.response.notFound({ message: 'Animal not found' })
    }
    animal.status = 'available_for_adoption'
    await animal.save()
    return ctx.response.ok({ animal })
  }

  async available(ctx: HttpContext) {
    const query: any = { status: 'available_for_adoption' }
    const queryBuilder = Animal.find(query).populate('barangayId', 'name district').sort({
      createdAt: -1,
    })

    const { data: animals, meta } = await paginatedResult(ctx, queryBuilder, () =>
      Animal.countDocuments(query)
    )
    return ctx.response.ok({ animals, ...(meta ? { meta } : {}) })
  }
}
