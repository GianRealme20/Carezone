import mongoose from 'mongoose'

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    password: { type: String, required: true },
    role: {
      type: String,
      enum: ['admin', 'staff', 'rescuer', 'barangay_official', 'adopter', 'public'],
      default: 'adopter',
    },
    phoneNumber: { type: String },
    address: { type: String },
    barangayId: { type: mongoose.Schema.Types.ObjectId, ref: 'Barangay' },
    municipalityId: { type: mongoose.Schema.Types.ObjectId, ref: 'Municipality' },
    avatar: { type: String },
    isActive: { type: Boolean, default: true },
    isVerified: { type: Boolean, default: false },

    // Google account id ("sub" claim) linked after "Continue with Google".
    googleId: { type: String, unique: true, sparse: true },

    // Only the SHA-256 hash of these tokens is stored. select: false keeps
    // them out of normal queries and API responses.
    emailVerificationToken: { type: String, select: false },
    emailVerificationExpiresAt: { type: Date, select: false },
    passwordResetToken: { type: String, select: false },
    passwordResetExpiresAt: { type: Date, select: false },
  },
  {
    timestamps: true,
  }
)

userSchema.index({ role: 1, isActive: 1 })
userSchema.index({ createdAt: -1 })
userSchema.index({ emailVerificationToken: 1 }, { sparse: true })
userSchema.index({ passwordResetToken: 1 }, { sparse: true })

export const User = mongoose.model('User', userSchema)
export default User
