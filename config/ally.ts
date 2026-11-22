import env from '#start/env'
import { publicUrl } from '#helpers/public_url'
import { defineConfig, services } from '@adonisjs/ally'
import type { InferSocialProviders } from '@adonisjs/ally/types'

/**
 * Google OAuth for the deployed system.
 *
 * The browser only talks to the public web host (carezone-web.onrender.com),
 * which rewrites /api/* to this API. The callback therefore points at that
 * public host, so Google returns the user to the real website and the session
 * cookie remains first-party.
 *
 * Register the exact URL below under "Authorized redirect URIs" in
 * Google Cloud Console → APIs & Services → Credentials → your OAuth client.
 */
const appUrl = publicUrl()

const allyConfig = defineConfig({
  google: services.google({
    clientId: env.get('GOOGLE_CLIENT_ID', ''),
    clientSecret: env.get('GOOGLE_CLIENT_SECRET', ''),
    callbackUrl: env.get('GOOGLE_CALLBACK_URL', `${appUrl}/api/auth/google/callback`),
    scopes: ['openid', 'userinfo.email', 'userinfo.profile'],
  }),
})

export default allyConfig

declare module '@adonisjs/ally/types' {
  interface SocialProviders extends InferSocialProviders<typeof allyConfig> {}
}
