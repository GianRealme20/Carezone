/*
|--------------------------------------------------------------------------
| Environment variables service
|--------------------------------------------------------------------------
|
| The `Env.create` method creates an instance of the Env service. The
| service validates the environment variables and also cast values
| to JavaScript data types.
|
*/

import { Env } from '@adonisjs/core/env'

export default await Env.create(new URL('../', import.meta.url), {
  NODE_ENV: Env.schema.enum(['development', 'production', 'test'] as const),
  PORT: Env.schema.number(),
  APP_KEY: Env.schema.string(),
  HOST: Env.schema.string({ format: 'host' }),
  LOG_LEVEL: Env.schema.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']),
  APP_NAME: Env.schema.string.optional(),

  /*
  |----------------------------------------------------------
  | Variables for configuring database connection
  |----------------------------------------------------------
  */
  MONGODB_CONNECTION: Env.schema.string.optional(),

  /*
  |----------------------------------------------------------
  | Durable uploads (optional)
  |----------------------------------------------------------
  | When the S3_* values are present, uploads are written to an
  | S3-compatible bucket instead of the ephemeral local filesystem. Proofs
  | stay private behind the authenticated API route.
  */
  S3_BUCKET: Env.schema.string.optional(),
  S3_REGION: Env.schema.string.optional(),
  S3_ENDPOINT: Env.schema.string.optional(),
  S3_ACCESS_KEY_ID: Env.schema.string.optional(),
  S3_SECRET_ACCESS_KEY: Env.schema.string.optional(),
  S3_PUBLIC_BASE_URL: Env.schema.string.optional(),
  S3_FORCE_PATH_STYLE: Env.schema.boolean.optional(),

  /*
  |----------------------------------------------------------
  | Deployment / browser security settings
  |----------------------------------------------------------
  | CORS_ORIGINS: comma-separated frontend origins allowed to call the API.
  | SESSION_SAME_SITE: set to "none" when the frontend is on a different
  |   site than the API (requires HTTPS). Use "lax" for same-site apps.
  | TRUST_PROXY: trust X-Forwarded-* headers from the hosting proxy.
  */
  CORS_ORIGINS: Env.schema.string.optional(),
  SESSION_SAME_SITE: Env.schema.enum.optional(['lax', 'strict', 'none'] as const),
  TRUST_PROXY: Env.schema.boolean.optional(),

  /*
  |----------------------------------------------------------
  | Google OAuth (social sign-in)
  |----------------------------------------------------------
  | Leave blank to keep the "Continue with Google" button disabled.
  | GOOGLE_CALLBACK_URL defaults to <APP_URL>/api/auth/google/callback.
  */
  GOOGLE_CLIENT_ID: Env.schema.string.optional(),
  GOOGLE_CLIENT_SECRET: Env.schema.string.optional(),
  GOOGLE_CALLBACK_URL: Env.schema.string.optional(),

  /*
  |----------------------------------------------------------
  | Variables for configuring session package
  |----------------------------------------------------------
  */
  SESSION_DRIVER: Env.schema.enum(['cookie', 'memory'] as const),

  /*
  |----------------------------------------------------------
  | PayMongo (GCash) configuration
  |----------------------------------------------------------
  */
  PAYMONGO_SECRET_KEY: Env.schema.string.optional(),
  PAYMONGO_PUBLIC_KEY: Env.schema.string.optional(),
  PAYMONGO_API_URL: Env.schema.string.optional(),
  PAYMONGO_WEBHOOK_SECRET: Env.schema.string.optional(),
  APP_URL: Env.schema.string.optional(),
  API_URL: Env.schema.string.optional(),

  /*
  |----------------------------------------------------------
  | SMTP configuration (optional)
  |----------------------------------------------------------
  | When SMTP_HOST is empty, verification/reset links are written to the
  | server log instead of being emailed.
  */
  SMTP_HOST: Env.schema.string.optional(),
  SMTP_PORT: Env.schema.number.optional(),
  SMTP_SECURE: Env.schema.boolean.optional(),
  SMTP_USERNAME: Env.schema.string.optional(),
  SMTP_PASSWORD: Env.schema.string.optional(),
  MAIL_FROM_ADDRESS: Env.schema.string.optional(),
  MAIL_FROM_NAME: Env.schema.string.optional(),

  /*
  |----------------------------------------------------------
  | Email verification policy
  |----------------------------------------------------------
  | Disabled by default so pre-existing accounts that were created before
  | email verification existed are not locked out. Set to true to require a
  | verified email before login.
  */
  REQUIRE_EMAIL_VERIFICATION: Env.schema.boolean.optional(),
})
