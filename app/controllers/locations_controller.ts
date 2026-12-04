import type { HttpContext } from '@adonisjs/core/http'
import Municipality from '../models/municipality.js'
import Barangay from '../models/barangay.js'
import { recordAudit } from '../helpers/audit.js'

export default class LocationsController {
  // ---------------------------------------------------------------- public
  async municipalities(ctx: HttpContext) {
    const municipalities = await Municipality.find({ isActive: true }).sort({ name: 1 })
    return ctx.response.ok({ municipalities })
  }

  async barangaysByMunicipality(ctx: HttpContext) {
    const barangays = await Barangay.find({
      municipalityId: ctx.params.municipalityId,
      isActive: true,
    }).sort({ district: 1, name: 1 })
    return ctx.response.ok({ barangays })
  }

  async allBarangays(ctx: HttpContext) {
    const { district } = ctx.request.qs()
    const query: any = { isActive: true }
    if (district) query.district = district
    const barangays = await Barangay.find(query)
      .populate('municipalityId', 'name province')
      .sort({ district: 1, name: 1 })
    return ctx.response.ok({ barangays })
  }

  async districts(ctx: HttpContext) {
    const districts = await Barangay.distinct('district', { isActive: true })
    return ctx.response.ok({ districts: districts.filter(Boolean).sort() })
  }

  // ----------------------------------------------------------- admin CRUD
  async createMunicipality(ctx: HttpContext) {
    const data = ctx.request.only(['name', 'province'])
    if (!data.name) {
      return ctx.response.badRequest({ message: 'name is required' })
    }
    const municipality = await Municipality.create({ ...data, isActive: true })
    await recordAudit(ctx, {
      entity: 'municipality',
      action: 'create',
      entityId: municipality._id,
      summary: `Municipality created: ${municipality.name}`,
    })
    return ctx.response.created({ municipality })
  }

  async updateMunicipality(ctx: HttpContext) {
    const data = ctx.request.only(['name', 'province', 'isActive'])
    const municipality = await Municipality.findByIdAndUpdate(ctx.params.id, data, { new: true })
    if (!municipality) {
      return ctx.response.notFound({ message: 'Municipality not found' })
    }
    await recordAudit(ctx, {
      entity: 'municipality',
      action: 'update',
      entityId: municipality._id,
      summary: `Municipality updated: ${municipality.name}`,
      metadata: { fields: Object.keys(data) },
    })
    return ctx.response.ok({ municipality })
  }

  async deleteMunicipality(ctx: HttpContext) {
    const municipality = await Municipality.findByIdAndDelete(ctx.params.id)
    if (!municipality) {
      return ctx.response.notFound({ message: 'Municipality not found' })
    }
    await Barangay.deleteMany({ municipalityId: municipality._id })
    await recordAudit(ctx, {
      entity: 'municipality',
      action: 'delete',
      entityId: ctx.params.id,
      summary: `Municipality deleted: ${municipality.name}`,
    })
    return ctx.response.ok({ message: 'Municipality deleted' })
  }

  async createBarangay(ctx: HttpContext) {
    const data = ctx.request.only(['name', 'district', 'municipalityId'])
    if (!data.name || !data.municipalityId) {
      return ctx.response.badRequest({ message: 'name and municipalityId are required' })
    }
    const barangay = await Barangay.create({ ...data, isActive: true })
    await recordAudit(ctx, {
      entity: 'barangay',
      action: 'create',
      entityId: barangay._id,
      summary: `Barangay created: ${barangay.name}`,
      metadata: { district: barangay.district, municipalityId: barangay.municipalityId },
    })
    return ctx.response.created({ barangay })
  }

  async updateBarangay(ctx: HttpContext) {
    const data = ctx.request.only(['name', 'district', 'isActive'])
    const barangay = await Barangay.findByIdAndUpdate(ctx.params.id, data, { new: true })
    if (!barangay) {
      return ctx.response.notFound({ message: 'Barangay not found' })
    }
    await recordAudit(ctx, {
      entity: 'barangay',
      action: 'update',
      entityId: barangay._id,
      summary: `Barangay updated: ${barangay.name}`,
      metadata: { fields: Object.keys(data) },
    })
    return ctx.response.ok({ barangay })
  }

  async deleteBarangay(ctx: HttpContext) {
    const barangay = await Barangay.findByIdAndDelete(ctx.params.id)
    if (!barangay) {
      return ctx.response.notFound({ message: 'Barangay not found' })
    }
    await recordAudit(ctx, {
      entity: 'barangay',
      action: 'delete',
      entityId: ctx.params.id,
      summary: `Barangay deleted: ${barangay.name}`,
    })
    return ctx.response.ok({ message: 'Barangay deleted' })
  }
}
