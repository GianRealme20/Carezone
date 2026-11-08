import nodemailer, { type Transporter } from 'nodemailer'
import logger from '@adonisjs/core/services/logger'
import env from '#start/env'

export interface MailMessage {
  to: string
  subject: string
  text: string
  html?: string
}

export interface MailResult {
  delivered: boolean
  /** Link that was emailed (or logged when SMTP is not configured). */
  previewUrl?: string
}

/**
 * Sends transactional email through SMTP when it is configured. In local
 * development (no SMTP_HOST) the message and its action link are written to
 * the server log so the verification/reset flows remain testable without an
 * email provider.
 */
export class MailService {
  #transporter: Transporter | null | undefined

  isConfigured() {
    return Boolean(env.get('SMTP_HOST'))
  }

  async send(message: MailMessage): Promise<MailResult> {
    const transporter = this.#getTransporter()
    if (!transporter) {
      logger.info(
        { to: message.to, subject: message.subject, body: message.text },
        '[mail] SMTP is not configured; message logged instead of sent'
      )
      return { delivered: false }
    }

    await transporter.sendMail({
      from: `${env.get('MAIL_FROM_NAME', 'Carezone Adoption Center')} <${env.get(
        'MAIL_FROM_ADDRESS',
        'no-reply@carezone.local'
      )}>`,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    })

    return { delivered: true }
  }

  async sendVerificationEmail(user: { email: string; fullName: string }, token: string) {
    const frontendUrl = this.#frontendUrl(`/verify-email?token=${encodeURIComponent(token)}`)
    const apiUrl = this.#apiUrl(`/auth/verify-email?token=${encodeURIComponent(token)}`)

    const result = await this.send({
      to: user.email,
      subject: 'Verify your Carezone email address',
      text: [
        `Hi ${user.fullName},`,
        '',
        'Welcome to Carezone Adoption Center. Confirm your email address to finish setting up your account:',
        frontendUrl,
        '',
        `If you prefer the API directly: ${apiUrl}`,
        '',
        'This link expires in 24 hours. If you did not create this account, you can ignore this email.',
      ].join('\n'),
      html: `
        <p>Hi ${escapeHtml(user.fullName)},</p>
        <p>Welcome to <strong>Carezone Adoption Center</strong>. Confirm your email address to finish setting up your account:</p>
        <p><a href="${frontendUrl}">Verify my email</a></p>
        <p>This link expires in 24 hours. If you did not create this account, you can ignore this email.</p>
      `,
    })

    return { ...result, previewUrl: frontendUrl }
  }

  async sendPasswordResetEmail(user: { email: string; fullName: string }, token: string) {
    const frontendUrl = this.#frontendUrl(`/reset-password?token=${encodeURIComponent(token)}`)
    const apiUrl = this.#apiUrl(`/auth/reset-password`)

    const result = await this.send({
      to: user.email,
      subject: 'Reset your Carezone password',
      text: [
        `Hi ${user.fullName},`,
        '',
        'We received a request to reset your Carezone password. Open the link below to choose a new password:',
        frontendUrl,
        '',
        `API endpoint: POST ${apiUrl} with { "token": "...", "password": "..." }`,
        '',
        'This link expires in 1 hour. If you did not request a reset, you can ignore this email.',
      ].join('\n'),
      html: `
        <p>Hi ${escapeHtml(user.fullName)},</p>
        <p>We received a request to reset your <strong>Carezone</strong> password.</p>
        <p><a href="${frontendUrl}">Choose a new password</a></p>
        <p>This link expires in 1 hour. If you did not request a reset, you can ignore this email.</p>
      `,
    })

    return { ...result, previewUrl: frontendUrl }
  }

  #getTransporter(): Transporter | null {
    if (this.#transporter !== undefined) {
      return this.#transporter
    }

    if (!this.isConfigured()) {
      this.#transporter = null
      return null
    }

    const username = env.get('SMTP_USERNAME')
    const password = env.get('SMTP_PASSWORD')
    const secure = env.get('SMTP_SECURE', false)

    this.#transporter = nodemailer.createTransport({
      host: env.get('SMTP_HOST')!,
      port: env.get('SMTP_PORT', 587),
      secure,
      auth: username && password ? { user: username, pass: password } : undefined,
    })

    return this.#transporter
  }

  #frontendUrl(path: string) {
    return `${env.get('APP_URL', 'http://localhost:5173').replace(/\/$/, '')}${path}`
  }

  #apiUrl(path: string) {
    const base = env
      .get('API_URL', `http://${env.get('HOST', 'localhost')}:${env.get('PORT', 3333)}`)
      .replace(/\/$/, '')
    return `${base}${path}`
  }
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export default new MailService()
