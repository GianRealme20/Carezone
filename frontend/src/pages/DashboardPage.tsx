import { useEffect, useState } from 'react'
import { api, ApiError } from '../api'
import type { DashboardResponse, Report } from '../types'

interface DashboardPageProps {
  onSessionExpired: () => void
}

const REPORT_STATUS_LABELS: Record<string, string> = {
  pending: 'Pending',
  assigned: 'Assigned',
  rescued: 'Rescued',
  closed: 'Closed',
  rejected: 'Rejected',
}

const peso = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  maximumFractionDigits: 0,
})

function formatDate(value?: string) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function barangayName(report: Report) {
  if (!report.barangayId || typeof report.barangayId === 'string') return '—'
  return report.barangayId.name ?? '—'
}

export default function DashboardPage({ onSessionExpired }: DashboardPageProps) {
  const [data, setData] = useState<DashboardResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false

    api
      .dashboard()
      .then((response) => {
        if (!cancelled) setData(response)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        if (err instanceof ApiError && err.status === 401) {
          onSessionExpired()
          return
        }
        setError(err instanceof ApiError ? err.message : 'Could not load the dashboard.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [onSessionExpired])

  if (loading) {
    return <p className="muted">Loading dashboard…</p>
  }

  if (error) {
    return (
      <div className="card">
        <h2>Dashboard unavailable</h2>
        <p className="alert">{error}</p>
      </div>
    )
  }

  if (!data) return null

  const { stats, recentReports } = data

  const cards = [
    { label: 'Animals registered', value: stats.totalAnimals.toString(), tone: 'teal' },
    { label: 'Available for adoption', value: stats.availableAnimals.toString(), tone: 'green' },
    { label: 'Adopted', value: stats.adoptedAnimals.toString(), tone: 'blue' },
    { label: 'Pending reports', value: stats.pendingReports.toString(), tone: 'amber' },
    { label: 'Reports this month', value: stats.totalReports.toString(), tone: 'slate' },
    { label: 'Active adoptions', value: stats.activeAdoptions.toString(), tone: 'green' },
    { label: 'Active fosters', value: stats.activeFosters.toString(), tone: 'blue' },
    { label: 'Donations received', value: peso.format(stats.totalDonations), tone: 'teal' },
  ]

  return (
    <div className="stack-lg">
      <header className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">Snapshot of animals, reports, and adoptions.</p>
        </div>
        <div className="type-chips">
          <span className="type-chip">🐱 {stats.cats} cats</span>
          <span className="type-chip">🐶 {stats.dogs} dogs</span>
          <span className="type-chip">{stats.totalUsers} active users</span>
        </div>
      </header>

      <section className="stat-grid">
        {cards.map((card) => (
          <article key={card.label} className={`stat-card tone-${card.tone}`}>
            <span className="stat-value">{card.value}</span>
            <span className="stat-label">{card.label}</span>
          </article>
        ))}
      </section>

      <section className="card">
        <h2>Recent reports</h2>
        {recentReports.length === 0 ? (
          <p className="muted">No reports yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Animal</th>
                  <th>Location</th>
                  <th>Barangay</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Reported</th>
                </tr>
              </thead>
              <tbody>
                {recentReports.map((report) => (
                  <tr key={report._id}>
                    <td className="capitalize">{report.animalType}</td>
                    <td>{report.location ?? '—'}</td>
                    <td>{barangayName(report)}</td>
                    <td>
                      <span className={`pill priority-${report.priority ?? 'medium'}`}>
                        {report.priority ?? 'medium'}
                      </span>
                    </td>
                    <td>
                      <span className={`pill status-${report.status}`}>
                        {REPORT_STATUS_LABELS[report.status] ?? report.status}
                      </span>
                    </td>
                    <td>{formatDate(report.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
