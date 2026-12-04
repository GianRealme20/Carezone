import { api } from '../api'
import { ErrorBanner, PageHeader } from '../components/ui'
import { useResource } from '../hooks'

export default function DistrictsPage() {
  const { data, loading, error } = useResource(async () => {
    const [stats, barangays] = await Promise.all([api.districtStats(), api.barangays()])
    return { rows: stats.byDistrict, barangays: barangays.barangays }
  }, [])

  const rows = data?.rows ?? []
  const barangays = data?.barangays ?? []
  const max = Math.max(1, ...rows.map((row) => row.reports))

  return (
    <div className="stack-lg">
      <PageHeader
        title="District insights"
        subtitle="Where stray reports are coming from, to help focus rescue and prevention work."
      />

      <ErrorBanner message={error} />
      {loading ? <p className="muted">Loading district data…</p> : null}

      {!loading && (
        <div className="stat-grid">
          <div className="stat-card tone-teal">
            <span className="stat-value">{rows.length}</span>
            <span className="stat-label">Districts with reports</span>
          </div>
          <div className="stat-card tone-blue">
            <span className="stat-value">{barangays.length}</span>
            <span className="stat-label">Barangays in the system</span>
          </div>
          <div className="stat-card tone-amber">
            <span className="stat-value">{rows.reduce((sum, row) => sum + row.reports, 0)}</span>
            <span className="stat-label">Total reports counted</span>
          </div>
        </div>
      )}

      {!loading && rows.length > 0 ? (
        <section className="card">
          <h2>Reports per district</h2>
          <div className="district-bars">
            {rows.map((row) => (
              <div className="district-bar" key={row._id ?? 'unassigned'}>
                <span>{row._id ?? 'Unassigned'}</span>
                <div className="district-bar-track">
                  <div className="district-bar-fill" style={{ width: `${(row.reports / max) * 100}%` }} />
                </div>
                <strong>{row.reports}</strong>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {!loading && barangays.length > 0 ? (
        <section className="card">
          <h2>Barangays by district</h2>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>District</th>
                  <th>Barangay</th>
                </tr>
              </thead>
              <tbody>
                {barangays.map((barangay) => (
                  <tr key={barangay._id}>
                    <td>{barangay.district ?? '—'}</td>
                    <td>{barangay.name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  )
}
