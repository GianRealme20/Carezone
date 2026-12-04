import type { HttpContext } from '@adonisjs/core/http'
import Animal from '../models/animal.js'
import MedicalRecord from '../models/medical_record.js'
import { currentUserRole, currentUserId, isStaff } from '../helpers/auth.js'
import { changedFields, recordAudit } from '../helpers/audit.js'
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
      'vaccinationDueDate',
    ])

    if (!['cat', 'dog'].includes(data.type)) {
      return ctx.response.badRequest({ message: 'Only cats and dogs are supported' })
    }

    const animal = await Animal.create({
      ...data,
      reportedBy: currentUserId(ctx),
      status: 'reported',
    })

    await recordAudit(ctx, {
      entity: 'animal',
      action: 'create',
      entityId: animal._id,
      summary: `Animal record created for ${animal.name ?? animal.type}`,
      metadata: { type: animal.type, status: animal.status },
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
      'lastVaccinatedAt',
      'vaccinationDueDate',
      'rescueNotes',
      'rescueProofImages',
    ])

    if (data.type && !['cat', 'dog'].includes(data.type)) {
      return ctx.response.badRequest({ message: 'Only cats and dogs are supported' })
    }

    const before = animal.toObject()
    animal.set(data)
    await animal.save()

    await recordAudit(ctx, {
      entity: 'animal',
      action: 'update',
      entityId: animal._id,
      summary: `Animal record updated for ${animal.name ?? animal.type}`,
      changes: changedFields(before, animal.toObject()),
    })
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
    const snapshot = {
      name: animal.name,
      type: animal.type,
      status: animal.status,
      location: animal.location,
    }
    await animal.deleteOne()
    await recordAudit(ctx, {
      entity: 'animal',
      action: 'delete',
      entityId: ctx.params.id,
      summary: `Animal record deleted for ${animal.name ?? animal.type}`,
      metadata: snapshot,
    })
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
    const previousStatus = animal.status
    animal.status = 'available_for_adoption'
    await animal.save()
    await recordAudit(ctx, {
      entity: 'animal',
      action: 'publish',
      entityId: animal._id,
      summary: `${animal.name ?? animal.type} published for adoption`,
      changes: { status: { from: previousStatus, to: 'available_for_adoption' } },
    })
    return ctx.response.ok({ animal })
  }

  /** Animals whose next vaccination is due soon or already overdue. */
  async vaccinationDue(ctx: HttpContext) {
    if (!isStaff(ctx)) {
      return ctx.response.forbidden({ message: 'Only staff and admins can view vaccination reminders' })
    }

    const { withinDays } = ctx.request.qs()
    const days = Number(withinDays ?? 30)
    const now = new Date()
    const horizon = new Date(now.getTime() + (Number.isFinite(days) ? days : 30) * 86_400_000)

    const animals = await Animal.find({
      vaccinationDueDate: { $lte: horizon },
      status: { $nin: ['deceased', 'adopted'] },
    })
      .populate('barangayId', 'name district')
      .sort({ vaccinationDueDate: 1 })
      .limit(200)

    const overdue = animals.filter(
      (animal) => animal.vaccinationDueDate && animal.vaccinationDueDate < now
    ).length

    return ctx.response.ok({
      animals,
      summary: { due: animals.length, overdue, horizon: horizon.toISOString() },
    })
  }

  /**
   * Records a vaccination and resets the reminder date. The medical record is
   * the permanent history; the animal fields make the next due date visible
   * in lists and the operational calendar.
   */
  async recordVaccination(ctx: HttpContext) {
    if (!isStaff(ctx)) {
      return ctx.response.forbidden({ message: 'Only staff and admins can record vaccinations' })
    }

    const animal = await Animal.findById(ctx.params.id)
    if (!animal) {
      return ctx.response.notFound({ message: 'Animal not found' })
    }

    const { vaccinationDate, dueDate, vaccinationType, veterinarian, notes, cost } =
      ctx.request.only(['vaccinationDate', 'dueDate', 'vaccinationType', 'veterinarian', 'notes', 'cost'])
    const givenAt = vaccinationDate ? new Date(vaccinationDate) : new Date()
    const dueAt = dueDate ? new Date(dueDate) : null
    if (Number.isNaN(givenAt.getTime())) {
      return ctx.response.badRequest({ message: 'vaccinationDate must be a valid date' })
    }
    if (dueDate && (!dueAt || Number.isNaN(dueAt.getTime()))) {
      return ctx.response.badRequest({ message: 'dueDate must be a valid date' })
    }

    const record = await MedicalRecord.create({
      animalId: animal._id,
      vaccinationDate: givenAt,
      vaccinationType,
      veterinarian,
      notes,
      cost: cost === undefined || cost === null || cost === '' ? undefined : Number(cost),
      recordedBy: currentUserId(ctx),
    })

    animal.isVaccinated = true
    animal.lastVaccinatedAt = givenAt
    animal.vaccinationDueDate = dueAt ?? undefined
    await animal.save()

    await recordAudit(ctx, {
      entity: 'animal',
      action: 'vaccinate',
      entityId: animal._id,
      summary: `Vaccination recorded for ${animal.name ?? animal.type}`,
      metadata: {
        medicalRecordId: record._id,
        vaccinationType: vaccinationType ?? null,
        dueDate: dueAt?.toISOString() ?? null,
      },
    })

    return ctx.response.created({ animal, record })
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
