import type { HttpContext } from '@adonisjs/core/http'
import mongoose from 'mongoose'
import Animal from '../models/animal.js'
import Report from '../models/report.js'
import Adoption from '../models/adoption.js'
import Donation from '../models/donation.js'
import Foster from '../models/foster.js'
import User from '../models/user.js'
import { isRescueTeam } from '../helpers/auth.js'
import mailService from '../services/mail_service.js'
import { isDurableStorage } from '../services/storage_service.js'
import env from '#start/env'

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
   * Public, non-sensitive summary for the landing page. No user/report details.
   */
  async publicSummary(ctx: HttpContext) {
    const [
      availableAnimals,
      adoptedAnimals,
      animalsInCare,
      catsAvailable,
      dogsAvailable,
      totalReportsResolved,
      donationAgg,
    ] = await Promise.all([
      Animal.countDocuments({ status: 'available_for_adoption' }),
      Animal.countDocuments({ status: 'adopted' }),
      Animal.countDocuments({ status: { $nin: ['adopted', 'deceased'] } }),
      Animal.countDocuments({ type: 'cat', status: 'available_for_adoption' }),
      Animal.countDocuments({ type: 'dog', status: 'available_for_adoption' }),
      Report.countDocuments({ status: { $in: ['rescued', 'closed'] } }),
      Donation.aggregate([
        { $match: { type: 'monetary', paymentStatus: { $in: ['paid', 'verified'] } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
    ])

    return ctx.response.ok({
      stats: {
        availableAnimals,
        adoptedAnimals,
        animalsInCare,
        catsAvailable,
        dogsAvailable,
        totalReportsResolved,
        totalDonations: donationAgg[0]?.total ?? 0,
      },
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

  /**
   * Admin-only operational status for the deployed system.
   */
  async systemStatus(ctx: HttpContext) {
    return ctx.response.ok({
      system: {
        nodeEnv: env.get('NODE_ENV'),
        databaseConnected: mongoose.connection.readyState === 1,
        durableUploads: isDurableStorage(),
        storageDriver: isDurableStorage() ? 's3' : 'local',
        smtpConfigured: mailService.isConfigured(),
        googleConfigured: Boolean(env.get('GOOGLE_CLIENT_ID') && env.get('GOOGLE_CLIENT_SECRET')),
        requireEmailVerification: Boolean(env.get('REQUIRE_EMAIL_VERIFICATION', false)),
        paymongoConfigured: Boolean(env.get('PAYMONGO_SECRET_KEY')),
        publicUrl: env.get('APP_URL') ?? null,
      },
    })
  }
}
