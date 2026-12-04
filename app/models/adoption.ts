import mongoose from 'mongoose'

const adoptionSchema = new mongoose.Schema(
  {
    animalId: { type: mongoose.Schema.Types.ObjectId, ref: 'Animal', required: true },
    adopterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    status: {
      type: String,
      enum: [
        'inquiry',
        'application_submitted',
        'approved',
        'home_visit_scheduled',
        'home_visit_completed',
        'rejected',
        'adopted',
        'cancelled',
      ],
      default: 'inquiry',
    },
    applicationForm: { type: mongoose.Schema.Types.Mixed },
    homeVisitDate: { type: Date },
    homeVisitNotes: { type: String },
    homeVisitBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    homeVisitAcknowledgedAt: { type: Date },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    rejectionReason: { type: String },
    notes: { type: String },
    adoptionFee: { type: Number },
    feePaidAt: { type: Date },
    contractSignedAt: { type: Date },
    contractNotes: { type: String },
    pickupDate: { type: Date },
    pickupLocation: { type: String },
    followUpDate: { type: Date },
    followUpNotes: { type: String },
  },
  {
    timestamps: true,
  }
)

adoptionSchema.index({ status: 1, createdAt: -1 })
adoptionSchema.index({ adopterId: 1, status: 1 })
adoptionSchema.index({ animalId: 1, status: 1 })
adoptionSchema.index({ homeVisitDate: 1 }, { sparse: true })
adoptionSchema.index({ followUpDate: 1 }, { sparse: true })

export const Adoption = mongoose.model('Adoption', adoptionSchema)
export default Adoption
