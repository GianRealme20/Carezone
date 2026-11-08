import { test } from '@japa/runner'
import { RateLimiter } from '../../app/helpers/rate_limiter.js'

test.group('Rate limiter', () => {
  test('allows requests up to the limit and blocks the rest', ({ assert }) => {
    let now = 1_000_000
    const limiter = new RateLimiter(() => now)

    assert.isTrue(limiter.consume('ip', 2, 60_000).allowed)
    assert.isTrue(limiter.consume('ip', 2, 60_000).allowed)

    const blocked = limiter.consume('ip', 2, 60_000)
    assert.isFalse(blocked.allowed)
    assert.equal(blocked.remaining, 0)
    assert.equal(blocked.retryAfter, 60)
  })

  test('starts a new window after the old one expires', ({ assert }) => {
    let now = 1_000_000
    const limiter = new RateLimiter(() => now)

    limiter.consume('ip', 1, 1_000)
    assert.isFalse(limiter.consume('ip', 1, 1_000).allowed)

    now += 1_001
    assert.isTrue(limiter.consume('ip', 1, 1_000).allowed)
  })

  test('keeps separate buckets per key and can reset them', ({ assert }) => {
    const limiter = new RateLimiter(() => 1_000_000)

    limiter.consume('a', 1, 60_000)
    assert.isFalse(limiter.consume('a', 1, 60_000).allowed)
    assert.isTrue(limiter.consume('b', 1, 60_000).allowed)

    limiter.reset('a')
    assert.isTrue(limiter.consume('a', 1, 60_000).allowed)
  })

  test('reports remaining requests', ({ assert }) => {
    const limiter = new RateLimiter(() => 1_000_000)
    const first = limiter.consume('ip', 3, 60_000)

    assert.equal(first.remaining, 2)
    assert.equal(first.limit, 3)
  })
})
