import mongoose from 'mongoose'

const messageSchema = new mongoose.Schema(
  {
    threadType: { type: String, enum: ['report', 'adoption'], required: true },
    threadId: { type: mongoose.Schema.Types.ObjectId, required: true },
    threadKey: { type: String, required: true },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    body: { type: String, required: true, maxlength: 4000 },
    attachments: [{ type: String }],
    readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  {
    timestamps: true,
  }
)

messageSchema.index({ threadKey: 1, createdAt: 1 })
messageSchema.index({ senderId: 1, createdAt: -1 })

export const Message = mongoose.model('Message', messageSchema)
export default Message
