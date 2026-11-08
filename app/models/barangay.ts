import mongoose from 'mongoose'

const barangaySchema = new mongoose.Schema(
  {
    municipalityId: { type: mongoose.Schema.Types.ObjectId, ref: 'Municipality', required: true },
    name: { type: String, required: true },
    district: { type: String },
    isActive: { type: Boolean, default: true },
  },
  {
    timestamps: true,
  }
)

barangaySchema.index({ municipalityId: 1, name: 1 })
barangaySchema.index({ district: 1 })

export const Barangay = mongoose.model('Barangay', barangaySchema)
export default Barangay
