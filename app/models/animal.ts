import mongoose from 'mongoose'

const animalSchema = new mongoose.Schema(
  {
    name: { type: String },
    type: { type: String, enum: ['cat', 'dog'], required: true },
    breed: { type: String },
    age: { type: String },
    gender: { type: String, enum: ['male', 'female', 'unknown'] },
    color: { type: String },
    description: { type: String },
    status: {
      type: String,
      enum: [
        'reported',
        'rescued',
        'under_care',
        'available_for_adoption',
        'adopted',
        'fostered',
        'deceased',
      ],
      default: 'reported',
    },
    location: { type: String },
    barangayId: { type: mongoose.Schema.Types.ObjectId, ref: 'Barangay' },
    reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    rescuedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    images: [{ type: String }],
    rescueNotes: { type: String },
    rescueProofImages: [{ type: String }],
    isSpayedNeutered: { type: Boolean, default: false },
    isVaccinated: { type: Boolean, default: false },
    lastVaccinatedAt: { type: Date },
    vaccinationDueDate: { type: Date },
  },
  {
    timestamps: true,
  }
)

animalSchema.index({ status: 1, createdAt: -1 })
animalSchema.index({ type: 1, status: 1 })
animalSchema.index({ barangayId: 1 })
animalSchema.index({ vaccinationDueDate: 1 }, { sparse: true })

export const Animal = mongoose.model('Animal', animalSchema)
export default Animal
