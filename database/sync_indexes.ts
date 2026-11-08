import mongoose from 'mongoose'
import dbConfig from '../config/database.js'
import User from '../app/models/user.js'
import Municipality from '../app/models/municipality.js'
import Barangay from '../app/models/barangay.js'
import Animal from '../app/models/animal.js'
import Report from '../app/models/report.js'
import Adoption from '../app/models/adoption.js'
import Donation from '../app/models/donation.js'
import Foster from '../app/models/foster.js'
import MedicalRecord from '../app/models/medical_record.js'
import Notification from '../app/models/notification.js'

const models = [
  User,
  Municipality,
  Barangay,
  Animal,
  Report,
  Adoption,
  Donation,
  Foster,
  MedicalRecord,
  Notification,
]

/**
 * Creates/updates every index declared in the Mongoose schemas. Mongoose also
 * does this automatically in development (autoIndex), but production
 * deployments should run this script once after a schema change:
 *
 *   npm run db:indexes
 */
async function syncIndexes() {
  try {
    await mongoose.connect(dbConfig.connection)
    console.log('Connected to MongoDB')

    for (const model of models) {
      await model.syncIndexes()
      console.log(`Synced indexes for ${model.modelName}`)
    }

    console.log('All indexes are in sync')
    await mongoose.disconnect()
    process.exit(0)
  } catch (error) {
    console.error('Error syncing indexes:', error)
    await mongoose.disconnect()
    process.exit(1)
  }
}

syncIndexes()
