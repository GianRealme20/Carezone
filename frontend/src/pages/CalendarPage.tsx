import { useState } from 'react'
import { api } from '../api'
import {
  EmptyState,
  ErrorBanner,
  formatDate,
  formatDateTime,
  label,
  PageHeader,
} from '../components/ui'
import { useResource } from '../hooks'
import type { View } from '../roles'
import type { Adoption, Animal } from '../types'

interface CalendarPageProps {
  onNavigate: (view: View, id?: string) => void
}

function animalLabel(animal: Animal | string | undefined) {
  if (!animal || typeof animal === 'string') return 'Animal'
  return animal.name ?? `${label(animal.type)} in care`
}

function adopterLabel(adoption: Adoption) {
  if (typeof adoption.adopterId === 'string') return 'Adopter'
  return adoption.adopterId.fullName
}

function isoDate(value: Date) {
  return value.toISOString().slice(0, 10)
}

export default function CalendarPage({ onNavigate }: CalendarPageProps) {
  const today = new Date()
  const [from, setFrom] = useState(isoDate(new Date(today.getFullYear(), today.getMonth(), 1)))
  const [to, setTo] = useState(isoDate(new Date(today.getFullYear(), today.getMonth() + 2, 0)))

  const { data, loading, error } = useResource(
    () => api.calendar(from ? `${from}T00:00:00` : undefined, to ? `${to}T23:59:59` : undefined),
    [from, to]
  )

  const visits = data?.visits ?? []
  const followUps = data?.followUps ?? []
  const vaccinations = data?.vaccinations ?? []
  const now = Date.now()

  return (
    <div className="stack-lg">
      <PageHeader
        title="Operations calendar"
        subtitle="Home visits, post-adoption follow-ups and vaccination reminders in one view."
      />

      <section className="card filters filters-three">
        <label className="field">
          <span>From</span>
          <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
        </label>
        <label className="field">
          <span>To</span>
          <input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
        </label>
        <p className="muted small calendar-hint">
          {visits.length} visits · {followUps.length} follow-ups · {vaccinations.length} vaccinations
        </p>
      </section>

      <ErrorBanner message={error} />

      {loading ? (
        <p className="muted">Loading calendar…</p>
      ) : (
        <div className="calendar-grid">
          <section className="card">
            <div className="section-head">
              <h2>Home visits</h2>
              <span className="pill status-assigned">{visits.length}</span>
            </div>
            {visits.length === 0 ? (
              <p className="muted small">No home visits in this range.</p>
            ) : (
              <ul className="event-list">
                {visits.map((adoption) => (
                  <li key={adoption._id}>
                    <div>
                      <strong>{adopterLabel(adoption)}</strong>
                      <p className="muted small">
                        {animalLabel(adoption.animalId)} ·{' '}
                        {adoption.homeVisitDate ? formatDateTime(adoption.homeVisitDate) : 'Date not set'}
                      </p>
                    </div>
                    <button className="link-btn" onClick={() => onNavigate('adoptions', adoption._id)}>
                      Open
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card">
            <div className="section-head">
              <h2>Follow-ups</h2>
              <span className="pill status-home_visit_completed">{followUps.length}</span>
            </div>
            {followUps.length === 0 ? (
              <p className="muted small">No follow-ups scheduled in this range.</p>
            ) : (
              <ul className="event-list">
                {followUps.map((adoption) => (
                  <li key={adoption._id}>
                    <div>
                      <strong>{adopterLabel(adoption)}</strong>
                      <p className="muted small">
                        {animalLabel(adoption.animalId)} ·{' '}
                        {adoption.followUpDate ? formatDate(adoption.followUpDate) : 'Date not set'}
                      </p>
                      {adoption.followUpNotes ? (
                        <p className="muted small">{adoption.followUpNotes}</p>
                      ) : null}
                    </div>
                    <button className="link-btn" onClick={() => onNavigate('adoptions', adoption._id)}>
                      Open
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card calendar-wide">
            <div className="section-head">
              <h2>Vaccination reminders</h2>
              <span className="pill status-pending">{vaccinations.length}</span>
            </div>
            {vaccinations.length === 0 ? (
              <p className="muted small">No vaccinations due in this range. Great work!</p>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Animal</th>
                      <th>Barangay</th>
                      <th>Due</th>
                      <th>When</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {vaccinations.map((animal) => {
                      const due = animal.vaccinationDueDate
                        ? new Date(animal.vaccinationDueDate).getTime()
                        : null
                      const overdue = due !== null && due < now
                      return (
                        <tr key={animal._id}>
                          <td>{animalLabel(animal)}</td>
                          <td>
                            {typeof animal.barangayId === 'object' ? animal.barangayId.name : '—'}
                          </td>
                          <td>{formatDate(animal.vaccinationDueDate)}</td>
                          <td>
                            <span className={`pill ${overdue ? 'status-rejected' : 'status-pending'}`}>
                              {overdue ? 'Overdue' : 'Upcoming'}
                            </span>
                          </td>
                          <td>
                            <button className="link-btn" onClick={() => onNavigate('animals', animal._id)}>
                              Open
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {visits.length + followUps.length + vaccinations.length === 0 ? (
            <EmptyState
              icon="🗓️"
              title="Nothing scheduled"
              message="When visits, follow-ups or vaccinations are due they will appear here."
            />
          ) : null}
        </div>
      )}
    </div>
  )
}
