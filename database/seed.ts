import mongoose from 'mongoose'
import { Scrypt } from '@adonisjs/hash/drivers/scrypt'
import dbConfig from '../config/database.js'
import User from '../app/models/user.js'
import { seedMunicipalities } from './seeders/municipality_seeder.js'

async function seed() {
  // Standalone hash driver so the seed script does not need the full
  // AdonisJS container (and matches the format used by the app).
  const hasher = new Scrypt({})
  try {
    await mongoose.connect(dbConfig.connection)
    console.log('Connected to MongoDB')

    // ---------------------------------------------------------- geography
    const { municipality, createdBarangays, totalBarangays } = await seedMunicipalities()
    console.log(
      `Seeded ${createdBarangays} barangays (total ${totalBarangays}) for ${municipality.name}`
    )

    // ----------------------------------------------------------- accounts
    const accounts = [
      {
        fullName: 'Carezone Admin',
        email: 'admin@carezone.local',
        password: 'Admin123!',
        role: 'admin',
      },
      {
        fullName: 'Carezone Staff',
        email: 'staff@carezone.local',
        password: 'Staff123!',
        role: 'staff',
      },
      {
        fullName: 'Rescue Officer',
        email: 'rescuer@carezone.local',
        password: 'Rescuer123!',
        role: 'rescuer',
      },
      {
        fullName: 'Barangay Official',
        email: 'official@carezone.local',
        password: 'Official123!',
        role: 'barangay_official',
      },
      {
        fullName: 'Sample Adopter',
        email: 'adopter@carezone.local',
        password: 'Adopter123!',
        role: 'adopter',
      },
    ] as const

    for (const account of accounts) {
      const exists = await User.findOne({ email: account.email })
      if (!exists) {
        await User.create({
          fullName: account.fullName,
          email: account.email,
          password: await hasher.make(account.password),
          role: account.role,
          municipalityId: municipality._id,
          isActive: true,
          isVerified: true,
        })
        console.log(`Created ${account.role}: ${account.email}`)
      }
    }

    console.log('Seeding completed!')
    await mongoose.disconnect()
    process.exit(0)
  } catch (error) {
    console.error('Error seeding:', error)
    await mongoose.disconnect()
    process.exit(1)
  }
}

seed()
