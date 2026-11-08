import mongoose from 'mongoose'

const medicalRecordSchema = new mongoose.Schema(
  {
    animalId: { type: mongoose.Schema.Types.ObjectId, ref: 'Animal', required: true },
    veterinarian: { type: String },
    diagnosis: { type: String },
    treatment: { type: String },
    medications: [{ type: String }],
    vaccinationDate: { type: Date },
    vaccinationType: { type: String },
    spayNeuterDate: { type: Date },
    notes: { type: String },
    cost: { type: Number },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  {
    timestamps: true,
  }
)

medicalRecordSchema.index({ animalId: 1, createdAt: -1 })

export const MedicalRecord = mongoose.model('MedicalRecord', medicalRecordSchema)
export default MedicalRecord
