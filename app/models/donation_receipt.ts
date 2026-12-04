import mongoose from 'mongoose'

const donationReceiptSchema = new mongoose.Schema(
  {
    donationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Donation',
      required: true,
      unique: true,
    },
    receiptNumber: { type: String, required: true, unique: true },
    donorName: { type: String },
    donorEmail: { type: String },
    amount: { type: Number },
    type: { type: String, enum: ['monetary', 'in_kind'], required: true },
    items: [{ type: String }],
    description: { type: String },
    paymentMethod: { type: String },
    referenceNumber: { type: String },
    notes: { type: String },
    issuedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    issuedAt: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
  }
)

donationReceiptSchema.index({ issuedAt: -1 })
donationReceiptSchema.index({ donorEmail: 1, issuedAt: -1 })

export const DonationReceipt = mongoose.model('DonationReceipt', donationReceiptSchema)
export default DonationReceipt
