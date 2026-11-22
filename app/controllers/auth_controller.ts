import type { HttpContext } from '@adonisjs/core/http'
import logger from '@adonisjs/core/services/logger'
import hash from '@adonisjs/core/services/hash'
import env from '#start/env'
import User from '../models/user.js'
import { sanitizeUser } from '../helpers/auth.js'
import { publicUrl } from '../helpers/public_url.js'
import {
  PASSWORD_RESET_TOKEN_TTL,
  VERIFICATION_TOKEN_TTL,
  expiryFromNow,
  generateToken,
  hashToken,
  isTokenExpired,
} from '../helpers/tokens.js'
import mailService from '../services/mail_service.js'

const GENERIC_EMAIL_MESSAGE =
  'If that email address is registered, a message with next steps has been sent.'

export default class AuthController {
  /**
   * Public feature flags for the signed-out screens. Never expose secrets
   * here — only booleans that say whether an option can be used.
   */
  async config(ctx: HttpContext) {
    return ctx.response.ok({
      googleEnabled: Boolean(env.get('GOOGLE_CLIENT_ID') && env.get('GOOGLE_CLIENT_SECRET')),
      requireEmailVerification: Boolean(env.get('REQUIRE_EMAIL_VERIFICATION', false)),
      // True when the API cannot email links and prints them to the log instead.
      emailPreviewEnabled: Boolean(env.get('NODE_ENV') === 'development' && !env.get('SMTP_HOST')),
    })
  }

  async register(ctx: HttpContext) {
    const data = ctx.request.only([
      'fullName',
      'email',
      'password',
      'phoneNumber',
      'address',
      'barangayId',
      'municipalityId',
    ])

    if (!data.fullName || !data.email || !data.password) {
      return ctx.response.badRequest({ message: 'fullName, email and password are required' })
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
      return ctx.response.badRequest({ message: 'Please provide a valid email address' })
    }
    if (String(data.password).length < 8) {
      return ctx.response.badRequest({ message: 'Password must be at least 8 characters long' })
    }

    const existingUser = await User.findOne({ email: data.email.toLowerCase() })
    if (existingUser) {
      return ctx.response.badRequest({ message: 'Email already exists' })
    }

    const verificationToken = generateToken()
    const hashedPassword = await hash.make(data.password)
    const user = await User.create({
      fullName: data.fullName,
      email: data.email.toLowerCase(),
      password: hashedPassword,
      phoneNumber: data.phoneNumber,
      address: data.address,
      barangayId: data.barangayId,
      municipalityId: data.municipalityId,
      // Self-registration can only create adopter accounts.
      role: 'adopter',
      emailVerificationToken: hashToken(verificationToken),
      emailVerificationExpiresAt: expiryFromNow(VERIFICATION_TOKEN_TTL),
    })

    const verificationUrl = await this.#sendVerificationEmail(user, verificationToken)

    // When verification is mandatory, do not create a session until the user
    // confirms their email. Otherwise keep the historical auto-login behavior.
    if (!env.get('REQUIRE_EMAIL_VERIFICATION', false)) {
      await ctx.auth.use('web').login(user as any)
    }

    return ctx.response.created({
      user: sanitizeUser(user),
      message: env.get('REQUIRE_EMAIL_VERIFICATION', false)
        ? 'Account created. Please check your email and verify your address before logging in.'
        : 'Account created. Please check your email to verify your address.',
      ...(verificationUrl ? { verificationUrl } : {}),
    })
  }

  async login(ctx: HttpContext) {
    const { email, password } = ctx.request.only(['email', 'password'])

    if (!email || !password) {
      return ctx.response.badRequest({ message: 'email and password are required' })
    }

    const user = await User.findOne({ email: email.toLowerCase() })
    if (!user) {
      return ctx.response.unauthorized({ message: 'Invalid credentials' })
    }

    if (!user.isActive) {
      return ctx.response.forbidden({ message: 'Account is deactivated' })
    }

    const isValid = await hash.verify(user.password, password)
    if (!isValid) {
      return ctx.response.unauthorized({ message: 'Invalid credentials' })
    }

    if (env.get('REQUIRE_EMAIL_VERIFICATION', false) && !user.isVerified) {
      return ctx.response.forbidden({
        message: 'Please verify your email address before logging in.',
        code: 'EMAIL_NOT_VERIFIED',
      })
    }

    await ctx.auth.use('web').login(user as any)
    return ctx.response.ok({ user: sanitizeUser(user), message: 'Login successful' })
  }

  /**
   * Starts the Google OAuth dance. Users land here from the "Continue with
   * Google" button in the frontend, which hits the API through the Vite proxy.
   */
  async googleRedirect(ctx: HttpContext) {
    const frontendUrl = this.#frontendUrl()

    if (!env.get('GOOGLE_CLIENT_ID') || !env.get('GOOGLE_CLIENT_SECRET')) {
      return ctx.response.redirect(`${frontendUrl}/login?error=google_not_configured`)
    }

    return ctx.ally.use('google').redirect()
  }

  /**
   * Google redirects back here with an authorization code. The account is
   * looked up by Google id first, then by email, and created on first login.
   */
  async googleCallback(ctx: HttpContext) {
    const frontendUrl = this.#frontendUrl()
    const google = ctx.ally.use('google')

    if (google.accessDenied()) {
      return ctx.response.redirect(`${frontendUrl}/login?error=google_denied`)
    }
    if (google.stateMisMatch()) {
      return ctx.response.redirect(`${frontendUrl}/login?error=google_state`)
    }
    if (google.hasError()) {
      logger.warn({ error: google.getError() }, 'Google OAuth returned an error')
      return ctx.response.redirect(`${frontendUrl}/login?error=google_failed`)
    }

    let profile: Awaited<ReturnType<typeof google.user>>
    try {
      profile = await google.user()
    } catch (error) {
      logger.error({ err: error }, 'Failed to read the Google profile')
      return ctx.response.redirect(`${frontendUrl}/login?error=google_failed`)
    }

    const email = String(profile.email ?? '')
      .trim()
      .toLowerCase()
    if (!email) {
      return ctx.response.redirect(`${frontendUrl}/login?error=google_email_missing`)
    }

    let user = await User.findOne({ googleId: String(profile.id) })

    if (!user) {
      // Link a pre-existing password account with the same (Google-verified)
      // email address instead of creating a duplicate.
      user = await User.findOne({ email })
    }

    if (user && !user.isActive) {
      return ctx.response.redirect(`${frontendUrl}/login?error=account_disabled`)
    }

    if (user) {
      if (!user.googleId) {
        user.googleId = String(profile.id)
        if (profile.avatarUrl && !user.avatar) {
          user.avatar = profile.avatarUrl
        }
        if (profile.emailVerificationState === 'verified') {
          user.isVerified = true
        }
        await user.save()
      }
    } else {
      user = await User.create({
        fullName: profile.name || email.split('@')[0],
        email,
        // Random password: the account can only be entered through Google.
        password: await hash.make(generateToken()),
        role: 'adopter',
        googleId: String(profile.id),
        avatar: profile.avatarUrl ?? undefined,
        isActive: true,
        isVerified: profile.emailVerificationState === 'verified',
      })
    }

    if (env.get('REQUIRE_EMAIL_VERIFICATION', false) && !user.isVerified) {
      return ctx.response.redirect(`${frontendUrl}/login?error=email_unverified`)
    }

    await ctx.auth.use('web').login(user as any)
    return ctx.response.redirect(`${frontendUrl}/`)
  }

  #frontendUrl() {
    return publicUrl()
  }

  async logout(ctx: HttpContext) {
    await ctx.auth.use('web').logout()
    return ctx.response.ok({ message: 'Logged out successfully' })
  }

  async me(ctx: HttpContext) {
    const user: any = ctx.auth.user
    if (!user) {
      return ctx.response.unauthorized({ message: 'Not authenticated' })
    }
    const fresh = await User.findById(user._id ?? user.id)
    return ctx.response.ok({ user: sanitizeUser(fresh) })
  }

  async updateProfile(ctx: HttpContext) {
    const user: any = ctx.auth.user
    const data = ctx.request.only([
      'fullName',
      'phoneNumber',
      'address',
      'barangayId',
      'municipalityId',
      'avatar',
    ])
    const updated = await User.findByIdAndUpdate(user._id ?? user.id, data, { new: true })
    return ctx.response.ok({ user: sanitizeUser(updated) })
  }

  async changePassword(ctx: HttpContext) {
    const user: any = ctx.auth.user
    const { currentPassword, newPassword } = ctx.request.only(['currentPassword', 'newPassword'])
    if (!currentPassword || !newPassword) {
      return ctx.response.badRequest({ message: 'currentPassword and newPassword are required' })
    }
    if (String(newPassword).length < 8) {
      return ctx.response.badRequest({ message: 'Password must be at least 8 characters long' })
    }

    const fresh = await User.findById(user._id ?? user.id).select(
      '+passwordResetToken +passwordResetExpiresAt'
    )
    if (!fresh) {
      return ctx.response.notFound({ message: 'User not found' })
    }
    const isValid = await hash.verify(fresh.password, currentPassword)
    if (!isValid) {
      return ctx.response.badRequest({ message: 'Current password is incorrect' })
    }
    fresh.password = await hash.make(newPassword)
    fresh.passwordResetToken = undefined
    fresh.passwordResetExpiresAt = undefined
    await fresh.save()
    return ctx.response.ok({ message: 'Password updated' })
  }

  /**
   * Confirms an email address using the token from the verification email.
   * Exposed as both GET (email link) and POST (API clients).
   */
  async verifyEmail(ctx: HttpContext) {
    const token = ctx.request.input('token') ?? ctx.request.qs().token
    if (!token) {
      return ctx.response.badRequest({ message: 'token is required' })
    }

    const user = await User.findOne({ emailVerificationToken: hashToken(token) }).select(
      '+emailVerificationToken +emailVerificationExpiresAt'
    )

    if (!user) {
      return ctx.response.badRequest({ message: 'Invalid or already used verification token' })
    }
    if (isTokenExpired(user.emailVerificationExpiresAt)) {
      user.emailVerificationToken = undefined
      user.emailVerificationExpiresAt = undefined
      await user.save()
      return ctx.response.badRequest({
        message: 'Verification token has expired. Request a new verification email.',
      })
    }

    user.isVerified = true
    user.emailVerificationToken = undefined
    user.emailVerificationExpiresAt = undefined
    await user.save()

    return ctx.response.ok({ message: 'Email verified successfully' })
  }

  async resendVerification(ctx: HttpContext) {
    const { email } = ctx.request.only(['email'])
    if (!email) {
      return ctx.response.badRequest({ message: 'email is required' })
    }

    const user = await User.findOne({ email: String(email).toLowerCase() })
    let verificationUrl: string | undefined

    if (user && !user.isVerified && user.isActive) {
      const token = generateToken()
      user.emailVerificationToken = hashToken(token)
      user.emailVerificationExpiresAt = expiryFromNow(VERIFICATION_TOKEN_TTL)
      await user.save()
      verificationUrl = await this.#sendVerificationEmail(user, token)
    }

    return ctx.response.ok({
      message: GENERIC_EMAIL_MESSAGE,
      ...(verificationUrl ? { verificationUrl } : {}),
    })
  }

  async forgotPassword(ctx: HttpContext) {
    const { email } = ctx.request.only(['email'])
    if (!email) {
      return ctx.response.badRequest({ message: 'email is required' })
    }

    const user = await User.findOne({ email: String(email).toLowerCase() })
    let resetUrl: string | undefined

    if (user && user.isActive) {
      const token = generateToken()
      user.passwordResetToken = hashToken(token)
      user.passwordResetExpiresAt = expiryFromNow(PASSWORD_RESET_TOKEN_TTL)
      await user.save()
      resetUrl = await this.#sendPasswordResetEmail(user, token)
    }

    // Always return the same message to avoid leaking which emails exist.
    return ctx.response.ok({
      message: GENERIC_EMAIL_MESSAGE,
      ...(resetUrl ? { resetUrl } : {}),
    })
  }

  async resetPassword(ctx: HttpContext) {
    const { token, password } = ctx.request.only(['token', 'password'])
    if (!token || !password) {
      return ctx.response.badRequest({ message: 'token and password are required' })
    }
    if (String(password).length < 8) {
      return ctx.response.badRequest({ message: 'Password must be at least 8 characters long' })
    }

    const user = await User.findOne({ passwordResetToken: hashToken(token) }).select(
      '+passwordResetToken +passwordResetExpiresAt'
    )

    if (!user) {
      return ctx.response.badRequest({ message: 'Invalid or already used reset token' })
    }
    if (isTokenExpired(user.passwordResetExpiresAt)) {
      user.passwordResetToken = undefined
      user.passwordResetExpiresAt = undefined
      await user.save()
      return ctx.response.badRequest({
        message: 'Reset token has expired. Request a new password reset email.',
      })
    }

    user.password = await hash.make(password)
    user.passwordResetToken = undefined
    user.passwordResetExpiresAt = undefined
    await user.save()

    return ctx.response.ok({ message: 'Password reset successfully. You can now log in.' })
  }

  async #sendVerificationEmail(
    user: { email: string; fullName: string },
    token: string
  ): Promise<string | undefined> {
    try {
      const result = await mailService.sendVerificationEmail(user, token)
      return env.get('NODE_ENV') === 'development' && !mailService.isConfigured()
        ? result.previewUrl
        : undefined
    } catch (error) {
      logger.error({ err: error, email: user.email }, 'Failed to send verification email')
      return undefined
    }
  }

  async #sendPasswordResetEmail(
    user: { email: string; fullName: string },
    token: string
  ): Promise<string | undefined> {
    try {
      const result = await mailService.sendPasswordResetEmail(user, token)
      return env.get('NODE_ENV') === 'development' && !mailService.isConfigured()
        ? result.previewUrl
        : undefined
    } catch (error) {
      logger.error({ err: error, email: user.email }, 'Failed to send password reset email')
      return undefined
    }
  }
}
