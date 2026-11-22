import type { HttpContext } from '@adonisjs/core/http'

/**
 * Returns the authenticated user's Mongo ObjectId as a string.
 */
export function currentUserId(ctx: HttpContext): string | null {
  const user: any = (ctx as HttpContext & { auth: { user: any } }).auth.user
  if (!user) {
    return null
  }
  return (user._id ?? user.id)?.toString() ?? null
}

/**
 * Returns the authenticated user's role.
 */
export function currentUserRole(ctx: HttpContext): string | null {
  const user: any = (ctx as HttpContext & { auth: { user: any } }).auth.user
  return user?.role ?? null
}

export const STAFF_ROLES = ['admin', 'staff'] as const
export const RESCUE_TEAM_ROLES = ['admin', 'staff', 'rescuer', 'barangay_official'] as const

export function isStaff(ctx: HttpContext): boolean {
  return STAFF_ROLES.includes(currentUserRole(ctx) as (typeof STAFF_ROLES)[number])
}

export function isRescueTeam(ctx: HttpContext): boolean {
  return RESCUE_TEAM_ROLES.includes(currentUserRole(ctx) as (typeof RESCUE_TEAM_ROLES)[number])
}

/**
 * Removes the password field from a user document/object.
 */
export function sanitizeUser(user: any) {
  if (!user) {
    return user
  }
  const plain = typeof user.toObject === 'function' ? user.toObject() : { ...user }
  delete plain.password
  delete plain.googleId
  delete plain.emailVerificationToken
  delete plain.emailVerificationExpiresAt
  delete plain.passwordResetToken
  delete plain.passwordResetExpiresAt
  return plain
}
