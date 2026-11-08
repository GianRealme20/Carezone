import app from '@adonisjs/core/services/app'
import { HttpContext, ExceptionHandler } from '@adonisjs/core/http'

export default class HttpExceptionHandler extends ExceptionHandler {
  /**
   * In debug mode, the exception handler will display verbose errors
   * with pretty printed stack traces.
   */
  protected debug = !app.inProduction

  /**
   * The method is used for handling errors and returning
   * response to the client
   */
  async handle(error: unknown, ctx: HttpContext) {
    const err = error as any

    // Invalid MongoDB ObjectIds are a client error, not a server error.
    if (err?.name === 'CastError') {
      return ctx.response.badRequest({
        message: 'Invalid identifier format',
        code: 'INVALID_ID',
      })
    }

    // Mongoose schema validation failures should return 400 with details.
    if (err?.name === 'ValidationError') {
      return ctx.response.badRequest({
        message: 'Validation failed',
        code: 'VALIDATION_ERROR',
        errors: Object.keys(err.errors ?? {}).map((field) => ({
          field,
          message: err.errors[field]?.message,
        })),
      })
    }

    // Duplicate unique key (for example an email or googleId already exists).
    if (err?.code === 11000) {
      return ctx.response.conflict({
        message: 'A record with these values already exists',
        code: 'DUPLICATE_RECORD',
      })
    }

    return super.handle(error, ctx)
  }

  /**
   * The method is used to report error to the logging service or
   * the third party error monitoring service.
   *
   * Expected client errors (bad IDs, validation failures, duplicate keys) are
   * already handled with a 4xx response, so they are not logged as server
   * errors. This keeps production logs focused on real failures.
   *
   * @note You should not attempt to send a response from this method.
   */
  async report(error: unknown, ctx: HttpContext) {
    const err = error as any
    if (err?.name === 'CastError' || err?.name === 'ValidationError' || err?.code === 11000) {
      return
    }
    return super.report(error, ctx)
  }
}
