import mongoose from 'mongoose'

const fosterSchema = new mongoose.Schema(
  {
    animalId: { type: mongoose.Schema.Types.ObjectId, ref: 'Animal', required: true },
    fosterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date },
    status: { type: String, enum: ['active', 'completed', 'cancelled'], default: 'active' },
    notes: { type: String },
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  {
    timestamps: true,
  }
)

fosterSchema.index({ status: 1, createdAt: -1 })
fosterSchema.index({ fosterId: 1, status: 1 })
fosterSchema.index({ animalId: 1, status: 1 })

export const Foster = mongoose.model('Foster', fosterSchema)
export default Foster
