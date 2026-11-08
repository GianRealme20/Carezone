import type { HttpContext } from '@adonisjs/core/http'
import MedicalRecord from '../models/medical_record.js'
import Animal from '../models/animal.js'
import { currentUserId } from '../helpers/auth.js'
import { paginatedResult } from '../helpers/pagination.js'

export default class MedicalRecordsController {
  async index(ctx: HttpContext) {
    const { animalId } = ctx.request.qs()
    const query: any = {}
    if (animalId) query.animalId = animalId
    const queryBuilder = MedicalRecord.find(query)
      .populate('animalId', 'name type')
      .populate('recordedBy', 'fullName')
      .sort({ createdAt: -1 })

    const { data: records, meta } = await paginatedResult(ctx, queryBuilder, () =>
      MedicalRecord.countDocuments(query)
    )
    return ctx.response.ok({ records, ...(meta ? { meta } : {}) })
  }

  async show(ctx: HttpContext) {
    const record = await MedicalRecord.findById(ctx.params.id)
      .populate('animalId', 'name type')
      .populate('recordedBy', 'fullName')
    if (!record) {
      return ctx.response.notFound({ message: 'Medical record not found' })
    }
    return ctx.response.ok({ record })
  }

  async store(ctx: HttpContext) {
    const data = ctx.request.only([
      'animalId',
      'veterinarian',
      'diagnosis',
      'treatment',
      'medications',
      'vaccinationDate',
      'vaccinationType',
      'spayNeuterDate',
      'notes',
      'cost',
    ])

    if (!data.animalId) {
      return ctx.response.badRequest({ message: 'animalId is required' })
    }

    const record = await MedicalRecord.create({
      ...data,
      recordedBy: currentUserId(ctx),
    })

    // Keep the animal flags in sync.
    const updates: any = {}
    if (data.vaccinationDate) updates.isVaccinated = true
    if (data.spayNeuterDate) updates.isSpayedNeutered = true
    if (Object.keys(updates).length) {
      await Animal.findByIdAndUpdate(data.animalId, updates)
    }

    return ctx.response.created({ record })
  }

  async update(ctx: HttpContext) {
    const data = ctx.request.only([
      'veterinarian',
      'diagnosis',
      'treatment',
      'medications',
      'vaccinationDate',
      'vaccinationType',
      'spayNeuterDate',
      'notes',
      'cost',
    ])
    const record = await MedicalRecord.findByIdAndUpdate(ctx.params.id, data, { new: true })
    if (!record) {
      return ctx.response.notFound({ message: 'Medical record not found' })
    }

    // Keep the animal flags in sync when vaccination/spay dates are edited.
    const updates: any = {}
    if (data.vaccinationDate) updates.isVaccinated = true
    if (data.spayNeuterDate) updates.isSpayedNeutered = true
    if (Object.keys(updates).length) {
      await Animal.findByIdAndUpdate(record.animalId, updates)
    }

    return ctx.response.ok({ record })
  }

  async destroy(ctx: HttpContext) {
    const record = await MedicalRecord.findByIdAndDelete(ctx.params.id)
    if (!record) {
      return ctx.response.notFound({ message: 'Medical record not found' })
    }
    return ctx.response.ok({ message: 'Medical record deleted' })
  }
}
