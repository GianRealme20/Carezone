import crypto from 'node:crypto'
import { test } from '@japa/runner'
import {
  parseSignatureHeader,
  verifyPaymongoSignature,
} from '../../app/helpers/paymongo_signature.js'

const SECRET = 'whsec_test_secret'
const BODY = JSON.stringify({ data: { id: 'evt_123' } })
const NOW = 1_700_000_000_000
const TIMESTAMP = String(Math.floor(NOW / 1000))

function signatureFor(body: string, timestamp = TIMESTAMP, secret = SECRET) {
  return crypto.createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')
}

test.group('PayMongo webhook signature', () => {
  test('parses the signature header', ({ assert }) => {
    const parsed = parseSignatureHeader('t=123,te=test-sig,li=live-sig')

    assert.deepEqual(parsed, { timestamp: '123', test: 'test-sig', live: 'live-sig' })
    assert.deepEqual(parseSignatureHeader(null), {})
    assert.deepEqual(parseSignatureHeader('garbage'), {})
  })

  test('accepts a valid test-mode signature', ({ assert }) => {
    const header = `t=${TIMESTAMP},te=${signatureFor(BODY)}`

    assert.isTrue(verifyPaymongoSignature({ rawBody: BODY, header, secret: SECRET, now: NOW }))
  })

  test('accepts a valid live-mode signature', ({ assert }) => {
    const header = `t=${TIMESTAMP},li=${signatureFor(BODY)}`

    assert.isTrue(verifyPaymongoSignature({ rawBody: BODY, header, secret: SECRET, now: NOW }))
  })

  test('rejects tampered bodies and wrong secrets', ({ assert }) => {
    const header = `t=${TIMESTAMP},te=${signatureFor(BODY)}`

    assert.isFalse(
      verifyPaymongoSignature({
        rawBody: BODY.replace('evt_123', 'evt_999'),
        header,
        secret: SECRET,
        now: NOW,
      })
    )
    assert.isFalse(
      verifyPaymongoSignature({
        rawBody: BODY,
        header,
        secret: 'wrong-secret',
        now: NOW,
      })
    )
  })

  test('rejects expired timestamps and malformed headers', ({ assert }) => {
    const header = `t=${TIMESTAMP},te=${signatureFor(BODY)}`
    const tenMinutesLater = NOW + 10 * 60 * 1000

    assert.isFalse(
      verifyPaymongoSignature({
        rawBody: BODY,
        header,
        secret: SECRET,
        now: tenMinutesLater,
      })
    )
    assert.isFalse(
      verifyPaymongoSignature({ rawBody: BODY, header: 'te=abc', secret: SECRET, now: NOW })
    )
    assert.isFalse(verifyPaymongoSignature({ rawBody: BODY, header, secret: '', now: NOW }))
  })
})
