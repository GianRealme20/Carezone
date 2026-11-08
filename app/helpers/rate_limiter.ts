export interface RateLimitResult {
  allowed: boolean
  limit: number
  remaining: number
  retryAfter: number
  resetAt: number
}

interface Bucket {
  count: number
  resetAt: number
}

/**
 * Small in-memory fixed-window limiter used for auth endpoints.
 *
 * This is intentionally dependency-free. It protects a single server process;
 * if the API is deployed behind multiple instances, move the counters to
 * Redis so all instances share the same window.
 */
export class RateLimiter {
  readonly #buckets = new Map<string, Bucket>()
  readonly #now: () => number
  #lastSweep = 0

  constructor(now: () => number = Date.now) {
    this.#now = now
  }

  consume(key: string, limit: number, windowMs: number): RateLimitResult {
    const now = this.#now()
    this.#sweep(now)

    let bucket = this.#buckets.get(key)
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs }
      this.#buckets.set(key, bucket)
    }

    bucket.count += 1
    const allowed = bucket.count <= limit

    return {
      allowed,
      limit,
      remaining: Math.max(0, limit - bucket.count),
      retryAfter: Math.max(0, Math.ceil((bucket.resetAt - now) / 1000)),
      resetAt: bucket.resetAt,
    }
  }

  reset(key: string) {
    this.#buckets.delete(key)
  }

  clear() {
    this.#buckets.clear()
  }

  get size() {
    return this.#buckets.size
  }

  #sweep(now: number) {
    // Avoid scanning the map on every request. Expired buckets are also
    // overwritten lazily by consume().
    if (now - this.#lastSweep < 60_000 && this.#buckets.size < 10_000) {
      return
    }

    this.#lastSweep = now
    for (const [key, bucket] of this.#buckets) {
      if (bucket.resetAt <= now) {
        this.#buckets.delete(key)
      }
    }
  }
}

export default new RateLimiter()
