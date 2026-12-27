import type {
  Adoption,
  Animal,
  AppNotification,
  ApplicationForm,
  AuditLog,
  Barangay,
  CalendarEventData,
  DashboardResponse,
  DistrictStat,
  Donation,
  DonationReceipt,
  Foster,
  MedicalRecord,
  Message,
  MessageThread,
  Municipality,
  PaginationMeta,
  PublicStatsResponse,
  Ref,
  Report,
  Rescuer,
  SystemStatus,
  User,
  VaccinationDueResponse,
} from './types'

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

function buildQuery(params: Record<string, string | number | boolean | undefined | null>) {
  const query = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value))
  })
  const result = query.toString()
  return result ? `?${result}` : ''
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

  if (response.status === 401 && !path.startsWith('/auth/login')) {
    window.dispatchEvent(new CustomEvent('carezone:unauthorized'))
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

/** Multipart uploads must not set a JSON Content-Type. */
async function uploadRequest<T>(path: string, formData: FormData): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      credentials: 'include',
      body: formData,
    })
  } catch {
    throw new ApiError('Cannot reach the API while uploading the file.', 0)
  }

  const body = parseBody(await response.text())
  if (!response.ok) {
    const errorBody = (body ?? {}) as ErrorBody
    throw new ApiError(errorBody.message ?? `Upload failed (${response.status})`, response.status)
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

export interface AnimalsResponse extends PaginationMetaResponse {
  animals: Animal[]
}

export interface PaginationMetaResponse {
  meta?: PaginationMeta
}

export interface ReportsResponse extends PaginationMetaResponse {
  reports: Report[]
}

export interface AdoptionsResponse extends PaginationMetaResponse {
  adoptions: Adoption[]
}

export interface DonationsResponse extends PaginationMetaResponse {
  donations: Donation[]
}

export interface FostersResponse extends PaginationMetaResponse {
  fosters: Foster[]
}

export interface MedicalRecordsResponse extends PaginationMetaResponse {
  records: MedicalRecord[]
}

export interface NotificationsResponse extends PaginationMetaResponse {
  notifications: AppNotification[]
  unread: number
}

export interface UsersResponse extends PaginationMetaResponse {
  users: User[]
}

export interface AuditResponse extends PaginationMetaResponse {
  logs: AuditLog[]
}

export interface MessageThreadsResponse {
  threads: MessageThread[]
}

export interface MessageThreadResponse {
  thread: { type: 'report' | 'adoption'; id: string; key: string; label: string }
  messages: Message[]
}

export interface VaccinationPayload {
  vaccinationDate?: string
  dueDate?: string
  vaccinationType?: string
  veterinarian?: string
  notes?: string
  cost?: number
}

export interface AdoptionRecordsPayload {
  adoptionFee?: number
  feePaid?: boolean
  contractSigned?: boolean
  contractNotes?: string
  pickupDate?: string
  pickupLocation?: string
  followUpDate?: string
  followUpNotes?: string
}

export interface MessageResponse {
  message: string
}

export interface RegisterPayload {
  fullName: string
  email: string
  password: string
}

export interface AuthMessageResponse extends MessageResponse {}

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

export interface ListQuery {
  page?: number
  limit?: number
  status?: string
  search?: string
  type?: string
  mine?: boolean
  [key: string]: string | number | boolean | undefined
}

export type AnimalPayload = Partial<
  Pick<
    Animal,
    | 'name'
    | 'type'
    | 'breed'
    | 'age'
    | 'gender'
    | 'color'
    | 'description'
    | 'location'
    | 'status'
    | 'images'
    | 'isVaccinated'
    | 'isSpayedNeutered'
    | 'lastVaccinatedAt'
    | 'vaccinationDueDate'
    | 'rescueNotes'
    | 'rescueProofImages'
  >
> & { barangayId?: string }

export type ReportPayload = Pick<Report, 'animalType' | 'description' | 'location'> &
  Partial<Pick<Report, 'barangayId' | 'images' | 'contactNumber' | 'priority'>> & {
    barangayId?: string
  }

export type DonationPayload = {
  type: 'monetary' | 'in_kind'
  amount?: number
  paymentMethod?: 'gcash' | 'paymongo' | 'cash' | 'other'
  items?: string[]
  description?: string
  donorName?: string
  donorEmail?: string
  donorPhone?: string
  referenceNumber?: string
  proofOfPayment?: string
}

export type MedicalRecordPayload = Partial<
  Omit<MedicalRecord, '_id' | 'animalId' | 'recordedBy' | 'createdAt'>
> & {
  animalId: string
}

export type UserPayload = {
  fullName?: string
  email?: string
  password?: string
  role?: string
  phoneNumber?: string
  address?: string
  barangayId?: string
  municipalityId?: string
  isActive?: boolean
  isVerified?: boolean
}

export const api = {
  // ------------------------------------------------------------------ auth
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
    return request<MessageResponse>('/auth/logout', { method: 'POST' })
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

  updateProfile(payload: Partial<Pick<User, 'fullName' | 'phoneNumber' | 'address' | 'avatar'>>) {
    return request<MeResponse>('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  changePassword(currentPassword: string, newPassword: string) {
    return request<MessageResponse>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    })
  },

  // ----------------------------------------------------------------- stats
  dashboard() {
    return request<DashboardResponse>('/stats/dashboard')
  },

  districtStats() {
    return request<{ byDistrict: DistrictStat[] }>('/stats/by-district')
  },

  publicStats() {
    return request<PublicStatsResponse>('/stats/public')
  },

  systemStatus() {
    return request<{ system: SystemStatus }>('/stats/system')
  },

  uploadStatus() {
    return request<{ durable: boolean; driver: string }>('/uploads/status')
  },

  // --------------------------------------------------------------- animals
  animals(query: ListQuery = {}) {
    return request<AnimalsResponse>(`/animals${buildQuery(query)}`)
  },

  animal(id: string) {
    return request<{ animal: Animal }>(`/animals/${id}`)
  },

  createAnimal(payload: AnimalPayload) {
    return request<{ animal: Animal }>('/animals', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateAnimal(id: string, payload: AnimalPayload) {
    return request<{ animal: Animal }>(`/animals/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  deleteAnimal(id: string) {
    return request<MessageResponse>(`/animals/${id}`, { method: 'DELETE' })
  },

  publishAnimal(id: string) {
    return request<{ animal: Animal }>(`/animals/${id}/publish`, { method: 'POST' })
  },

  vaccinationDue(withinDays = 30) {
    return request<VaccinationDueResponse>(`/animals/vaccination-due${buildQuery({ withinDays })}`)
  },

  recordVaccination(id: string, payload: VaccinationPayload) {
    return request<{ animal: Animal; record: MedicalRecord }>(`/animals/${id}/vaccination`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  // --------------------------------------------------------------- reports
  reports(query: ListQuery = {}) {
    return request<ReportsResponse>(`/reports${buildQuery(query)}`)
  },

  report(id: string) {
    return request<{ report: Report }>(`/reports/${id}`)
  },

  createReport(payload: ReportPayload) {
    return request<{ report: Report }>('/reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  assignReport(id: string, assignedTo?: string) {
    return request<{ report: Report }>(`/reports/${id}/assign`, {
      method: 'POST',
      body: JSON.stringify(assignedTo ? { assignedTo } : {}),
    })
  },

  rescueReport(id: string, payload?: { rescueNotes?: string; rescueProofImages?: string[] }) {
    return request<{ report: Report; animal: Animal }>(`/reports/${id}/rescue`, {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    })
  },

  verifyReport(id: string, status: 'verified' | 'flagged', notes?: string) {
    return request<{ report: Report }>(`/reports/${id}/verify`, {
      method: 'POST',
      body: JSON.stringify({ status, notes }),
    })
  },

  rejectReport(id: string, reason: string) {
    return request<{ report: Report }>(`/reports/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    })
  },

  closeReport(id: string) {
    return request<{ report: Report }>(`/reports/${id}/close`, { method: 'POST' })
  },

  // ------------------------------------------------------------- adoptions
  adoptions(query: ListQuery = {}) {
    return request<AdoptionsResponse>(`/adoptions${buildQuery(query)}`)
  },

  adoption(id: string) {
    return request<{ adoption: Adoption }>(`/adoptions/${id}`)
  },

  inquire(animalId: string) {
    return request<{ adoption: Adoption }>('/adoptions/inquire', {
      method: 'POST',
      body: JSON.stringify({ animalId }),
    })
  },

  submitApplication(id: string, form: ApplicationForm) {
    return request<{ adoption: Adoption }>(`/adoptions/${id}/apply`, {
      method: 'POST',
      body: JSON.stringify(form),
    })
  },

  approveAdoption(id: string) {
    return request<{ adoption: Adoption }>(`/adoptions/${id}/approve`, { method: 'POST' })
  },

  scheduleVisit(id: string, homeVisitDate: string, homeVisitBy?: string) {
    return request<{ adoption: Adoption }>(`/adoptions/${id}/schedule-visit`, {
      method: 'POST',
      body: JSON.stringify({ homeVisitDate, ...(homeVisitBy ? { homeVisitBy } : {}) }),
    })
  },

  completeVisit(id: string, homeVisitNotes: string) {
    return request<{ adoption: Adoption }>(`/adoptions/${id}/complete-visit`, {
      method: 'POST',
      body: JSON.stringify({ homeVisitNotes }),
    })
  },

  finalizeAdoption(id: string) {
    return request<{ adoption: Adoption }>(`/adoptions/${id}/finalize`, { method: 'POST' })
  },

  rejectAdoption(id: string, rejectionReason: string) {
    return request<{ adoption: Adoption }>(`/adoptions/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ rejectionReason }),
    })
  },

  cancelAdoption(id: string) {
    return request<{ adoption: Adoption }>(`/adoptions/${id}/cancel`, { method: 'POST' })
  },

  acknowledgeVisit(id: string) {
    return request<{ adoption: Adoption }>(`/adoptions/${id}/acknowledge-visit`, {
      method: 'POST',
    })
  },

  updateAdoptionRecords(id: string, payload: AdoptionRecordsPayload) {
    return request<{ adoption: Adoption }>(`/adoptions/${id}/records`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  // -------------------------------------------------------------- donations
  donations(query: ListQuery = {}) {
    return request<DonationsResponse>(`/donations${buildQuery(query)}`)
  },

  donation(id: string) {
    return request<{ donation: Donation }>(`/donations/${id}`)
  },

  createDonation(payload: DonationPayload) {
    return request<{ donation: Donation }>('/donations', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  paymongoCheckout(payload: { amount: number; description?: string; donationId?: string }) {
    return request<{ donation: Donation; checkoutUrl?: string; [key: string]: unknown }>(
      '/donations/paymongo/create',
      { method: 'POST', body: JSON.stringify(payload) }
    )
  },

  verifyDonation(id: string) {
    return request<{ donation: Donation }>(`/donations/${id}/verify`, { method: 'POST' })
  },

  donationReceipt(id: string) {
    return request<{ receipt: DonationReceipt }>(`/donations/${id}/receipt`)
  },

  issueDonationReceipt(id: string) {
    return request<{ receipt: DonationReceipt; alreadyIssued?: boolean }>(
      `/donations/${id}/receipt`,
      { method: 'POST' }
    )
  },

  // ---------------------------------------------------------------- fosters
  fosters(query: ListQuery = {}) {
    return request<FostersResponse>(`/fosters${buildQuery(query)}`)
  },

  foster(id: string) {
    return request<{ foster: Foster }>(`/fosters/${id}`)
  },

  createFoster(payload: {
    animalId: string
    fosterId: string
    startDate: string
    endDate?: string
    notes?: string
  }) {
    return request<{ foster: Foster }>('/fosters', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  completeFoster(id: string) {
    return request<{ foster: Foster }>(`/fosters/${id}/complete`, { method: 'POST' })
  },

  cancelFoster(id: string) {
    return request<{ foster: Foster }>(`/fosters/${id}/cancel`, { method: 'POST' })
  },

  deleteFoster(id: string) {
    return request<MessageResponse>(`/fosters/${id}`, { method: 'DELETE' })
  },

  // -------------------------------------------------------- medical records
  medicalRecords(query: ListQuery = {}) {
    return request<MedicalRecordsResponse>(`/medical-records${buildQuery(query)}`)
  },

  createMedicalRecord(payload: MedicalRecordPayload) {
    return request<{ record: MedicalRecord }>('/medical-records', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateMedicalRecord(id: string, payload: Partial<MedicalRecordPayload>) {
    return request<{ record: MedicalRecord }>(`/medical-records/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  deleteMedicalRecord(id: string) {
    return request<MessageResponse>(`/medical-records/${id}`, { method: 'DELETE' })
  },

  // ---------------------------------------------------------- notifications
  notifications() {
    return request<NotificationsResponse>('/notifications')
  },

  markNotificationRead(id: string) {
    return request<MessageResponse>(`/notifications/${id}/read`, { method: 'POST' })
  },

  markAllNotificationsRead() {
    return request<MessageResponse>('/notifications/read-all', { method: 'POST' })
  },

  // ----------------------------------------------------------- users / team
  users(query: ListQuery = {}) {
    return request<UsersResponse>(`/users${buildQuery(query)}`)
  },

  user(id: string) {
    return request<{ user: User }>(`/users/${id}`)
  },

  createUser(payload: UserPayload) {
    return request<{ user: User }>('/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateUser(id: string, payload: UserPayload) {
    return request<{ user: User }>(`/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  deleteUser(id: string) {
    return request<MessageResponse>(`/users/${id}`, { method: 'DELETE' })
  },

  rescuers() {
    return request<{ rescuers: Rescuer[] }>('/rescuers')
  },

  // -------------------------------------------------------------- locations
  municipalities() {
    return request<{ municipalities: Municipality[] }>('/municipalities')
  },

  barangays(district?: string) {
    return request<{ barangays: Barangay[] }>(`/barangays${buildQuery({ district })}`)
  },

  districts() {
    return request<{ districts: string[] }>('/barangays/districts/list')
  },

  createMunicipality(payload: { name: string; province?: string }) {
    return request<{ municipality: Municipality }>('/municipalities', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateMunicipality(
    id: string,
    payload: { name?: string; province?: string; isActive?: boolean }
  ) {
    return request<{ municipality: Municipality }>(`/municipalities/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  deleteMunicipality(id: string) {
    return request<MessageResponse>(`/municipalities/${id}`, { method: 'DELETE' })
  },

  createBarangay(payload: { name: string; district?: string; municipalityId: string }) {
    return request<{ barangay: Barangay }>('/barangays', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  updateBarangay(id: string, payload: { name?: string; district?: string; isActive?: boolean }) {
    return request<{ barangay: Barangay }>(`/barangays/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  deleteBarangay(id: string) {
    return request<MessageResponse>(`/barangays/${id}`, { method: 'DELETE' })
  },

  // --------------------------------------------------------------- messages
  messageThreads() {
    return request<MessageThreadsResponse>('/messages')
  },

  messageThread(threadType: 'report' | 'adoption', threadId: string) {
    return request<MessageThreadResponse>(`/messages/${threadType}/${threadId}`)
  },

  sendMessage(
    threadType: 'report' | 'adoption',
    threadId: string,
    body: string,
    attachments?: string[]
  ) {
    return request<{ message: Message }>(`/messages/${threadType}/${threadId}`, {
      method: 'POST',
      body: JSON.stringify({ body, attachments }),
    })
  },

  // ------------------------------------------------------------ audit / ops
  auditLogs(
    query: {
      entity?: string
      action?: string
      actorId?: string
      search?: string
      from?: string
      to?: string
      page?: number
      limit?: number
    } = {}
  ) {
    return request<AuditResponse>(`/audit${buildQuery(query)}`)
  },

  calendar(from?: string, to?: string) {
    return request<CalendarEventData>(`/calendar${buildQuery({ from, to })}`)
  },

  // ---------------------------------------------------------------- uploads
  uploadImage(file: File, folder: 'animals' | 'reports' | 'proofs' | 'avatars' = 'animals') {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('folder', folder)
    return uploadRequest<{ url: string }>('/uploads', formData)
  },

  uploadAvatar(file: File) {
    const formData = new FormData()
    formData.append('file', file)
    return uploadRequest<{ url: string; user: User }>('/uploads/avatar', formData)
  },
}

/** Exported so pages can render a consistent "who is this record about" label. */
export function refId(value?: Ref | string | null): string | undefined {
  if (!value) return undefined
  return typeof value === 'string' ? value : value._id
}

export function refLabel(value?: Ref | string | null): string {
  if (!value) return '—'
  if (typeof value === 'string') return value
  return value.fullName ?? value.name ?? value.email ?? '—'
}
