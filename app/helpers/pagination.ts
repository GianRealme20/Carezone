import type { HttpContext } from '@adonisjs/core/http'

export interface PaginationOptions {
  page: number
  limit: number
  skip: number
}

export interface PaginationMeta {
  page: number
  limit: number
  total: number
  totalPages: number
  hasNextPage: boolean
  hasPreviousPage: boolean
}

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 100

/**
 * Pagination is opt-in: list endpoints keep returning every matching document
 * unless the client sends a `page` or `limit` query string. This keeps older
 * clients working while new clients can request pages.
 */
export function parsePagination(qs: Record<string, any>): PaginationOptions | null {
  if (qs.page === undefined && qs.limit === undefined) {
    return null
  }

  const page = Math.max(1, Number.parseInt(String(qs.page ?? 1), 10) || 1)
  const requestedLimit = Number.parseInt(String(qs.limit ?? DEFAULT_LIMIT), 10) || DEFAULT_LIMIT
  const limit = Math.min(MAX_LIMIT, Math.max(1, requestedLimit))

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  }
}

export function buildPaginationMeta(total: number, options: PaginationOptions): PaginationMeta {
  const totalPages = total === 0 ? 0 : Math.ceil(total / options.limit)
  return {
    page: options.page,
    limit: options.limit,
    total,
    totalPages,
    hasNextPage: options.page < totalPages,
    hasPreviousPage: options.page > 1,
  }
}

/**
 * Applies skip/limit to a Mongoose query. The query is loosely typed so this
 * helper works with every model without importing Mongoose generics.
 */
export function applyPagination<T>(query: T, options: PaginationOptions): T {
  const paginatable = query as any
  return paginatable.skip(options.skip).limit(options.limit) as T
}

/**
 * Convenience wrapper for the common "find + count when paginated" pattern.
 * Returns the plain array when pagination is not requested.
 */
export async function paginatedResult<T = any>(
  ctx: HttpContext,
  query: any,
  count: () => Promise<number>
): Promise<{ data: T[]; meta?: PaginationMeta }> {
  const options = parsePagination(ctx.request.qs())
  if (!options) {
    return { data: await query }
  }

  const [data, total] = await Promise.all([applyPagination(query, options), count()])
  return { data, meta: buildPaginationMeta(total, options) }
}
