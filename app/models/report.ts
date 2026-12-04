import mongoose from 'mongoose'

const reportSchema = new mongoose.Schema(
  {
    reporterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    animalType: { type: String, enum: ['cat', 'dog'], required: true },
    description: { type: String, required: true },
    location: { type: String, required: true },
    barangayId: { type: mongoose.Schema.Types.ObjectId, ref: 'Barangay' },
    status: {
      type: String,
      enum: ['pending', 'assigned', 'rescued', 'closed', 'rejected'],
      default: 'pending',
    },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
    images: [{ type: String }],
    contactNumber: { type: String },
    notes: { type: String },
    rescueNotes: { type: String },
    rescueProofImages: [{ type: String }],
    rescuedAt: { type: Date },
    verification: {
      status: {
        type: String,
        enum: ['unverified', 'verified', 'flagged'],
        default: 'unverified',
      },
      notes: { type: String },
      verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      verifiedAt: { type: Date },
    },
  },
  {
    timestamps: true,
  }
)

reportSchema.index({ status: 1, createdAt: -1 })
reportSchema.index({ barangayId: 1, createdAt: -1 })
reportSchema.index({ assignedTo: 1, status: 1 })
reportSchema.index({ reporterId: 1, createdAt: -1 })

export const Report = mongoose.model('Report', reportSchema)
export default Report
