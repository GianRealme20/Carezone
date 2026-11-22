/**
 * Loads the "@adonisjs/ally" module augmentation that adds `ctx.ally` to the
 * AdonisJS HttpContext. Without this import TypeScript resolves `ctx.ally` as
 * `never`.
 */
import '@adonisjs/ally/ally_provider'
