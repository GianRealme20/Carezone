import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

export default class RoleMiddleware {
  async handle(
    ctx: HttpContext & { auth: { user: { role: string } | null } },
    next: NextFn,
    options: { roles: string[] }
  ) {
    const user = ctx.auth.user

    if (!user) {
      return ctx.response.unauthorized({ message: 'Not authenticated' })
    }

    const userRole = user.role
    if (!options.roles.includes(userRole)) {
      return ctx.response.forbidden({ message: 'Insufficient permissions' })
    }

    return next()
  }
}
