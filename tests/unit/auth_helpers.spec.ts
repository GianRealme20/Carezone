import { test } from '@japa/runner'
import { sanitizeUser } from '../../app/helpers/auth.js'

test.group('sanitizeUser', () => {
  test('removes password and token fields from plain objects', ({ assert }) => {
    const sanitized = sanitizeUser({
      fullName: 'Test User',
      password: 'secret',
      emailVerificationToken: 'verify-hash',
      emailVerificationExpiresAt: new Date(),
      passwordResetToken: 'reset-hash',
      passwordResetExpiresAt: new Date(),
    })

    assert.notProperty(sanitized, 'password')
    assert.notProperty(sanitized, 'emailVerificationToken')
    assert.notProperty(sanitized, 'emailVerificationExpiresAt')
    assert.notProperty(sanitized, 'passwordResetToken')
    assert.notProperty(sanitized, 'passwordResetExpiresAt')
    assert.equal(sanitized.fullName, 'Test User')
  })

  test('uses toObject for Mongoose-like documents', ({ assert }) => {
    const sanitized = sanitizeUser({
      toObject: () => ({ fullName: 'Doc User', password: 'secret', role: 'adopter' }),
    })

    assert.deepEqual(sanitized, { fullName: 'Doc User', role: 'adopter' })
  })
})
