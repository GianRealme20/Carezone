import type { HttpContext } from '@adonisjs/core/http'
import Adoption from '../models/adoption.js'
import Animal from '../models/animal.js'

function parseRange(ctx: HttpContext) {
  const { from, to } = ctx.request.qs()
  const now = new Date()
  const start = from && !Number.isNaN(new Date(from).getTime())
    ? new Date(from)
    : new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const end = to && !Number.isNaN(new Date(to).getTime())
    ? new Date(to)
    : new Date(now.getFullYear(), now.getMonth() + 4, 0, 23, 59, 59, 999)
  return { start, end }
}

/**
 * Staff operational calendar: scheduled and completed home visits, adoption
 * follow-ups, and upcoming animal vaccinations in one range query.
 */
export default class CalendarController {
  async index(ctx: HttpContext) {
    const { start, end } = parseRange(ctx)
    const range = { $gte: start, $lte: end }

    const [visits, followUps, vaccinations] = await Promise.all([
      Adoption.find({
        homeVisitDate: range,
        status: { $in: ['home_visit_scheduled', 'home_visit_completed', 'adopted'] },
      })
        .populate('animalId', 'name type')
        .populate('adopterId', 'fullName email phoneNumber')
        .populate('homeVisitBy', 'fullName')
        .sort({ homeVisitDate: 1 }),
      Adoption.find({
        followUpDate: range,
        status: 'adopted',
      })
        .populate('animalId', 'name type')
        .populate('adopterId', 'fullName email phoneNumber')
        .sort({ followUpDate: 1 }),
      Animal.find({
        vaccinationDueDate: range,
        status: { $nin: ['deceased'] },
      })
        .populate('barangayId', 'name district')
        .sort({ vaccinationDueDate: 1 }),
    ])

    return ctx.response.ok({
      range: { from: start.toISOString(), to: end.toISOString() },
      visits,
      followUps,
      vaccinations,
    })
  }
}
