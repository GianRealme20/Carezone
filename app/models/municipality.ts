import mongoose from 'mongoose'

const municipalitySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true },
    province: { type: String, default: 'Iloilo' },
    isActive: { type: Boolean, default: true },
  },
  {
    timestamps: true,
  }
)

export const Municipality = mongoose.model('Municipality', municipalitySchema)
export default Municipality
