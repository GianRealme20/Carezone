import { api } from '../api'
import { ErrorBanner, PageHeader } from '../components/ui'
import { useResource } from '../hooks'
import { ROLE_LABELS } from '../roles'

export default function RescuersPage() {
  const { data, loading, error } = useResource(async () => {
    const response = await api.rescuers()
    return response.rescuers
  }, [])

  const rescuers = data ?? []

  return (
    <div className="stack-lg">
      <PageHeader
        title="Rescue team"
        subtitle="Active staff and rescuers who can be assigned to stray reports."
      />
      <ErrorBanner message={error} />
      {loading ? <p className="muted">Loading the rescue team…</p> : null}
      {!loading && rescuers.length === 0 ? (
        <div className="card empty-state">
          <span aria-hidden="true">🚑</span>
          <h2>No rescuers yet</h2>
          <p className="muted">An administrator can create rescuer accounts from Users &amp; roles.</p>
        </div>
      ) : (
        <section className="card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Email</th>
                  <th>Contact</th>
                </tr>
              </thead>
              <tbody>
                {rescuers.map((rescuer) => (
                  <tr key={rescuer._id}>
                    <td>{rescuer.fullName}</td>
                    <td>
                      <span className={`role-badge role-${rescuer.role}`}>
                        {ROLE_LABELS[rescuer.role] ?? rescuer.role}
                      </span>
                    </td>
                    <td>{rescuer.email}</td>
                    <td>{rescuer.phoneNumber ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
