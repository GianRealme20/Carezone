import crypto from 'node:crypto'

/**
 * Generates a URL-safe, high-entropy token for email verification and
 * password reset links. Only the SHA-256 hash is stored in MongoDB, so a
 * database leak cannot be used to reset accounts.
 */
export function generateToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url')
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}

export function expiryFromNow(milliseconds: number): Date {
  return new Date(Date.now() + milliseconds)
}

export function isTokenExpired(expiresAt: Date | string | null | undefined): boolean {
  if (!expiresAt) {
    return true
  }
  return new Date(expiresAt).getTime() <= Date.now()
}

/**
 * Compares a raw token with a stored hash without leaking timing information.
 */
export function tokenMatches(rawToken: string, storedHash: string | null | undefined): boolean {
  if (!rawToken || !storedHash) {
    return false
  }

  const candidate = Buffer.from(hashToken(rawToken))
  const expected = Buffer.from(storedHash)
  if (candidate.length !== expected.length) {
    return false
  }
  return crypto.timingSafeEqual(candidate, expected)
}

export const VERIFICATION_TOKEN_TTL = 24 * 60 * 60 * 1000 // 24 hours
export const PASSWORD_RESET_TOKEN_TTL = 60 * 60 * 1000 // 1 hour
