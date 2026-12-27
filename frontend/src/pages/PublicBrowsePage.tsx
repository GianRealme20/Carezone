import { useState } from 'react'
import { api } from '../api'
import { EmptyState, ErrorBanner, PageHeader } from '../components/ui'
import { useResource } from '../hooks'
import type { Animal, PublicStats } from '../types'

interface PublicBrowsePageProps {
  signedIn: boolean
  onSignIn: () => void
  onAdopt: (animalId: string) => Promise<void> | void
}

function animalTitle(animal: Animal) {
  return animal.name?.trim() || (animal.type === 'cat' ? 'Unnamed cat' : 'Unnamed dog')
}

/**
 * Signed-out adoption browsing. It only calls the public `/animals` and
 * `/barangays` endpoints, so visitors can meet the pets before creating an
 * account. Any adoption action leads to sign-in.
 */
export default function PublicBrowsePage({ signedIn, onSignIn, onAdopt }: PublicBrowsePageProps) {
  const [type, setType] = useState('')
  const [search, setSearch] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const {
    data,
    loading,
    error: loadError,
  } = useResource(async () => {
    const response = await api.animals({
      status: 'available_for_adoption',
      type: type || undefined,
      search: search.trim() || undefined,
      limit: 100,
    })
    return response.animals
  }, [type, search])
  const { data: stats } = useResource<PublicStats>(async () => (await api.publicStats()).stats, [])

  const animals = data ?? []

  async function adopt(animal: Animal) {
    if (!signedIn) {
      onSignIn()
      return
    }
    setBusyId(animal._id)
    setError(null)
    try {
      await onAdopt(animal._id)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not start the adoption. Please try again.'
      )
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="public-browse">
      <header className="public-browse-head">
        <div className="brand">
          <span className="brand-logo" aria-hidden="true">
            🐾
          </span>
          <div className="brand-text">
            <strong>Carezone</strong>
            <span>Adoption Center</span>
          </div>
        </div>
        <button className="btn btn-primary" onClick={onSignIn}>
          Sign in to adopt
        </button>
      </header>

      <main className="public-browse-main stack-lg">
        <PageHeader
          title="Meet your new companion"
          subtitle="These rescued cats and dogs are healthy, vaccinated where possible, and waiting for a loving home."
        />

        {stats ? (
          <section className="stat-grid" aria-label="Carezone impact">
            <article className="stat-card tone-green">
              <span className="stat-value">{stats.availableAnimals}</span>
              <span className="stat-label">Pets available now</span>
            </article>
            <article className="stat-card tone-teal">
              <span className="stat-value">{stats.adoptedAnimals}</span>
              <span className="stat-label">Happy adoptions</span>
            </article>
            <article className="stat-card tone-blue">
              <span className="stat-value">{stats.animalsInCare}</span>
              <span className="stat-label">Animals in care</span>
            </article>
            <article className="stat-card tone-amber">
              <span className="stat-value">{stats.totalReportsResolved}</span>
              <span className="stat-label">Stray reports resolved</span>
            </article>
          </section>
        ) : null}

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
        </section>

        <ErrorBanner message={error ?? loadError} />

        {loading ? (
          <p className="muted">Loading pets…</p>
        ) : animals.length === 0 ? (
          <EmptyState
            icon="🐾"
            title="No pets available right now"
            message="Check back soon — new rescues are published regularly."
          />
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
                  </div>
                  <p className="muted small">
                    {[animal.breed, animal.age, animal.gender, animal.color]
                      .filter((value) => value && value !== 'unknown')
                      .join(' · ') || 'No details recorded'}
                  </p>
                  {animal.description ? <p className="animal-desc">{animal.description}</p> : null}
                  <p className="animal-location">
                    📍{' '}
                    {animal.location ||
                      (typeof animal.barangayId === 'object' ? animal.barangayId.name : null) ||
                      'Location not recorded'}
                  </p>
                  <div className="card-actions">
                    <button
                      className="btn btn-primary btn-small"
                      disabled={busyId === animal._id}
                      onClick={() => adopt(animal)}
                    >
                      {signedIn ? 'Adopt me' : 'Sign in to adopt'}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </section>
        )}
      </main>
    </div>
  )
}
