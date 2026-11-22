import type { Animal, DashboardResponse, PaginationMeta, User } from './types'

/**
 * Every request goes to `/api/*` on the same origin (the Vite dev server),
 * which proxies to the AdonisJS API. That keeps the session cookie first-party
 * and avoids CORS entirely.
 */
const API_BASE = '/api'

export class ApiError extends Error {
  readonly status: number
  readonly code?: string

  constructor(message: string, status: number, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

interface ErrorBody {
  message?: string
  code?: string
}

function parseBody(text: string): unknown {
  if (!text) return undefined
  try {
    return JSON.parse(text)
  } catch {
    return { message: text.slice(0, 200) }
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      credentials: 'include',
      ...init,
      headers,
    })
  } catch {
    throw new ApiError(
      'Cannot reach the API. Make sure the backend is running (npm run dev in the project root).',
      0
    )
  }

  if (response.status === 204) {
    return undefined as T
  }

  const body = parseBody(await response.text())

  if (!response.ok) {
    const errorBody = (body ?? {}) as ErrorBody
    throw new ApiError(
      errorBody.message ?? `Request failed with status ${response.status}`,
      response.status,
      errorBody.code
    )
  }

  return body as T
}

export interface LoginResponse {
  user: User
  message: string
}

export interface MeResponse {
  user: User
}

export interface AnimalsResponse {
  animals: Animal[]
  meta?: PaginationMeta
}

export interface RegisterPayload {
  fullName: string
  email: string
  password: string
}

export interface AuthMessageResponse {
  message: string
}

export interface RegisterResponse extends AuthMessageResponse {
  user: User
  verificationUrl?: string
}

export interface ForgotPasswordResponse extends AuthMessageResponse {
  resetUrl?: string
}

export interface ResendVerificationResponse extends AuthMessageResponse {
  verificationUrl?: string
}

export interface AuthConfigResponse {
  googleEnabled: boolean
  requireEmailVerification: boolean
  emailPreviewEnabled: boolean
}

export interface AnimalQuery {
  type?: string
  status?: string
  search?: string
  page?: number
  limit?: number
}

export const api = {
  /** Public feature flags (no session needed). */
  authConfig() {
    return request<AuthConfigResponse>('/auth/config')
  },

  login(email: string, password: string) {
    return request<LoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
  },

  logout() {
    return request<{ message: string }>('/auth/logout', { method: 'POST' })
  },

  me() {
    return request<MeResponse>('/auth/me')
  },

  register(payload: RegisterPayload) {
    return request<RegisterResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  verifyEmail(token: string) {
    return request<AuthMessageResponse>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    })
  },

  resendVerification(email: string) {
    return request<ResendVerificationResponse>('/auth/resend-verification', {
      method: 'POST',
      body: JSON.stringify({ email }),
    })
  },

  forgotPassword(email: string) {
    return request<ForgotPasswordResponse>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    })
  },

  resetPassword(token: string, password: string) {
    return request<AuthMessageResponse>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, password }),
    })
  },

  dashboard() {
    return request<DashboardResponse>('/stats/dashboard')
  },

  animals(query: AnimalQuery = {}) {
    const params = new URLSearchParams()
    if (query.type) params.set('type', query.type)
    if (query.status) params.set('status', query.status)
    if (query.search) params.set('search', query.search)
    if (query.page) params.set('page', String(query.page))
    if (query.limit) params.set('limit', String(query.limit))
    const qs = params.toString()
    return request<AnimalsResponse>(`/animals${qs ? `?${qs}` : ''}`)
  },
}
