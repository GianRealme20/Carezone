import crypto from 'node:crypto'

interface PaymongoSignatureParts {
  timestamp?: string
  test?: string
  live?: string
}

/**
 * Parses the `Paymongo-Signature` header, which looks like:
 * `t=1620000000,te=abcdef...,li=123456...`
 */
export function parseSignatureHeader(header: string | null | undefined): PaymongoSignatureParts {
  const result: PaymongoSignatureParts = {}
  if (!header) {
    return result
  }

  for (const part of header.split(',')) {
    const separator = part.indexOf('=')
    if (separator === -1) {
      continue
    }
    const key = part.slice(0, separator).trim()
    const value = part.slice(separator + 1).trim()

    if (key === 't') result.timestamp = value
    if (key === 'te') result.test = value
    if (key === 'li') result.live = value
  }

  return result
}

function safeCompare(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && crypto.timingSafeEqual(left, right)
}

/**
 * Verifies a PayMongo webhook using the same algorithm documented by
 * PayMongo: HMAC-SHA256 over `${timestamp}.${rawBody}` with the webhook
 * secret. Both test (`te`) and live (`li`) signatures are accepted because
 * the API may run with either kind of secret.
 */
export function verifyPaymongoSignature(options: {
  rawBody: string
  header: string | null | undefined
  secret: string
  toleranceMs?: number
  now?: number
}): boolean {
  const { rawBody, header, secret, toleranceMs = 5 * 60 * 1000, now = Date.now() } = options
  if (!secret || !header || !rawBody) {
    return false
  }

  const { timestamp, test, live } = parseSignatureHeader(header)
  if (!timestamp || (!test && !live)) {
    return false
  }

  const timestampMs = Number(timestamp) * 1000
  if (!Number.isFinite(timestampMs)) {
    return false
  }

  if (toleranceMs > 0 && Math.abs(now - timestampMs) > toleranceMs) {
    return false
  }

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex')

  return [test, live].some((signature) => Boolean(signature) && safeCompare(expected, signature!))
}
