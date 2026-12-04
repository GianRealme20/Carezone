import type { HttpContext } from '@adonisjs/core/http'
import User from '../models/user.js'
import hash from '@adonisjs/core/services/hash'
import { currentUserId, isRescueTeam, sanitizeUser } from '../helpers/auth.js'
import { recordAudit } from '../helpers/audit.js'
import { paginatedResult } from '../helpers/pagination.js'

export default class UsersController {
  async index(ctx: HttpContext) {
    const { role, search } = ctx.request.qs()
    const query: any = {}
    if (role) query.role = role
    if (search) {
      query.$or = [
        { fullName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ]
    }
    const queryBuilder = User.find(query)
      .select('-password')
      .populate('barangayId', 'name district')
      .sort({ createdAt: -1 })

    const { data: users, meta } = await paginatedResult(ctx, queryBuilder, () =>
      User.countDocuments(query)
    )
    return ctx.response.ok({ users, ...(meta ? { meta } : {}) })
  }

  async show(ctx: HttpContext) {
    const user = await User.findById(ctx.params.id)
      .select('-password')
      .populate('barangayId', 'name district')
    if (!user) {
      return ctx.response.notFound({ message: 'User not found' })
    }
    return ctx.response.ok({ user })
  }

  /**
   * Admin-only: create staff, rescuers, barangay officials or other admins.
   */
  async store(ctx: HttpContext) {
    const data = ctx.request.only([
      'fullName',
      'email',
      'password',
      'role',
      'phoneNumber',
      'address',
      'barangayId',
      'municipalityId',
    ])

    if (!data.fullName || !data.email || !data.password) {
      return ctx.response.badRequest({ message: 'fullName, email and password are required' })
    }
    if (String(data.password).length < 8) {
      return ctx.response.badRequest({ message: 'Password must be at least 8 characters long' })
    }

    const validRoles = ['admin', 'staff', 'rescuer', 'barangay_official', 'adopter']
    if (data.role && !validRoles.includes(data.role)) {
      return ctx.response.badRequest({ message: 'Invalid role' })
    }

    const existing = await User.findOne({ email: data.email.toLowerCase() })
    if (existing) {
      return ctx.response.badRequest({ message: 'Email already exists' })
    }

    const user = await User.create({
      ...data,
      email: data.email.toLowerCase(),
      password: await hash.make(data.password),
      role: data.role || 'staff',
      // Admin-created accounts do not go through the self-registration email
      // verification flow.
      isVerified: true,
    })
    await recordAudit(ctx, {
      entity: 'user',
      action: 'create',
      entityId: user._id,
      summary: `User account created: ${user.fullName} (${user.role})`,
      metadata: { role: user.role, email: user.email },
    })
    return ctx.response.created({ user: sanitizeUser(user) })
  }

  async update(ctx: HttpContext) {
    const data = ctx.request.only([
      'fullName',
      'phoneNumber',
      'address',
      'role',
      'barangayId',
      'municipalityId',
      'isActive',
      'isVerified',
    ])
    if (
      data.role &&
      !['admin', 'staff', 'rescuer', 'barangay_official', 'adopter', 'public'].includes(data.role)
    ) {
      return ctx.response.badRequest({ message: 'Invalid role' })
    }

    const user = await User.findByIdAndUpdate(ctx.params.id, data, { new: true }).select(
      '-password'
    )
    if (!user) {
      return ctx.response.notFound({ message: 'User not found' })
    }
    await recordAudit(ctx, {
      entity: 'user',
      action: 'update',
      entityId: user._id,
      summary: `User account updated: ${user.fullName}`,
      metadata: { role: user.role, isActive: user.isActive, fields: Object.keys(data) },
    })
    return ctx.response.ok({ user })
  }

  async destroy(ctx: HttpContext) {
    // An admin must not delete their own account: it can leave the system
    // without an administrator and invalidates their current session.
    if (ctx.params.id === currentUserId(ctx)) {
      return ctx.response.badRequest({ message: 'You cannot delete your own account' })
    }

    const user = await User.findByIdAndDelete(ctx.params.id)
    if (!user) {
      return ctx.response.notFound({ message: 'User not found' })
    }
    await recordAudit(ctx, {
      entity: 'user',
      action: 'delete',
      entityId: ctx.params.id,
      summary: `User account deleted: ${user.fullName} (${user.role})`,
      metadata: { role: user.role, email: user.email },
    })
    return ctx.response.ok({ message: 'User deleted' })
  }

  /**
   * Rescue-team directory used when assigning reports. Only rescue-team
   * members may read it because it contains contact details.
   */
  async rescuers(ctx: HttpContext) {
    if (!isRescueTeam(ctx)) {
      return ctx.response.forbidden({ message: 'Only rescue-team members can view this directory' })
    }

    const rescuers = await User.find({
      role: { $in: ['rescuer', 'staff'] },
      isActive: true,
    }).select('fullName email phoneNumber role')
    return ctx.response.ok({ rescuers })
  }
}
