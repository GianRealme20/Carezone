import type { HttpContext } from '@adonisjs/core/http'
import mongoose from 'mongoose'
import Message from '../models/message.js'
import Report from '../models/report.js'
import Adoption from '../models/adoption.js'
import User from '../models/user.js'
import { currentUserId, currentUserRole, isStaff } from '../helpers/auth.js'
import { recordAudit } from '../helpers/audit.js'
import notificationService from '../services/notification_service.js'

const THREAD_TYPES = ['report', 'adoption'] as const
type ThreadType = (typeof THREAD_TYPES)[number]

interface ThreadAccess {
  allowed: boolean
  label: string
  participants: string[]
}

function uniqueIds(ids: unknown[]) {
  return [...new Set(ids.filter(Boolean).map((id) => String(id)))]
}

async function staffIds() {
  const staff = await User.find({ role: { $in: ['admin', 'staff'] }, isActive: true }).select('_id')
  return staff.map((user) => user._id.toString())
}

async function accessForThread(
  ctx: HttpContext,
  type: string,
  id: string
): Promise<ThreadAccess> {
  const userId = currentUserId(ctx)
  const role = currentUserRole(ctx)
  if (!userId || !mongoose.isValidObjectId(id) || !THREAD_TYPES.includes(type as ThreadType)) {
    return { allowed: false, label: 'Conversation', participants: [] }
  }

  if (type === 'report') {
    const report = await Report.findById(id).populate('barangayId', 'name').select(
      'reporterId assignedTo barangayId animalType location'
    )
    if (!report) return { allowed: false, label: 'Conversation', participants: [] }

    const reporterId = (report.reporterId as any)?._id ?? report.reporterId
    const assignedId = (report.assignedTo as any)?._id ?? report.assignedTo
    const privileged = isStaff(ctx) || role === 'barangay_official'
    const allowed = privileged || [reporterId, assignedId].some((value) => value?.toString() === userId)
    if (!allowed) return { allowed: false, label: 'Conversation', participants: [] }

    return {
      allowed: true,
      label: `Stray ${report.animalType} · ${report.location}`,
      participants: uniqueIds([reporterId, assignedId, ...(await staffIds())]),
    }
  }

  const adoption = await Adoption.findById(id)
    .populate('adopterId', 'fullName')
    .populate('animalId', 'name type')
  if (!adoption) return { allowed: false, label: 'Conversation', participants: [] }

  const adopterId = (adoption.adopterId as any)?._id ?? adoption.adopterId
  const allowed = isStaff(ctx) || adopterId?.toString() === userId
  if (!allowed) return { allowed: false, label: 'Conversation', participants: [] }

  const animal: any = adoption.animalId
  return {
    allowed: true,
    label: `Adoption · ${animal?.name ?? (animal?.type === 'cat' ? 'Cat' : 'Dog')}`,
    participants: uniqueIds([adopterId, ...(await staffIds())]),
  }
}

function threadKey(type: string, id: string) {
  return `${type}:${id}`
}

export default class MessagesController {
  /**
   * Conversation inbox. Only threads the signed-in user can already see are
   * returned, with the latest message and unread count.
   */
  async index(ctx: HttpContext) {
    const userId = currentUserId(ctx)
    const role = currentUserRole(ctx)
    if (!userId) return ctx.response.unauthorized({ message: 'Not authenticated' })

    const reportQuery: any = {}
    if (!isStaff(ctx) && role !== 'barangay_official') {
      reportQuery.$or = [{ reporterId: userId }, { assignedTo: userId }]
    }

    const adoptionQuery: any = isStaff(ctx) ? {} : { adopterId: userId }
    const [reports, adoptions] = await Promise.all([
      Report.find(reportQuery)
        .select('animalType location reporterId assignedTo')
        .sort({ createdAt: -1 })
        .limit(100),
      Adoption.find(adoptionQuery)
        .populate('animalId', 'name type')
        .select('animalId adopterId')
        .sort({ createdAt: -1 })
        .limit(100),
    ])

    const threads = [
      ...reports.map((report) => ({
        type: 'report' as const,
        id: report._id.toString(),
        key: threadKey('report', report._id.toString()),
        label: `Stray ${report.animalType} · ${report.location}`,
        subtitle: 'Reporter, rescuer and staff',
      })),
      ...adoptions.map((adoption: any) => {
        const animal = adoption.animalId
        return {
          type: 'adoption' as const,
          id: adoption._id.toString(),
          key: threadKey('adoption', adoption._id.toString()),
          label: `Adoption · ${animal?.name ?? (animal?.type === 'cat' ? 'Cat' : 'Dog')}`,
          subtitle: 'Adopter and Carezone staff',
        }
      }),
    ]

    if (!threads.length) return ctx.response.ok({ threads: [] })

    const keys = threads.map((thread) => thread.key)
    const summaries = await Message.aggregate([
      { $match: { threadKey: { $in: keys } } },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: '$threadKey',
          lastMessage: { $first: '$$ROOT' },
          count: { $sum: 1 },
          unread: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $ne: ['$senderId', new mongoose.Types.ObjectId(userId)] },
                    { $not: { $in: [new mongoose.Types.ObjectId(userId), '$readBy'] } },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ])
    const byKey = new Map(summaries.map((summary) => [summary._id, summary]))

    const result = threads
      .map((thread) => {
        const summary = byKey.get(thread.key)
        return {
          ...thread,
          lastMessage: summary?.lastMessage
            ? {
                body: summary.lastMessage.body,
                senderId: summary.lastMessage.senderId,
                createdAt: summary.lastMessage.createdAt,
              }
            : null,
          messageCount: summary?.count ?? 0,
          unread: summary?.unread ?? 0,
        }
      })
      .sort((a, b) => {
        const aTime = a.lastMessage?.createdAt ? new Date(a.lastMessage.createdAt).getTime() : 0
        const bTime = b.lastMessage?.createdAt ? new Date(b.lastMessage.createdAt).getTime() : 0
        return bTime - aTime
      })

    return ctx.response.ok({ threads: result })
  }

  async show(ctx: HttpContext) {
    const { threadType, threadId } = ctx.params
    const access = await accessForThread(ctx, threadType, threadId)
    if (!access.allowed) {
      return ctx.response.forbidden({ message: 'You cannot open this conversation' })
    }

    const key = threadKey(threadType, threadId)
    const messages = await Message.find({ threadKey: key })
      .populate('senderId', 'fullName role avatar')
      .sort({ createdAt: 1 })
      .limit(500)

    const userId = currentUserId(ctx)
    if (userId) {
      await Message.updateMany(
        { threadKey: key, senderId: { $ne: userId }, readBy: { $ne: userId } },
        { $addToSet: { readBy: userId } }
      )
    }

    return ctx.response.ok({
      thread: { type: threadType, id: threadId, key, label: access.label },
      messages,
    })
  }

  async store(ctx: HttpContext) {
    const { threadType, threadId } = ctx.params
    const access = await accessForThread(ctx, threadType, threadId)
    if (!access.allowed) {
      return ctx.response.forbidden({ message: 'You cannot post in this conversation' })
    }

    const senderId = currentUserId(ctx)
    if (!senderId) {
      return ctx.response.unauthorized({ message: 'Not authenticated' })
    }

    const { body, attachments } = ctx.request.only(['body', 'attachments'])
    const text = String(body ?? '').trim()
    if (!text) {
      return ctx.response.badRequest({ message: 'Message body is required' })
    }
    if (text.length > 4000) {
      return ctx.response.badRequest({ message: 'Messages must be 4000 characters or fewer' })
    }

    const key = threadKey(threadType, threadId)
    const message = await Message.create({
      threadType,
      threadId,
      threadKey: key,
      senderId,
      body: text,
      attachments: Array.isArray(attachments) ? attachments.slice(0, 5).map(String) : [],
      readBy: [senderId],
    })

    await recordAudit(ctx, {
      entity: 'message',
      action: 'message',
      entityId: message._id,
      summary: `Message posted on ${threadType} ${threadId}`,
      metadata: { threadType, threadId },
    })

    const recipients = access.participants.filter((id) => id !== senderId)
    if (recipients.length) {
      await notificationService.notifyMany(
        recipients,
        'New Carezone message',
        text.length > 120 ? `${text.slice(0, 117)}…` : text,
        'message',
        `/messages/${threadType}:${threadId}`
      )
    }

    const populated = await Message.findById(message._id).populate(
      'senderId',
      'fullName role avatar'
    )
    return ctx.response.created({ message: populated })
  }
}
