import Municipality from '../../app/models/municipality.js'
import Barangay from '../../app/models/barangay.js'
import { iloiloBarangays } from '../data/iloilo.js'

/**
 * Seeds Iloilo City and its barangays. Safe to run more than once: existing
 * records are reused instead of duplicated.
 */
export async function seedMunicipalities() {
  let municipality = await Municipality.findOne({ name: 'Iloilo City' })
  if (!municipality) {
    municipality = await Municipality.create({
      name: 'Iloilo City',
      province: 'Iloilo',
      isActive: true,
    })
  }

  let createdBarangays = 0
  for (const barangay of iloiloBarangays) {
    const exists = await Barangay.findOne({
      name: barangay.name,
      municipalityId: municipality._id,
    })
    if (!exists) {
      await Barangay.create({
        name: barangay.name,
        municipalityId: municipality._id,
        district: barangay.district,
        isActive: true,
      })
      createdBarangays++
    }
  }

  return {
    municipality,
    createdBarangays,
    totalBarangays: iloiloBarangays.length,
  }
}

export default seedMunicipalities
