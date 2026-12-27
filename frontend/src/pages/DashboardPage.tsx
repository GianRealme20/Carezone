import { api } from '../api'
import { useResource } from '../hooks'
import { isRescueTeam, isStaff, type View } from '../roles'
import type {
  Adoption,
  DashboardResponse,
  DistrictStat,
  Donation,
  Report,
  Role,
  SystemStatus,
} from '../types'
import {
  EmptyState,
  ErrorBanner,
  formatDate,
  label,
  money,
  PageHeader,
  StatusPill,
} from '../components/ui'

interface DashboardPageProps {
  role: Role
  onNavigate: (view: View, id?: string) => void
}

interface DashboardData {
  dashboard: DashboardResponse
  myAdoptions: Adoption[]
  assignedReports: Report[]
  pendingAdoptions: Adoption[]
  pendingDonations: Donation[]
  districts: DistrictStat[]
  system: SystemStatus | null
}

const ROLE_GREETINGS: Record<Role, { title: string; subtitle: string }> = {
  admin: { title: 'Administrator overview', subtitle: 'Everything happening across Carezone.' },
  staff: { title: 'Staff workspace', subtitle: 'Your rescue, adoption and donation queue.' },
  rescuer: {
    title: 'Rescuer workspace',
    subtitle: 'Reports waiting for rescue and your assignments.',
  },
  barangay_official: {
    title: 'Barangay overview',
    subtitle: 'Stray reports and district activity in your area.',
  },
  adopter: {
    title: 'Welcome to Carezone',
    subtitle: 'Find a companion and follow your applications.',
  },
  public: { title: 'Welcome to Carezone', subtitle: 'Explore animals available for adoption.' },
}

export default function DashboardPage({ role, onNavigate }: DashboardPageProps) {
  const { data, loading, error } = useResource<DashboardData>(async () => {
    const [
      dashboard,
      myAdoptions,
      assignedReports,
      pendingAdoptions,
      pendingDonations,
      districts,
      system,
    ] = await Promise.all([
      api.dashboard(),
      api.adoptions({ mine: true }),
      api.reports({ mine: true }),
      isStaff(role) ? api.adoptions({ status: 'application_submitted' }) : Promise.resolve(null),
      isStaff(role) ? api.donations({ status: 'pending' }) : Promise.resolve(null),
      isRescueTeam(role) ? api.districtStats() : Promise.resolve(null),
      role === 'admin'
        ? api
            .systemStatus()
            .then((r) => r.system)
            .catch(() => null)
        : Promise.resolve(null),
    ])
    return {
      dashboard,
      myAdoptions: myAdoptions.adoptions,
      assignedReports: assignedReports.reports,
      pendingAdoptions: pendingAdoptions?.adoptions ?? [],
      pendingDonations: pendingDonations?.donations ?? [],
      districts: districts?.byDistrict ?? [],
      system,
    }
  }, [role])

  if (loading) return <p className="muted">Loading your workspace…</p>
  if (error) {
    return (
      <div className="stack-lg">
        <PageHeader title="Dashboard" />
        <ErrorBanner message={error} />
      </div>
    )
  }
  if (!data) return null

  const { stats, recentReports } = data.dashboard
  const greeting = ROLE_GREETINGS[role] ?? ROLE_GREETINGS.public

  const cards: { label: string; value: string; tone: string; view?: View }[] = []
  if (role === 'adopter' || role === 'public') {
    cards.push(
      {
        label: 'Pets available',
        value: String(stats.availableAnimals),
        tone: 'green',
        view: 'animals',
      },
      {
        label: 'My applications',
        value: String(data.myAdoptions.length),
        tone: 'teal',
        view: 'adoptions',
      },
      {
        label: 'My reports',
        value: String(data.assignedReports.length),
        tone: 'amber',
        view: 'reports',
      },
      { label: 'Adopted through Carezone', value: String(stats.adoptedAnimals), tone: 'blue' }
    )
  } else if (role === 'rescuer') {
    cards.push(
      {
        label: 'Pending reports',
        value: String(stats.pendingReports),
        tone: 'amber',
        view: 'reports',
      },
      {
        label: 'Assigned / reported by me',
        value: String(data.assignedReports.length),
        tone: 'teal',
        view: 'reports',
      },
      {
        label: 'Animals rescued',
        value: String(stats.totalAnimals),
        tone: 'blue',
        view: 'animals',
      },
      {
        label: 'Ready for adoption',
        value: String(stats.availableAnimals),
        tone: 'green',
        view: 'animals',
      }
    )
  } else if (role === 'barangay_official') {
    cards.push(
      {
        label: 'Reports in city',
        value: String(stats.totalReports),
        tone: 'teal',
        view: 'reports',
      },
      {
        label: 'Awaiting rescue',
        value: String(stats.pendingReports),
        tone: 'amber',
        view: 'reports',
      },
      {
        label: 'Districts covered',
        value: String(data.districts.length),
        tone: 'blue',
        view: 'districts',
      },
      {
        label: 'Animals in care',
        value: String(stats.totalAnimals),
        tone: 'green',
        view: 'animals',
      }
    )
  } else {
    cards.push(
      {
        label: 'Animals registered',
        value: String(stats.totalAnimals),
        tone: 'teal',
        view: 'animals',
      },
      {
        label: 'Available for adoption',
        value: String(stats.availableAnimals),
        tone: 'green',
        view: 'animals',
      },
      {
        label: 'Pending reports',
        value: String(stats.pendingReports),
        tone: 'amber',
        view: 'reports',
      },
      {
        label: 'Applications to review',
        value: String(data.pendingAdoptions.length),
        tone: 'amber',
        view: 'adoptions',
      },
      {
        label: 'Donations to verify',
        value: String(data.pendingDonations.length),
        tone: 'blue',
        view: 'donations',
      },
      {
        label: 'Active fosters',
        value: String(stats.activeFosters),
        tone: 'blue',
        view: 'fosters',
      },
      { label: 'Adoptions completed', value: String(stats.adoptedAnimals), tone: 'green' },
      {
        label: 'Donations received',
        value: money(stats.totalDonations),
        tone: 'teal',
        view: 'donations',
      }
    )
  }

  const quickActions: { label: string; icon: string; view: View }[] =
    role === 'adopter' || role === 'public'
      ? [
          { label: 'Browse pets', icon: '🐾', view: 'animals' },
          { label: 'Report a stray', icon: '📍', view: 'reports' },
          { label: 'Messages', icon: '💬', view: 'messages' },
          { label: 'Make a donation', icon: '💛', view: 'donations' },
        ]
      : isStaff(role)
        ? [
            { label: 'Review applications', icon: '🏡', view: 'adoptions' },
            { label: 'Rescue queue', icon: '📍', view: 'reports' },
            { label: 'Operations calendar', icon: '🗓️', view: 'calendar' },
            { label: 'Verify donations', icon: '💛', view: 'donations' },
            { label: 'Messages', icon: '💬', view: 'messages' },
          ]
        : [
            { label: 'Open rescue queue', icon: '📍', view: 'reports' },
            { label: 'View animals', icon: '🐾', view: 'animals' },
            { label: 'Messages', icon: '💬', view: 'messages' },
            { label: 'District insights', icon: '📊', view: 'districts' },
          ]

  const needsAttention =
    isStaff(role) || isRescueTeam(role)
      ? recentReports.filter(
          (report) => report.status === 'pending' || report.status === 'assigned'
        )
      : []

  return (
    <div className="stack-lg">
      <PageHeader title={greeting.title} subtitle={greeting.subtitle} />

      <section className="quick-actions">
        {quickActions.map((action) => (
          <button
            type="button"
            className="quick-action"
            key={action.view + action.label}
            onClick={() => onNavigate(action.view)}
          >
            <span aria-hidden="true">{action.icon}</span>
            {action.label}
          </button>
        ))}
      </section>

      <section className="stat-grid">
        {cards.map((card) => (
          <button
            type="button"
            key={card.label}
            className={`stat-card tone-${card.tone}${card.view ? ' is-clickable' : ''}`}
            onClick={() => card.view && onNavigate(card.view)}
            disabled={!card.view}
          >
            <span className="stat-value">{card.value}</span>
            <span className="stat-label">{card.label}</span>
          </button>
        ))}
      </section>

      {role === 'admin' && data.system ? (
        <section className="card">
          <div className="section-head">
            <h2>System readiness</h2>
            <span className="muted small">Live checks for online operation</span>
          </div>
          <div className="table-wrap">
            <table className="table">
              <tbody>
                <tr>
                  <td>Database</td>
                  <td>
                    <StatusPill value={data.system.databaseConnected ? 'active' : 'inactive'} />
                  </td>
                </tr>
                <tr>
                  <td>Uploads storage</td>
                  <td>
                    {data.system.durableUploads ? (
                      <StatusPill value="verified" />
                    ) : (
                      <StatusPill value="pending" />
                    )}{' '}
                    <span className="muted small">
                      {data.system.storageDriver}
                      {!data.system.durableUploads ? ' (ephemeral on Render free tier)' : ''}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td>SMTP email</td>
                  <td>
                    {data.system.smtpConfigured ? (
                      <StatusPill value="active" />
                    ) : (
                      <StatusPill value="inactive" />
                    )}{' '}
                    <span className="muted small">
                      {data.system.smtpConfigured
                        ? 'configured'
                        : 'not configured — reset/verify links only appear in logs'}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td>Google sign-in</td>
                  <td>
                    <StatusPill value={data.system.googleConfigured ? 'active' : 'inactive'} />
                  </td>
                </tr>
                <tr>
                  <td>Email verification required</td>
                  <td>{data.system.requireEmailVerification ? 'Yes' : 'No (demo-friendly)'}</td>
                </tr>
                <tr>
                  <td>PayMongo</td>
                  <td>
                    {data.system.paymongoConfigured ? (
                      <StatusPill value="active" />
                    ) : (
                      <StatusPill value="inactive" />
                    )}
                  </td>
                </tr>
                <tr>
                  <td>Public URL</td>
                  <td className="muted small">{data.system.publicUrl ?? 'not set'}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {data.myAdoptions.length > 0 ? (
        <section className="card">
          <div className="section-head">
            <h2>My adoption applications</h2>
            <button className="btn btn-ghost" onClick={() => onNavigate('adoptions')}>
              See all
            </button>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Animal</th>
                  <th>Status</th>
                  <th>Submitted</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.myAdoptions.slice(0, 5).map((item) => (
                  <tr key={item._id}>
                    <td>
                      {item.animalId && typeof item.animalId === 'object'
                        ? (item.animalId.name ?? label(item.animalId.type))
                        : 'Animal'}
                    </td>
                    <td>
                      <StatusPill value={item.status} />
                    </td>
                    <td>{formatDate(item.createdAt)}</td>
                    <td>
                      <button
                        className="link-btn"
                        onClick={() => onNavigate('adoptions', item._id)}
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {needsAttention.length > 0 ? (
        <section className="card">
          <div className="section-head">
            <h2>Reports needing attention</h2>
            <button className="btn btn-ghost" onClick={() => onNavigate('reports')}>
              Open rescue queue
            </button>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Animal</th>
                  <th>Location</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {needsAttention.slice(0, 5).map((report) => (
                  <tr key={report._id}>
                    <td className="capitalize">{report.animalType}</td>
                    <td>{report.location}</td>
                    <td>
                      <span className={`pill priority-${report.priority ?? 'medium'}`}>
                        {label(report.priority)}
                      </span>
                    </td>
                    <td>
                      <StatusPill value={report.status} />
                    </td>
                    <td>
                      <button
                        className="link-btn"
                        onClick={() => onNavigate('reports', report._id)}
                      >
                        Action
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {isStaff(role) && data.pendingAdoptions.length > 0 ? (
        <section className="card">
          <div className="section-head">
            <h2>Applications waiting for review</h2>
            <button className="btn btn-ghost" onClick={() => onNavigate('adoptions')}>
              Review now
            </button>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Applicant</th>
                  <th>Animal</th>
                  <th>Submitted</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.pendingAdoptions.slice(0, 5).map((item) => (
                  <tr key={item._id}>
                    <td>
                      {typeof item.adopterId === 'object' ? item.adopterId.fullName : 'Applicant'}
                    </td>
                    <td>
                      {typeof item.animalId === 'object'
                        ? (item.animalId.name ?? label(item.animalId.type))
                        : 'Animal'}
                    </td>
                    <td>{formatDate(item.createdAt)}</td>
                    <td>
                      <button
                        className="link-btn"
                        onClick={() => onNavigate('adoptions', item._id)}
                      >
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {role === 'barangay_official' && data.districts.length > 0 ? (
        <section className="card">
          <h2>Reports by district</h2>
          <div className="district-bars">
            {data.districts.slice(0, 8).map((row) => (
              <div className="district-bar" key={row._id ?? 'unassigned'}>
                <span>{row._id ?? 'Unassigned'}</span>
                <div className="district-bar-track">
                  <div
                    className="district-bar-fill"
                    style={{
                      width: `${Math.max(8, (row.reports / Math.max(...data.districts.map((d) => d.reports))) * 100)}%`,
                    }}
                  />
                </div>
                <strong>{row.reports}</strong>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {recentReports.length === 0 ? (
        <EmptyState
          icon="📭"
          title="No reports yet"
          message="New stray reports will appear here."
        />
      ) : null}
    </div>
  )
}
