import { type FormEvent, useEffect, useState } from 'react'
import { api, ApiError, refLabel } from '../api'
import {
  ErrorBanner,
  Field,
  formatDate,
  formatDateTime,
  label,
  money,
  Modal,
  PageHeader,
  StatusPill,
} from '../components/ui'
import { useResource } from '../hooks'
import { isStaff } from '../roles'
import type { Donation, DonationReceipt, Role } from '../types'

interface DonationsPageProps {
  role: Role
  focusId?: string
}

export default function DonationsPage({ role, focusId }: DonationsPageProps) {
  const [status, setStatus] = useState('')
  const [type, setType] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const { data, loading, error: loadError, reload } = useResource(
    async () => {
      const response = await api.donations({
        status: status || undefined,
        type: type || undefined,
      })
      return response.donations
    },
    [status, type]
  )

  useEffect(() => {
    if (focusId) setSelectedId(focusId)
  }, [focusId])

  const donations = data ?? []
  const selected = donations.find((donation) => donation._id === selectedId) ?? null

  async function runAction(action: () => Promise<unknown>, success: string) {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await action()
      setMessage(success)
      reload()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'The action could not be completed.')
    } finally {
      setBusy(false)
    }
  }

  async function checkout(donation: Donation) {
    setBusy(true)
    setError(null)
    try {
      const response = await api.paymongoCheckout({
        amount: donation.amount ?? 0,
        donationId: donation._id,
        description: donation.description ?? 'Carezone donation',
      })
      if (response.checkoutUrl) {
        window.location.href = response.checkoutUrl
      } else {
        setMessage('GCash is not configured. Record your proof of payment instead.')
        reload()
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start the GCash checkout.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack-lg">
      <PageHeader
        title={isStaff(role) ? 'Donations' : 'Support Carezone'}
        subtitle={
          isStaff(role)
            ? 'Review donations, verify proof of payment and follow donor records.'
            : 'Every contribution helps rescue, feed and care for stray animals.'
        }
        actions={
          <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
            + Make a donation
          </button>
        }
      />

      <section className="card filters filters-three">
        <label className="field">
          <span>Status</span>
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            {['pending', 'paid', 'verified', 'failed'].map((option) => (
              <option key={option} value={option}>
                {label(option)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Type</span>
          <select value={type} onChange={(event) => setType(event.target.value)}>
            <option value="">All donations</option>
            <option value="monetary">Monetary</option>
            <option value="in_kind">In kind</option>
          </select>
        </label>
      </section>

      <ErrorBanner message={error ?? loadError} />
      {message ? <p className="alert success">{message}</p> : null}

      {loading ? (
        <p className="muted">Loading donations…</p>
      ) : donations.length === 0 ? (
        <div className="card empty-state">
          <span aria-hidden="true">💛</span>
          <h2>No donations yet</h2>
          <p className="muted">Your support keeps the rescue work going.</p>
        </div>
      ) : (
        <section className="card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Donor</th>
                  <th>Type</th>
                  <th>Amount / items</th>
                  <th>Method</th>
                  <th>Status</th>
                  <th>Date</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {donations.map((donation) => (
                  <tr key={donation._id}>
                    <td>{donation.donorName ?? refLabel(donation.donorId)}</td>
                    <td>{label(donation.type)}</td>
                    <td>
                      {donation.type === 'monetary'
                        ? money(donation.amount)
                        : donation.items?.join(', ') || '—'}
                    </td>
                    <td>{label(donation.paymentMethod)}</td>
                    <td>
                      <StatusPill value={donation.paymentStatus} />
                    </td>
                    <td>{formatDate(donation.createdAt)}</td>
                    <td>
                      <button className="link-btn" onClick={() => setSelectedId(donation._id)}>
                        Open
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {showCreate ? (
        <CreateDonationModal
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            setShowCreate(false)
            setMessage('Thank you! Your donation was recorded.')
            reload()
          }}
        />
      ) : null}

      {selected ? (
        <DonationDetailModal
          donation={selected}
          isStaff={isStaff(role)}
          busy={busy}
          onClose={() => setSelectedId(null)}
          onVerify={() =>
            runAction(() => api.verifyDonation(selected._id), 'Donation verified.')
          }
          onPaymongo={() => void checkout(selected)}
        />
      ) : null}
    </div>
  )
}

function CreateDonationModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [type, setType] = useState<'monetary' | 'in_kind'>('monetary')
  const [amount, setAmount] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<'gcash' | 'cash' | 'other'>('gcash')
  const [items, setItems] = useState('')
  const [description, setDescription] = useState('')
  const [referenceNumber, setReferenceNumber] = useState('')
  const [proof, setProof] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const proofOfPayment = proof ? (await api.uploadImage(proof, 'proofs')).url : undefined
      await api.createDonation({
        type,
        amount: type === 'monetary' ? Number(amount) : undefined,
        paymentMethod: type === 'monetary' ? paymentMethod : undefined,
        items: type === 'in_kind' ? items.split(',').map((item) => item.trim()).filter(Boolean) : undefined,
        description: description || undefined,
        referenceNumber: referenceNumber || undefined,
        proofOfPayment,
      })
      onCreated()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not record the donation.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Make a donation" subtitle="Monetary or in-kind support for Carezone." onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <div className="form-grid">
          <Field label="Donation type">
            <select value={type} onChange={(e) => setType(e.target.value as 'monetary' | 'in_kind')}>
              <option value="monetary">Monetary</option>
              <option value="in_kind">In kind (goods)</option>
            </select>
          </Field>
          {type === 'monetary' ? (
            <Field label="Amount (PHP)">
              <input type="number" min="1" required value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
          ) : null}
        </div>
        {type === 'monetary' ? (
          <Field label="Payment method">
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as 'gcash' | 'cash' | 'other')}>
              <option value="gcash">GCash</option>
              <option value="cash">Cash</option>
              <option value="other">Other</option>
            </select>
          </Field>
        ) : (
          <Field label="Items" hint="Separate multiple items with commas.">
            <input required value={items} onChange={(e) => setItems(e.target.value)} placeholder="Rice, canned food, blankets" />
          </Field>
        )}
        <Field label="Note">
          <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label="Reference number" hint="For GCash or bank transfers, add the transaction reference.">
          <input value={referenceNumber} onChange={(e) => setReferenceNumber(e.target.value)} />
        </Field>
        <Field label="Proof of payment" hint="Stored privately; only staff can open it.">
          <input type="file" accept="image/*" onChange={(e) => setProof(e.target.files?.[0] ?? null)} />
        </Field>
        <ErrorBanner message={error} />
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : 'Record donation'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function DonationDetailModal({
  donation,
  isStaff,
  busy,
  onClose,
  onVerify,
  onPaymongo,
}: {
  donation: Donation
  isStaff: boolean
  busy: boolean
  onClose: () => void
  onVerify: () => Promise<void>
  onPaymongo: () => void
}) {
  const [receipt, setReceipt] = useState<DonationReceipt | null>(null)
  const [receiptError, setReceiptError] = useState<string | null>(null)
  const [receiptBusy, setReceiptBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    api
      .donationReceipt(donation._id)
      .then((response) => {
        if (!cancelled) setReceipt(response.receipt)
      })
      .catch(() => {
        // No receipt yet is a normal state.
      })
    return () => {
      cancelled = true
    }
  }, [donation._id])

  async function issueReceipt() {
    setReceiptBusy(true)
    setReceiptError(null)
    try {
      const response = await api.issueDonationReceipt(donation._id)
      setReceipt(response.receipt)
    } catch (err) {
      setReceiptError(err instanceof ApiError ? err.message : 'Could not issue the receipt.')
    } finally {
      setReceiptBusy(false)
    }
  }

  const canIssue = isStaff && ['paid', 'verified'].includes(donation.paymentStatus)

  return (
    <Modal
      title="Donation details"
      subtitle={`Recorded ${formatDate(donation.createdAt)}`}
      onClose={onClose}
      wide
    >
      <div className="detail-grid">
        <div className="stack">
          <p>
            <strong>Status:</strong> <StatusPill value={donation.paymentStatus} />
          </p>
          <p>
            <strong>Donor:</strong> {donation.donorName ?? refLabel(donation.donorId)}
          </p>
          <p>
            <strong>Type:</strong> {label(donation.type)}
          </p>
          <p>
            <strong>Amount:</strong> {money(donation.amount)}
          </p>
          {donation.items?.length ? (
            <p>
              <strong>Items:</strong> {donation.items.join(', ')}
            </p>
          ) : null}
          <p>
            <strong>Method:</strong> {label(donation.paymentMethod)}
          </p>
          <p>
            <strong>Reference:</strong> {donation.referenceNumber ?? '—'}
          </p>
          {donation.description ? <p className="muted">{donation.description}</p> : null}
          {isStaff && donation.proofOfPayment ? (
            <p>
              <a href={`/api${donation.proofOfPayment}`} target="_blank" rel="noreferrer">
                View proof of payment ↗
              </a>
            </p>
          ) : null}

          {receipt ? (
            <div className="receipt">
              <div className="receipt-head">
                <div>
                  <strong>Carezone Adoption Center</strong>
                  <p className="muted small">Official donation receipt</p>
                </div>
                <span className="receipt-number">{receipt.receiptNumber}</span>
              </div>
              <dl className="detail-list">
                <div>
                  <dt>Issued to</dt>
                  <dd>{receipt.donorName ?? refLabel(receipt.issuedBy)}</dd>
                </div>
                <div>
                  <dt>Date</dt>
                  <dd>{formatDateTime(receipt.issuedAt)}</dd>
                </div>
                <div>
                  <dt>Type</dt>
                  <dd>{label(receipt.type)}</dd>
                </div>
                <div>
                  <dt>Amount / items</dt>
                  <dd>
                    {receipt.type === 'monetary'
                      ? money(receipt.amount)
                      : receipt.items?.join(', ') || 'In-kind donation'}
                  </dd>
                </div>
                {receipt.description ? (
                  <div>
                    <dt>Description</dt>
                    <dd>{receipt.description}</dd>
                  </div>
                ) : null}
                {receipt.referenceNumber ? (
                  <div>
                    <dt>Reference</dt>
                    <dd>{receipt.referenceNumber}</dd>
                  </div>
                ) : null}
                <div>
                  <dt>Received by</dt>
                  <dd>{refLabel(receipt.issuedBy)}</dd>
                </div>
              </dl>
              <button className="btn btn-ghost btn-small" onClick={() => printReceipt(receipt)}>
                🖨 Print receipt
              </button>
            </div>
          ) : null}
        </div>

        <div className="action-panel">
          <h3>Actions</h3>
          <div className="stack">
            {isStaff && donation.paymentStatus !== 'verified' ? (
              <button className="btn btn-primary" disabled={busy} onClick={() => void onVerify()}>
                Verify donation
              </button>
            ) : null}
            {canIssue && !receipt ? (
              <button
                className="btn btn-primary"
                disabled={receiptBusy}
                onClick={() => void issueReceipt()}
              >
                {receiptBusy ? 'Issuing…' : '🧾 Issue receipt'}
              </button>
            ) : null}
            {receipt ? <p className="muted small">Receipt {receipt.receiptNumber} issued.</p> : null}
            {receiptError ? <p className="alert">{receiptError}</p> : null}
            {!isStaff && donation.type === 'monetary' && donation.paymentStatus === 'pending' ? (
              <button className="btn btn-primary" disabled={busy} onClick={onPaymongo}>
                Pay with GCash
              </button>
            ) : null}
            {donation.paymentStatus === 'verified' ? (
              <p className="muted small">Thank you — this donation has been verified.</p>
            ) : null}
          </div>
        </div>
      </div>
    </Modal>
  )
}

function printReceipt(receipt: DonationReceipt) {
  const win = window.open('', '_blank', 'width=720,height=820')
  if (!win) return

  const amount =
    receipt.type === 'monetary'
      ? money(receipt.amount)
      : receipt.items?.join(', ') || 'In-kind donation'
  const rows: [string, string][] = [
    ['Receipt number', receipt.receiptNumber],
    ['Issued to', receipt.donorName ?? 'Donor'],
    ['Date', formatDateTime(receipt.issuedAt)],
    ['Type', label(receipt.type)],
    ['Amount / items', amount],
    ['Reference', receipt.referenceNumber ?? '—'],
    ['Received by', refLabel(receipt.issuedBy)],
  ]

  win.document.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Receipt ${receipt.receiptNumber}</title>
<style>
  body { font-family: 'Segoe UI', system-ui, sans-serif; color: #12211d; padding: 40px; }
  h1 { font-size: 20px; margin: 0; }
  .muted { color: #647770; font-size: 13px; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f9d78; padding-bottom: 16px; margin-bottom: 20px; }
  .number { font-weight: 700; color: #0b8163; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 10px 0; border-bottom: 1px solid #dfe9e5; vertical-align: top; }
  td:first-child { color: #647770; width: 40%; }
  .footer { margin-top: 28px; font-size: 12px; color: #647770; }
</style>
</head>
<body>
  <div class="head">
    <div>
      <h1>Carezone Adoption Center</h1>
      <div class="muted">Official donation receipt</div>
    </div>
    <div class="number">${escapeHtml(receipt.receiptNumber)}</div>
  </div>
  <table>
    ${rows
      .map(
        ([key, value]) =>
          `<tr><td>${escapeHtml(key)}</td><td>${escapeHtml(value)}</td></tr>`
      )
      .join('')}
  </table>
  <p class="footer">Thank you for supporting the rescue and care of stray animals in our community.</p>
</body>
</html>`)
  win.document.close()
  win.focus()
  win.print()
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
