import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { api, ApiError, refLabel } from '../api'
import {
  EmptyState,
  ErrorBanner,
  formatDateTime,
  PageHeader,
} from '../components/ui'
import { useResource } from '../hooks'
import type { Message, MessageThread } from '../types'

interface MessagesPageProps {
  focusId?: string
}

function parseFocus(focusId?: string): { type: 'report' | 'adoption'; id: string } | null {
  if (!focusId) return null
  const [type, id] = focusId.split(':')
  if ((type === 'report' || type === 'adoption') && id) return { type, id }
  if (focusId.includes(':')) {
    const [first, second] = focusId.split(':')
    if ((first === 'report' || first === 'adoption') && second) {
      return { type: first, id: second }
    }
  }
  return null
}

export default function MessagesPage({ focusId }: MessagesPageProps) {
  const { data, loading, error: loadError, reload } = useResource(
    () => api.messageThreads(),
    []
  )
  const threads = data?.threads ?? []

  const focus = parseFocus(focusId)
  const [selected, setSelected] = useState<MessageThread | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [body, setBody] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [attachment, setAttachment] = useState<File | null>(null)

  const loadThread = useCallback(async (thread: MessageThread) => {
    setSelected(thread)
    setError(null)
    try {
      const response = await api.messageThread(thread.type, thread.id)
      setMessages(response.messages)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not open this conversation.')
      setMessages([])
    }
  }, [])

  // Open the conversation referenced by a notification link.
  useEffect(() => {
    if (!focus || !threads.length) return
    const match = threads.find((thread) => thread.type === focus.type && thread.id === focus.id)
    if (match) void loadThread(match)
    else setSelected({ type: focus.type, id: focus.id, key: `${focus.type}:${focus.id}`, label: 'Conversation', messageCount: 0, unread: 0 })
  }, [focus?.type, focus?.id, threads.length, loadThread])

  // Keep the open thread fresh while the user is reading it.
  useEffect(() => {
    if (!selected) return
    const timer = window.setInterval(() => {
      api
        .messageThread(selected.type, selected.id)
        .then((response) => setMessages(response.messages))
        .catch(() => undefined)
    }, 15_000)
    return () => window.clearInterval(timer)
  }, [selected?.type, selected?.id])

  async function refreshOpenThread(thread: MessageThread) {
    const response = await api.messageThread(thread.type, thread.id)
    setMessages(response.messages)
    reload()
    setSelected({ ...thread, unread: 0 })
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected) return
    const text = body.trim()
    if (!text) return
    setBusy(true)
    setError(null)
    try {
      let attachments: string[] | undefined
      if (attachment) {
        attachments = [(await api.uploadImage(attachment, 'reports')).url]
      }
      await api.sendMessage(selected.type, selected.id, text, attachments)
      setBody('')
      setAttachment(null)
      await refreshOpenThread(selected)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Message could not be sent.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack-lg">
      <PageHeader
        title="Messages"
        subtitle="Coordinate rescues and adoptions with the reporter, adopter and Carezone team."
        actions={
          <button className="btn btn-ghost" onClick={reload} disabled={loading}>
            Refresh
          </button>
        }
      />

      <ErrorBanner message={error ?? loadError} />

      <div className="messages-layout">
        <section className="card thread-list">
          <h2>Conversations</h2>
          {loading ? (
            <p className="muted small">Loading…</p>
          ) : threads.length === 0 ? (
            <p className="muted small">
              No conversations yet. Conversations start from a stray report or an adoption.
            </p>
          ) : (
            <ul>
              {threads.map((thread) => (
                <li key={thread.key}>
                  <button
                    type="button"
                    className={`thread-item${
                      selected?.type === thread.type && selected?.id === thread.id
                        ? ' is-active'
                        : ''
                    }`}
                    onClick={() => void loadThread(thread)}
                  >
                    <span className="thread-icon" aria-hidden="true">
                      {thread.type === 'report' ? '📍' : '🏡'}
                    </span>
                    <span className="thread-info">
                      <strong>{thread.label}</strong>
                      <span className="muted small">
                        {thread.lastMessage?.body ?? thread.subtitle ?? 'No messages yet'}
                      </span>
                    </span>
                    {thread.unread > 0 ? (
                      <span className="unread-badge">{thread.unread}</span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card conversation">
          {!selected ? (
            <EmptyState
              icon="💬"
              title="Select a conversation"
              message="Pick a report or adoption on the left to see its messages."
            />
          ) : (
            <>
              <header className="conversation-head">
                <div>
                  <h2>{selected.label}</h2>
                  <p className="muted small">
                    {selected.type === 'report' ? 'Stray report thread' : 'Adoption thread'}
                  </p>
                </div>
              </header>

              <div className="message-stream">
                {messages.length === 0 ? (
                  <p className="muted small">
                    No messages yet. Say hello and share what you need to coordinate.
                  </p>
                ) : (
                  messages.map((message) => (
                    <article key={message._id} className="message-bubble">
                      <div className="message-meta">
                        <strong>{refLabel(message.senderId)}</strong>
                        <span className="muted small">{formatDateTime(message.createdAt)}</span>
                      </div>
                      <p>{message.body}</p>
                      {message.attachments?.length ? (
                        <div className="image-strip">
                          {message.attachments.map((url) => (
                            <img key={url} src={url} alt="Attachment" loading="lazy" />
                          ))}
                        </div>
                      ) : null}
                    </article>
                  ))
                )}
              </div>

              <form className="message-composer" onSubmit={send}>
                <textarea
                  rows={3}
                  placeholder="Write a message…"
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                />
                <div className="composer-actions">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(event) => setAttachment(event.target.files?.[0] ?? null)}
                  />
                  <button className="btn btn-primary" type="submit" disabled={busy || !body.trim()}>
                    {busy ? 'Sending…' : 'Send message'}
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
