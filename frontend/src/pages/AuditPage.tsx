import { Fragment, useState } from 'react'
import { api, refLabel } from '../api'
import {
  EmptyState,
  ErrorBanner,
  formatDateTime,
  label,
  PageHeader,
} from '../components/ui'
import { useResource } from '../hooks'

const ENTITIES = [
  'report',
  'animal',
  'adoption',
  'donation',
  'foster',
  'medical_record',
  'user',
  'municipality',
  'barangay',
  'message',
]

const ACTIONS = [
  'create',
  'update',
  'delete',
  'publish',
  'assign',
  'rescue',
  'verify',
  'reject',
  'close',
  'approve',
  'schedule',
  'complete',
  'finalize',
  'acknowledge',
  'record_payment',
  'issue_receipt',
  'vaccinate',
  'message',
]

function changesText(changes?: Record<string, unknown>) {
  if (!changes) return ''
  return Object.entries(changes)
    .map(([key, value]) => {
      const entry = value as { from?: unknown; to?: unknown }
      if (entry && typeof entry === 'object' && 'to' in entry) {
        return `${key}: ${String(entry.from ?? '—')} → ${String(entry.to ?? '—')}`
      }
      return `${key}: ${String(value)}`
    })
    .join(' · ')
}

export default function AuditPage() {
  const [entity, setEntity] = useState('')
  const [action, setAction] = useState('')
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState<string | null>(null)

  const { data, loading, error } = useResource(
    () =>
      api.auditLogs({
        entity: entity || undefined,
        action: action || undefined,
        search: search.trim() || undefined,
        limit: 100,
      }),
    [entity, action, search]
  )

  const logs = data?.logs ?? []

  return (
    <div className="stack-lg">
      <PageHeader
        title="Audit trail"
        subtitle="Append-only record of every important change: who did what, when and from where."
      />

      <section className="card filters filters-three">
        <label className="field">
          <span>Entity</span>
          <select value={entity} onChange={(event) => setEntity(event.target.value)}>
            <option value="">All entities</option>
            {ENTITIES.map((option) => (
              <option key={option} value={option}>
                {label(option)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Action</span>
          <select value={action} onChange={(event) => setAction(event.target.value)}>
            <option value="">All actions</option>
            {ACTIONS.map((option) => (
              <option key={option} value={option}>
                {label(option)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Search</span>
          <input
            type="search"
            placeholder="Summary or record id"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
      </section>

      <ErrorBanner message={error} />

      {loading ? (
        <p className="muted">Loading audit trail…</p>
      ) : logs.length === 0 ? (
        <EmptyState
          icon="🧾"
          title="No audit records"
          message="Actions recorded in the system will appear here."
        />
      ) : (
        <section className="card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Who</th>
                  <th>Action</th>
                  <th>Entity</th>
                  <th>Summary</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => {
                  const isOpen = expanded === log._id
                  const details = changesText(log.changes)
                  return (
                    <Fragment key={log._id}>
                      <tr key={log._id}>
                        <td>{formatDateTime(log.createdAt)}</td>
                        <td>
                          {refLabel(log.actorId)}
                          {log.actorRole ? (
                            <span className="muted small"> · {label(log.actorRole)}</span>
                          ) : null}
                        </td>
                        <td>
                          <span className="pill status-assigned">{label(log.action)}</span>
                        </td>
                        <td>{label(log.entity)}</td>
                        <td>{log.summary}</td>
                        <td>
                          {details || log.metadata ? (
                            <button
                              className="link-btn"
                              onClick={() => setExpanded(isOpen ? null : log._id)}
                            >
                              {isOpen ? 'Hide' : 'Details'}
                            </button>
                          ) : null}
                        </td>
                      </tr>
                      {isOpen ? (
                        <tr key={`${log._id}-details`} className="audit-details-row">
                          <td colSpan={6}>
                            {details ? <p className="small">{details}</p> : null}
                            {log.metadata ? (
                              <pre className="audit-json">
                                {JSON.stringify(log.metadata, null, 2)}
                              </pre>
                            ) : null}
                            {log.entityId ? (
                              <p className="muted small">Record id: {log.entityId}</p>
                            ) : null}
                            {log.ip ? <p className="muted small">IP: {log.ip}</p> : null}
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
