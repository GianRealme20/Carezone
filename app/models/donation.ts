import mongoose from 'mongoose'

const donationSchema = new mongoose.Schema(
  {
    donorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    donorName: { type: String },
    donorEmail: { type: String },
    donorPhone: { type: String },
    amount: { type: Number },
    type: { type: String, enum: ['monetary', 'in_kind'], required: true },
    paymentMethod: { type: String, enum: ['gcash', 'paymongo', 'cash', 'other'] },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'verified'],
      default: 'pending',
    },
    paymongoPaymentId: { type: String },
    referenceNumber: { type: String },
    proofOfPayment: { type: String },
    items: [{ type: String }],
    description: { type: String },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  {
    timestamps: true,
  }
)

donationSchema.index({ paymentStatus: 1, createdAt: -1 })
donationSchema.index({ donorId: 1, createdAt: -1 })
donationSchema.index({ paymongoPaymentId: 1 }, { sparse: true })

export const Donation = mongoose.model('Donation', donationSchema)
export default Donation
