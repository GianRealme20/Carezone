import type { HttpContext } from '@adonisjs/core/http'
import logger from '@adonisjs/core/services/logger'
import AuditLog from '../models/audit_log.js'
import { currentUserId, currentUserRole } from './auth.js'

export type AuditEntity =
  | 'report'
  | 'animal'
  | 'adoption'
  | 'donation'
  | 'foster'
  | 'medical_record'
  | 'user'
  | 'municipality'
  | 'barangay'
  | 'message'

export type AuditAction =
  | 'create'
  | 'update'
  | 'delete'
  | 'publish'
  | 'assign'
  | 'rescue'
  | 'verify'
  | 'reject'
  | 'close'
  | 'approve'
  | 'schedule'
  | 'complete'
  | 'finalize'
  | 'acknowledge'
  | 'record_payment'
  | 'issue_receipt'
  | 'vaccinate'
  | 'message'

interface AuditInput {
  entity: AuditEntity
  action: AuditAction
  entityId?: unknown
  summary: string
  changes?: Record<string, unknown>
  metadata?: Record<string, unknown>
}

function clean(value: unknown): unknown {
  if (value === undefined) return undefined
  if (value === null) return null
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'object') {
    const plain =
      typeof (value as any).toObject === 'function'
        ? (value as any).toObject()
        : Array.isArray(value)
          ? value
          : { ...(value as Record<string, unknown>) }
    if (Array.isArray(plain)) return plain.map(clean)
    const result: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(plain)) {
      if (['__v', 'password', 'googleId'].includes(key)) continue
      result[key] = clean(item)
    }
    return result
  }
  return value
}

function requestIp(ctx: HttpContext) {
  try {
    return ctx.request.ip()
  } catch {
    return undefined
  }
}

/**
 * Append-only audit trail. Logging must never break the business action, so
 * failures are reported to the server log and swallowed.
 */
export async function recordAudit(ctx: HttpContext, input: AuditInput) {
  try {
    await AuditLog.create({
      actorId: currentUserId(ctx),
      actorRole: currentUserRole(ctx),
      action: input.action,
      entity: input.entity,
      entityId: input.entityId ? String(input.entityId) : undefined,
      summary: input.summary,
      changes: clean(input.changes),
      metadata: clean(input.metadata),
      ip: requestIp(ctx),
    })
  } catch (error) {
    logger.warn({ err: error, action: input.action, entity: input.entity }, 'Could not write audit log')
  }
}

/** Returns only the fields that changed, for compact audit snapshots. */
export function changedFields(
  before: Record<string, any> | null | undefined,
  after: Record<string, any> | null | undefined
) {
  const changes: Record<string, { from: unknown; to: unknown }> = {}
  if (!before || !after) return changes

  const keys = new Set([...Object.keys(before), ...Object.keys(after)])
  for (const key of keys) {
    if (['updatedAt', '__v', 'password'].includes(key)) continue
    const from = before[key]
    const to = after[key]
    if (JSON.stringify(clean(from)) !== JSON.stringify(clean(to))) {
      changes[key] = { from: clean(from), to: clean(to) }
    }
  }
  return changes
}
