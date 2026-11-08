import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import rateLimiter from '../helpers/rate_limiter.js'

export interface RateLimitOptions {
  /** Maximum number of requests allowed inside the window. */
  maxAttempts?: number
  /** Window size in milliseconds. */
  windowMs?: number
  /** Prefix that separates buckets for different routes. */
  key?: string
}

/**
 * Fixed-window rate limiter for sensitive endpoints (login, registration,
 * password reset, ...). Counters are per client IP and per `key`.
 */
export default class RateLimitMiddleware {
  async handle(ctx: HttpContext, next: NextFn, options: RateLimitOptions = {}) {
    const maxAttempts = options.maxAttempts ?? 10
    const windowMs = options.windowMs ?? 60_000
    const key = `${options.key ?? ctx.route?.pattern ?? 'global'}:${ctx.request.ip()}`
    const result = rateLimiter.consume(key, maxAttempts, windowMs)

    ctx.response.header('X-RateLimit-Limit', String(result.limit))
    ctx.response.header('X-RateLimit-Remaining', String(result.remaining))
    ctx.response.header('X-RateLimit-Reset', String(Math.ceil(result.resetAt / 1000)))

    if (!result.allowed) {
      ctx.response.header('Retry-After', String(result.retryAfter))
      return ctx.response.status(429).send({
        message: 'Too many requests. Please try again later.',
        retryAfter: result.retryAfter,
      })
    }

    return next()
  }
}
