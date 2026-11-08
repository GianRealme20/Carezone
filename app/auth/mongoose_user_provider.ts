import { symbols } from '@adonisjs/auth'
import type { SessionUserProviderContract, SessionGuardUser } from '@adonisjs/auth/types/session'
import User from '../models/user.js'

/**
 * Custom session user provider backed by Mongoose.
 *
 * AdonisJS ships with a Lucid-only provider, so this adapter lets the
 * session guard work with our Mongoose `User` model.
 */
export class MongooseUserProvider implements SessionUserProviderContract<any> {
  [symbols.PROVIDER_REAL_USER]!: any

  async createUserForGuard(user: any): Promise<SessionGuardUser<any>> {
    return {
      getId: () => user._id.toString(),
      getOriginal: () => user,
    }
  }

  async findById(identifier: string | number | BigInt): Promise<SessionGuardUser<any> | null> {
    const user = await User.findById(identifier.toString())
    if (!user) {
      return null
    }
    return this.createUserForGuard(user)
  }
}

export function mongooseUserProvider() {
  return new MongooseUserProvider()
}
