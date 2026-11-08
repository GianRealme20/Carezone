/**
 * Minimal PayMongo client for GCash payments.
 *
 * Docs: https://developers.paymongo.com/reference/create-a-checkout-session
 *
 * When no secret key is configured the service falls back to a manual
 * "proof of payment upload" flow so the app remains usable in development.
 */
import { verifyPaymongoSignature } from '../helpers/paymongo_signature.js'

export class PaymongoService {
  private get secretKey() {
    return process.env.PAYMONGO_SECRET_KEY ?? ''
  }

  private get webhookSecret() {
    return process.env.PAYMONGO_WEBHOOK_SECRET ?? ''
  }

  private get baseUrl() {
    return process.env.PAYMONGO_API_URL ?? 'https://api.paymongo.com/v1'
  }

  private authHeader() {
    const encoded = Buffer.from(`${this.secretKey}:`).toString('base64')
    return { Authorization: `Basic ${encoded}` }
  }

  isConfigured() {
    return Boolean(this.secretKey)
  }

  isWebhookConfigured() {
    return Boolean(this.webhookSecret)
  }

  /**
   * Verifies the `Paymongo-Signature` header against the raw request body.
   * Returns false when the webhook secret is missing so callers can decide
   * whether to reject (production) or warn (local development).
   */
  verifyWebhook(rawBody: string, signatureHeader: string | null | undefined) {
    return verifyPaymongoSignature({
      rawBody,
      header: signatureHeader,
      secret: this.webhookSecret,
    })
  }

  async createGcashCheckout(params: {
    amount: number // in PHP, will be converted to centavos
    description: string
    donationId: string
    successUrl: string
    cancelUrl: string
  }) {
    if (!this.isConfigured()) {
      return {
        configured: false,
        checkoutUrl: null,
        message:
          'PayMongo is not configured. Please upload proof of payment after sending via GCash.',
      }
    }

    const payload = {
      data: {
        attributes: {
          send_email_receipt: false,
          show_description: true,
          show_line_items: true,
          description: params.description,
          line_items: [
            {
              currency: 'PHP',
              amount: Math.round(params.amount * 100),
              name: params.description,
              quantity: 1,
            },
          ],
          payment_method_types: ['gcash'],
          success_url: params.successUrl,
          cancel_url: params.cancelUrl,
          metadata: { donationId: params.donationId },
        },
      },
    }

    const res = await fetch(`${this.baseUrl}/checkout_sessions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...this.authHeader(),
      },
      body: JSON.stringify(payload),
    })

    const body: any = await res.json()
    if (!res.ok) {
      return {
        configured: true,
        checkoutUrl: null,
        message: body?.errors?.[0]?.detail ?? 'Failed to create PayMongo checkout',
      }
    }

    return {
      configured: true,
      checkoutUrl: body.data.attributes.checkout_url,
      checkoutSessionId: body.data.id,
    }
  }
}

export default new PaymongoService()
