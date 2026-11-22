import { useEffect, useState } from 'react'
import { api, ApiError } from '../api'
import type { Animal, AnimalStatus } from '../types'

const STATUS_OPTIONS: { value: AnimalStatus; label: string }[] = [
  { value: 'reported', label: 'Reported' },
  { value: 'rescued', label: 'Rescued' },
  { value: 'under_care', label: 'Under care' },
  { value: 'available_for_adoption', label: 'Available for adoption' },
  { value: 'adopted', label: 'Adopted' },
  { value: 'fostered', label: 'Fostered' },
  { value: 'deceased', label: 'Deceased' },
]

const STATUS_LABELS: Record<string, string> = Object.fromEntries(
  STATUS_OPTIONS.map((option) => [option.value, option.label])
)

function animalTitle(animal: Animal) {
  return animal.name?.trim() || (animal.type === 'cat' ? 'Unnamed cat' : 'Unnamed dog')
}

export default function AnimalsPage() {
  const [animals, setAnimals] = useState<Animal[]>([])
  const [type, setType] = useState('')
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Debounce the free-text search so typing does not hammer the API.
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)

    const timer = window.setTimeout(() => {
      api
        .animals({ type: type || undefined, status: status || undefined, search: search.trim() || undefined })
        .then((response) => {
          if (!cancelled) setAnimals(response.animals)
        })
        .catch((err: unknown) => {
          if (!cancelled) {
            setError(err instanceof ApiError ? err.message : 'Could not load animals.')
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false)
        })
    }, 250)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [type, status, search])

  return (
    <div className="stack-lg">
      <header className="page-head">
        <div>
          <h1>Animals</h1>
          <p className="muted">Cats and dogs in the Carezone system.</p>
        </div>
      </header>

      <section className="card filters">
        <label className="field">
          <span>Search by name</span>
          <input
            type="search"
            placeholder="e.g. Mingming"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>

        <label className="field">
          <span>Type</span>
          <select value={type} onChange={(event) => setType(event.target.value)}>
            <option value="">All animals</option>
            <option value="cat">Cats</option>
            <option value="dog">Dogs</option>
          </select>
        </label>

        <label className="field">
          <span>Status</span>
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">Any status</option>
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </section>

      {error ? <p className="alert">{error}</p> : null}

      {loading ? (
        <p className="muted">Loading animals…</p>
      ) : animals.length === 0 ? (
        <div className="card empty-state">
          <span aria-hidden="true">🐾</span>
          <h2>No animals found</h2>
          <p className="muted">Try a different search term or clear the filters.</p>
        </div>
      ) : (
        <section className="animal-grid">
          {animals.map((animal) => (
            <article key={animal._id} className="animal-card">
              <div className="animal-media">
                {animal.images?.[0] ? (
                  <img src={animal.images[0]} alt={animalTitle(animal)} loading="lazy" />
                ) : (
                  <span className="animal-placeholder" aria-hidden="true">
                    {animal.type === 'cat' ? '🐱' : '🐶'}
                  </span>
                )}
              </div>
              <div className="animal-body">
                <div className="animal-head">
                  <h2>{animalTitle(animal)}</h2>
                  <span className={`pill status-${animal.status}`}>
                    {STATUS_LABELS[animal.status] ?? animal.status}
                  </span>
                </div>
                <p className="muted small">
                  {[
                    animal.breed,
                    animal.age,
                    animal.gender && animal.gender !== 'unknown' ? animal.gender : null,
                    animal.color,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'No details recorded'}
                </p>
                {animal.description ? <p className="animal-desc">{animal.description}</p> : null}
                <p className="animal-location">
                  📍 {animal.location || animal.barangayId?.name || 'Location not recorded'}
                </p>
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  )
}
