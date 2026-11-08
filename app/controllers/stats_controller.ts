import type { HttpContext } from '@adonisjs/core/http'
import Animal from '../models/animal.js'
import Report from '../models/report.js'
import Adoption from '../models/adoption.js'
import Donation from '../models/donation.js'
import Foster from '../models/foster.js'
import User from '../models/user.js'
import { isRescueTeam } from '../helpers/auth.js'

export default class StatsController {
  async dashboard(ctx: HttpContext) {
    // Contact details on recent reports are only exposed to the rescue team.
    const recentReportsQuery = isRescueTeam(ctx)
      ? Report.find().populate('barangayId', 'name district')
      : Report.find()
          .select('animalType location status priority barangayId createdAt')
          .populate('barangayId', 'name district')

    const [
      totalAnimals,
      availableAnimals,
      adoptedAnimals,
      cats,
      dogs,
      pendingReports,
      totalReports,
      activeAdoptions,
      pendingAdoptions,
      fosters,
      totalUsers,
      donationAgg,
      recentReports,
    ] = await Promise.all([
      Animal.countDocuments(),
      Animal.countDocuments({ status: 'available_for_adoption' }),
      Animal.countDocuments({ status: 'adopted' }),
      Animal.countDocuments({ type: 'cat' }),
      Animal.countDocuments({ type: 'dog' }),
      Report.countDocuments({ status: 'pending' }),
      Report.countDocuments(),
      Adoption.countDocuments({ status: 'adopted' }),
      Adoption.countDocuments({
        status: {
          $in: [
            'inquiry',
            'application_submitted',
            'approved',
            'home_visit_scheduled',
            'home_visit_completed',
          ],
        },
      }),
      Foster.countDocuments({ status: 'active' }),
      User.countDocuments({ isActive: true }),
      Donation.aggregate([
        { $match: { type: 'monetary', paymentStatus: { $in: ['paid', 'verified'] } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      recentReportsQuery.sort({ createdAt: -1 }).limit(5),
    ])

    return ctx.response.ok({
      stats: {
        totalAnimals,
        availableAnimals,
        adoptedAnimals,
        cats,
        dogs,
        pendingReports,
        totalReports,
        activeAdoptions,
        pendingAdoptions,
        activeFosters: fosters,
        totalUsers,
        totalDonations: donationAgg[0]?.total ?? 0,
      },
      recentReports,
    })
  }

  /**
   * Aggregated counts per district, useful for barangay officials.
   */
  async byDistrict(ctx: HttpContext) {
    const rows = await Report.aggregate([
      {
        $lookup: {
          from: 'barangays',
          localField: 'barangayId',
          foreignField: '_id',
          as: 'barangay',
        },
      },
      { $unwind: { path: '$barangay', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: '$barangay.district',
          reports: { $sum: 1 },
        },
      },
      { $sort: { reports: -1 } },
    ])
    return ctx.response.ok({ byDistrict: rows })
  }
}
