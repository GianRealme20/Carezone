import { test } from '@japa/runner'
import {
  PASSWORD_RESET_TOKEN_TTL,
  VERIFICATION_TOKEN_TTL,
  expiryFromNow,
  generateToken,
  hashToken,
  isTokenExpired,
  tokenMatches,
} from '../../app/helpers/tokens.js'

test.group('Token helpers', () => {
  test('generates unique, URL-safe tokens', ({ assert }) => {
    const first = generateToken()
    const second = generateToken()

    assert.notEqual(first, second)
    assert.match(first, /^[A-Za-z0-9_-]+$/)
    assert.isAbove(first.length, 20)
  })

  test('stores only a deterministic hash', ({ assert }) => {
    const token = 'my-secret-token'

    assert.equal(hashToken(token), hashToken(token))
    assert.notEqual(hashToken(token), token)
    assert.lengthOf(hashToken(token), 64)
  })

  test('compares raw tokens against stored hashes', ({ assert }) => {
    const token = generateToken()
    const stored = hashToken(token)

    assert.isTrue(tokenMatches(token, stored))
    assert.isFalse(tokenMatches('wrong-token', stored))
    assert.isFalse(tokenMatches(token, null))
  })

  test('detects expired and missing expiry dates', ({ assert }) => {
    assert.isTrue(isTokenExpired(null))
    assert.isTrue(isTokenExpired(new Date(Date.now() - 1_000)))
    assert.isFalse(isTokenExpired(new Date(Date.now() + 60_000)))
    assert.isFalse(isTokenExpired(expiryFromNow(60_000)))
  })

  test('uses sane token lifetimes', ({ assert }) => {
    assert.equal(VERIFICATION_TOKEN_TTL, 24 * 60 * 60 * 1000)
    assert.equal(PASSWORD_RESET_TOKEN_TTL, 60 * 60 * 1000)
  })
})
