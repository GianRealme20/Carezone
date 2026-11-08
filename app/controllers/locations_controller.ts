import type { HttpContext } from '@adonisjs/core/http'
import Municipality from '../models/municipality.js'
import Barangay from '../models/barangay.js'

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
    return ctx.response.created({ municipality })
  }

  async updateMunicipality(ctx: HttpContext) {
    const data = ctx.request.only(['name', 'province', 'isActive'])
    const municipality = await Municipality.findByIdAndUpdate(ctx.params.id, data, { new: true })
    if (!municipality) {
      return ctx.response.notFound({ message: 'Municipality not found' })
    }
    return ctx.response.ok({ municipality })
  }

  async deleteMunicipality(ctx: HttpContext) {
    const municipality = await Municipality.findByIdAndDelete(ctx.params.id)
    if (!municipality) {
      return ctx.response.notFound({ message: 'Municipality not found' })
    }
    await Barangay.deleteMany({ municipalityId: municipality._id })
    return ctx.response.ok({ message: 'Municipality deleted' })
  }

  async createBarangay(ctx: HttpContext) {
    const data = ctx.request.only(['name', 'district', 'municipalityId'])
    if (!data.name || !data.municipalityId) {
      return ctx.response.badRequest({ message: 'name and municipalityId are required' })
    }
    const barangay = await Barangay.create({ ...data, isActive: true })
    return ctx.response.created({ barangay })
  }

  async updateBarangay(ctx: HttpContext) {
    const data = ctx.request.only(['name', 'district', 'isActive'])
    const barangay = await Barangay.findByIdAndUpdate(ctx.params.id, data, { new: true })
    if (!barangay) {
      return ctx.response.notFound({ message: 'Barangay not found' })
    }
    return ctx.response.ok({ barangay })
  }

  async deleteBarangay(ctx: HttpContext) {
    const barangay = await Barangay.findByIdAndDelete(ctx.params.id)
    if (!barangay) {
      return ctx.response.notFound({ message: 'Barangay not found' })
    }
    return ctx.response.ok({ message: 'Barangay deleted' })
  }
}
