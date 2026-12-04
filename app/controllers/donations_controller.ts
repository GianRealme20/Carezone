import type { HttpContext } from '@adonisjs/core/http'
import logger from '@adonisjs/core/services/logger'
import Donation from '../models/donation.js'
import DonationReceipt from '../models/donation_receipt.js'
import { currentUserId, isStaff } from '../helpers/auth.js'
import { recordAudit } from '../helpers/audit.js'
import { paginatedResult } from '../helpers/pagination.js'
import { publicUrl } from '../helpers/public_url.js'
import paymongoService from '../services/paymongo_service.js'
import notificationService from '../services/notification_service.js'

/**
 * Payment states that must never be overwritten by a later event. A "failed"
 * payment is not final: the donor may retry with a new checkout session.
 */
const FINAL_PAYMENT_STATES = ['paid', 'verified']

export default class DonationsController {
  async index(ctx: HttpContext) {
    const { status, type, mine } = ctx.request.qs()
    const query: any = {}
    if (status) query.paymentStatus = status
    if (type) query.type = type
    if (mine === 'true') query.donorId = currentUserId(ctx)

    // Donors only ever see their own donations; staff/admin see everything.
    if (!isStaff(ctx)) {
      query.donorId = currentUserId(ctx)
    }

    const queryBuilder = Donation.find(query)
      .populate('donorId', 'fullName email')
      .populate('verifiedBy', 'fullName')
      .sort({ createdAt: -1 })

    const { data: donations, meta } = await paginatedResult(ctx, queryBuilder, () =>
      Donation.countDocuments(query)
    )
    return ctx.response.ok({ donations, ...(meta ? { meta } : {}) })
  }

  async show(ctx: HttpContext) {
    const donation = await Donation.findById(ctx.params.id)
      .populate('donorId', 'fullName email')
      .populate('verifiedBy', 'fullName')
    if (!donation) {
      return ctx.response.notFound({ message: 'Donation not found' })
    }

    if (!isStaff(ctx) && donation.donorId?.toString() !== currentUserId(ctx)) {
      return ctx.response.forbidden({ message: 'You cannot view this donation' })
    }

    return ctx.response.ok({ donation })
  }

  /**
   * Records a monetary or in-kind donation. Monetary GCash donations start
   * as pending until verified (or confirmed via PayMongo webhook).
   */
  async store(ctx: HttpContext) {
    const data = ctx.request.only([
      'donorName',
      'donorEmail',
      'donorPhone',
      'amount',
      'type',
      'paymentMethod',
      'items',
      'description',
      'proofOfPayment',
      'referenceNumber',
    ])

    if (!['monetary', 'in_kind'].includes(data.type)) {
      return ctx.response.badRequest({ message: 'type must be monetary or in_kind' })
    }

    if (data.type === 'monetary') {
      const amount = Number(data.amount)
      if (!Number.isFinite(amount) || amount <= 0) {
        return ctx.response.badRequest({
          message: 'A positive amount is required for monetary donations',
        })
      }
      data.amount = amount
    }

    const donation = await Donation.create({
      ...data,
      donorId: currentUserId(ctx),
      paymentStatus: 'pending',
    })

    await recordAudit(ctx, {
      entity: 'donation',
      action: 'create',
      entityId: donation._id,
      summary: `${donation.type === 'monetary' ? 'Monetary' : 'In-kind'} donation recorded`,
      metadata: {
        type: donation.type,
        amount: donation.amount ?? null,
        paymentMethod: donation.paymentMethod ?? null,
        hasProof: Boolean(donation.proofOfPayment),
      },
    })

    return ctx.response.created({ donation })
  }

  async verify(ctx: HttpContext) {
    if (!isStaff(ctx)) {
      return ctx.response.forbidden({ message: 'Only staff and admins can verify donations' })
    }

    const donation = await Donation.findById(ctx.params.id)
    if (!donation) {
      return ctx.response.notFound({ message: 'Donation not found' })
    }

    // Idempotent: verifying an already verified donation is a no-op.
    if (donation.paymentStatus === 'verified') {
      return ctx.response.ok({ donation })
    }

    donation.paymentStatus = 'verified'
    donation.verifiedBy = currentUserId(ctx) as any
    await donation.save()

    if (donation.donorId) {
      await notificationService.notify(
        donation.donorId.toString(),
        'Donation verified',
        'Thank you! Your donation has been verified. Staff can now issue your receipt.',
        'donation',
        `/donations/${donation._id}`
      )
    }

    await recordAudit(ctx, {
      entity: 'donation',
      action: 'verify',
      entityId: donation._id,
      summary: 'Donation verified',
      changes: { paymentStatus: { from: 'pending_or_paid', to: 'verified' } },
    })

    return ctx.response.ok({ donation })
  }

  async showReceipt(ctx: HttpContext) {
    const donation = await Donation.findById(ctx.params.id)
    if (!donation) {
      return ctx.response.notFound({ message: 'Donation not found' })
    }
    if (!isStaff(ctx) && donation.donorId?.toString() !== currentUserId(ctx)) {
      return ctx.response.forbidden({ message: 'You cannot view this receipt' })
    }

    const receipt = await DonationReceipt.findOne({ donationId: donation._id }).populate(
      'issuedBy',
      'fullName'
    )
    if (!receipt) {
      return ctx.response.notFound({ message: 'No receipt has been issued for this donation yet' })
    }
    return ctx.response.ok({ receipt })
  }

  /**
   * Issues a numbered receipt for a paid/verified donation. Idempotent: a
   * second request returns the existing receipt rather than duplicating it.
   */
  async issueReceipt(ctx: HttpContext) {
    if (!isStaff(ctx)) {
      return ctx.response.forbidden({ message: 'Only staff and admins can issue receipts' })
    }

    const donation = await Donation.findById(ctx.params.id).populate('donorId', 'fullName email')
    if (!donation) {
      return ctx.response.notFound({ message: 'Donation not found' })
    }
    if (!FINAL_PAYMENT_STATES.includes(donation.paymentStatus)) {
      return ctx.response.badRequest({
        message: 'Verify the donation before issuing a receipt',
      })
    }

    const existing = await DonationReceipt.findOne({ donationId: donation._id })
    if (existing) {
      return ctx.response.ok({ receipt: existing, alreadyIssued: true })
    }

    const donor: any = donation.donorId
    let receiptNumber = ''
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const suffix = Math.random().toString(36).slice(2, 8).toUpperCase()
      receiptNumber = `CZ-${new Date().getFullYear()}-${suffix}`
      if (!(await DonationReceipt.exists({ receiptNumber }))) break
    }

    const receipt = await DonationReceipt.create({
      donationId: donation._id,
      receiptNumber,
      donorName: donation.donorName ?? donor?.fullName,
      donorEmail: donation.donorEmail ?? donor?.email,
      amount: donation.amount,
      type: donation.type,
      items: donation.items,
      description: donation.description,
      paymentMethod: donation.paymentMethod,
      referenceNumber: donation.referenceNumber,
      issuedBy: currentUserId(ctx),
      issuedAt: new Date(),
    })

    if (donation.donorId) {
      const donorId = typeof donation.donorId === 'object' && '_id' in donation.donorId
        ? (donation.donorId as any)._id
        : donation.donorId
      await notificationService.notify(
        donorId.toString(),
        'Donation receipt ready',
        `Receipt ${receipt.receiptNumber} has been issued for your donation.`,
        'donation',
        `/donations/${donation._id}`
      )
    }

    await recordAudit(ctx, {
      entity: 'donation',
      action: 'issue_receipt',
      entityId: donation._id,
      summary: `Receipt ${receipt.receiptNumber} issued`,
      metadata: { receiptId: receipt._id, receiptNumber: receipt.receiptNumber },
    })

    return ctx.response.created({ receipt })
  }

  /**
   * Creates a GCash checkout session for a monetary donation.
   */
  async createPaymongoCheckout(ctx: HttpContext) {
    const { amount, description, donationId } = ctx.request.only([
      'amount',
      'description',
      'donationId',
    ])

    const requestedAmount = Number(amount)
    if (!Number.isFinite(requestedAmount) || requestedAmount <= 0) {
      return ctx.response.badRequest({ message: 'A positive amount is required' })
    }

    let donation = donationId ? await Donation.findById(donationId) : null

    if (donation) {
      // A donor may only pay for their own donation. Staff may help anyone.
      if (!isStaff(ctx) && donation.donorId?.toString() !== currentUserId(ctx)) {
        return ctx.response.forbidden({ message: 'You cannot pay for this donation' })
      }
      if (donation.paymentStatus === 'paid' || donation.paymentStatus === 'verified') {
        return ctx.response.badRequest({ message: 'This donation has already been paid' })
      }
      // The stored amount is authoritative; the client cannot lower it.
      if (donation.amount && requestedAmount !== donation.amount) {
        return ctx.response.badRequest({
          message: `Amount does not match the donation (expected ${donation.amount})`,
        })
      }
    } else {
      donation = await Donation.create({
        donorId: currentUserId(ctx),
        amount: requestedAmount,
        type: 'monetary',
        paymentMethod: 'gcash',
        paymentStatus: 'pending',
        description,
      })
    }

    const finalAmount = donation.amount ?? requestedAmount
    const appUrl = publicUrl()
    const result = await paymongoService.createGcashCheckout({
      amount: finalAmount,
      description: description || 'Carezone donation',
      donationId: donation._id.toString(),
      successUrl: `${appUrl}/donate?status=success&donation=${donation._id}`,
      cancelUrl: `${appUrl}/donate?status=cancelled&donation=${donation._id}`,
    })

    if (result.checkoutUrl) {
      donation.paymongoPaymentId = result.checkoutSessionId
      await donation.save()
    }

    await recordAudit(ctx, {
      entity: 'donation',
      action: 'update',
      entityId: donation._id,
      summary: 'GCash checkout session created',
      metadata: { checkoutSessionId: result.checkoutSessionId ?? null },
    })

    return ctx.response.ok({ donation, ...result })
  }

  /**
   * PayMongo webhook receiver. Verifies the signature, matches the payment
   * back to the stored donation, and confirms the amount before marking it
   * paid. The operation is idempotent: repeated deliveries are ignored.
   */
  async webhook(ctx: HttpContext) {
    const rawBody = ctx.request.raw() ?? JSON.stringify(ctx.request.body())
    const signature = ctx.request.header('paymongo-signature')

    if (paymongoService.isWebhookConfigured()) {
      if (!paymongoService.verifyWebhook(rawBody, signature)) {
        return ctx.response.unauthorized({ message: 'Invalid PayMongo webhook signature' })
      }
    } else if (process.env.NODE_ENV === 'production') {
      return ctx.response.status(500).send({
        message: 'PAYMONGO_WEBHOOK_SECRET is not configured; refusing to trust webhook payloads',
      })
    } else {
      logger.warn(
        '[paymongo] PAYMONGO_WEBHOOK_SECRET is not set; accepting webhook without signature verification (development only)'
      )
    }

    const event = ctx.request.body()
    const type = event?.data?.attributes?.type
    const session = event?.data?.attributes?.data
    const sessionId = session?.id
    const donationId = session?.attributes?.metadata?.donationId

    if (type === 'checkout_session.payment.paid') {
      const donation = donationId
        ? await Donation.findById(donationId)
        : await Donation.findOne({ paymongoPaymentId: sessionId })

      if (!donation) {
        logger.warn({ sessionId, donationId }, '[paymongo] Webhook references an unknown donation')
        return ctx.response.ok({ received: true })
      }

      // The checkout session must be the one we created for this donation.
      if (donation.paymongoPaymentId && sessionId && donation.paymongoPaymentId !== sessionId) {
        logger.warn(
          { donationId: donation._id.toString(), sessionId },
          '[paymongo] Webhook session does not match the stored checkout session'
        )
        return ctx.response.badRequest({ message: 'Checkout session mismatch' })
      }

      // Verify the paid amount (PayMongo reports centavos) when available.
      const lineItems = session?.attributes?.line_items
      if (Array.isArray(lineItems) && donation.amount) {
        const paidCentavos = lineItems.reduce(
          (total: number, item: any) =>
            total + Number(item?.amount ?? 0) * Number(item?.quantity ?? 1),
          0
        )
        if (paidCentavos !== Math.round(donation.amount * 100)) {
          logger.warn(
            { donationId: donation._id.toString(), paidCentavos },
            '[paymongo] Webhook amount does not match the donation'
          )
          return ctx.response.badRequest({ message: 'Payment amount mismatch' })
        }
      }

      // Idempotent: never re-process an already finalized payment.
      if (!FINAL_PAYMENT_STATES.includes(donation.paymentStatus)) {
        donation.paymentStatus = 'paid'
        await donation.save()
        if (donation.donorId) {
          await notificationService.notify(
            donation.donorId.toString(),
            'Donation received',
            'Thank you for your GCash donation!',
            'donation',
            `/donations/${donation._id}`
          )
        }
        await recordAudit(ctx, {
          entity: 'donation',
          action: 'record_payment',
          entityId: donation._id,
          summary: 'PayMongo confirmed a paid GCash donation',
          metadata: { sessionId, source: 'paymongo_webhook' },
        })
      }
    }

    return ctx.response.ok({ received: true })
  }
}
