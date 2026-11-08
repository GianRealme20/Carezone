import mongoose from 'mongoose'
import dbConfig from '../config/database.js'

/**
 * Returns the connection target without credentials so logs never contain
 * the MongoDB username or password.
 */
function safeMongoTarget(connection: string) {
  try {
    const url = new URL(connection)
    return `${url.protocol}//${url.hostname}${url.pathname}`
  } catch {
    return 'MongoDB'
  }
}

/**
 * Connects Mongoose when the application boots and closes the connection
 * during shutdown. This is the bridge between AdonisJS and MongoDB: without
 * it every model query would hang or fail.
 */
export default class MongooseProvider {
  async register() {
    // Fail fast instead of buffering queries for 10s when MongoDB is down.
    mongoose.set('bufferCommands', false)
  }

  async boot() {
    const target = safeMongoTarget(dbConfig.connection)
    try {
      await mongoose.connect(dbConfig.connection, { serverSelectionTimeoutMS: 5000 })
      console.log(`[mongoose] Connected to MongoDB (${target})`)
    } catch (error) {
      // Keep the HTTP server bootable so /health and non-database routes can
      // still be inspected. Database-backed endpoints will fail until Mongo
      // is running or MONGODB_CONNECTION points to a reachable server.
      console.error(
        `[mongoose] Unable to connect to MongoDB at ${target}. ` +
          'Start MongoDB or update MONGODB_CONNECTION.'
      )
      console.error(error)
    }
  }

  async shutdown() {
    await mongoose.connection.close()
  }
}
