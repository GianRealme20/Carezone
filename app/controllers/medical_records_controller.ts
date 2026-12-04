import type { HttpContext } from '@adonisjs/core/http'
import MedicalRecord from '../models/medical_record.js'
import Animal from '../models/animal.js'
import { currentUserId } from '../helpers/auth.js'
import { recordAudit } from '../helpers/audit.js'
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
      'dueDate',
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
    if (data.vaccinationDate) {
      updates.isVaccinated = true
      updates.lastVaccinatedAt = data.vaccinationDate
    }
    if (data.dueDate) updates.vaccinationDueDate = data.dueDate
    if (data.spayNeuterDate) updates.isSpayedNeutered = true
    if (Object.keys(updates).length) {
      await Animal.findByIdAndUpdate(data.animalId, updates)
    }

    await recordAudit(ctx, {
      entity: 'medical_record',
      action: 'create',
      entityId: record._id,
      summary: `Medical record added${data.diagnosis ? `: ${data.diagnosis}` : ''}`,
      metadata: {
        animalId: data.animalId,
        vaccinationDate: data.vaccinationDate ?? null,
        spayNeuterDate: data.spayNeuterDate ?? null,
      },
    })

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
      'dueDate',
    ])
    const record = await MedicalRecord.findByIdAndUpdate(ctx.params.id, data, { new: true })
    if (!record) {
      return ctx.response.notFound({ message: 'Medical record not found' })
    }

    // Keep the animal flags in sync when vaccination/spay dates are edited.
    const updates: any = {}
    if (data.vaccinationDate) {
      updates.isVaccinated = true
      updates.lastVaccinatedAt = data.vaccinationDate
    }
    if (data.dueDate) updates.vaccinationDueDate = data.dueDate
    if (data.spayNeuterDate) updates.isSpayedNeutered = true
    if (Object.keys(updates).length) {
      await Animal.findByIdAndUpdate(record.animalId, updates)
    }

    await recordAudit(ctx, {
      entity: 'medical_record',
      action: 'update',
      entityId: record._id,
      summary: `Medical record updated${record.diagnosis ? `: ${record.diagnosis}` : ''}`,
      metadata: { animalId: record.animalId },
    })

    return ctx.response.ok({ record })
  }

  async destroy(ctx: HttpContext) {
    const record = await MedicalRecord.findByIdAndDelete(ctx.params.id)
    if (!record) {
      return ctx.response.notFound({ message: 'Medical record not found' })
    }
    await recordAudit(ctx, {
      entity: 'medical_record',
      action: 'delete',
      entityId: ctx.params.id,
      summary: `Medical record deleted${record.diagnosis ? `: ${record.diagnosis}` : ''}`,
      metadata: { animalId: record.animalId },
    })
    return ctx.response.ok({ message: 'Medical record deleted' })
  }
}
