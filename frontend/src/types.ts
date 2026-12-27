export type Role = 'admin' | 'staff' | 'rescuer' | 'barangay_official' | 'adopter' | 'public'

export interface Ref {
  _id: string
  fullName?: string
  name?: string
  email?: string
  phoneNumber?: string
  address?: string
  district?: string
  type?: 'cat' | 'dog'
  status?: string
}

export interface User {
  _id: string
  fullName: string
  email: string
  role: Role
  phoneNumber?: string
  address?: string
  avatar?: string
  barangayId?: Ref | string
  municipalityId?: Ref | string
  isActive?: boolean
  isVerified?: boolean
  createdAt?: string
}

export interface PaginationMeta {
  page: number
  limit: number
  total: number
  totalPages: number
  hasNextPage: boolean
  hasPreviousPage: boolean
}

export interface ListResponse {
  meta?: PaginationMeta
}

export type AnimalStatus =
  | 'reported'
  | 'rescued'
  | 'under_care'
  | 'available_for_adoption'
  | 'adopted'
  | 'fostered'
  | 'deceased'

export interface Animal {
  _id: string
  name?: string
  type: 'cat' | 'dog'
  breed?: string
  age?: string
  gender?: 'male' | 'female' | 'unknown'
  color?: string
  description?: string
  status: AnimalStatus
  location?: string
  images?: string[]
  rescueNotes?: string
  rescueProofImages?: string[]
  isSpayedNeutered?: boolean
  isVaccinated?: boolean
  lastVaccinatedAt?: string
  vaccinationDueDate?: string
  createdAt?: string
  barangayId?: Ref | string
  reportedBy?: Ref | string
  rescuedBy?: Ref | string
}

export type ReportStatus = 'pending' | 'assigned' | 'rescued' | 'closed' | 'rejected'

export interface ReportVerification {
  status: 'unverified' | 'verified' | 'flagged'
  notes?: string
  verifiedBy?: Ref | string
  verifiedAt?: string
}

export interface Report {
  _id: string
  animalType: 'cat' | 'dog'
  description: string
  location: string
  status: ReportStatus
  priority?: 'low' | 'medium' | 'high'
  contactNumber?: string
  notes?: string
  images?: string[]
  rescueNotes?: string
  rescueProofImages?: string[]
  rescuedAt?: string
  verification?: ReportVerification
  createdAt?: string
  barangayId?: Ref | string
  reporterId?: Ref | string
  assignedTo?: Ref | string
}

export type AdoptionStatus =
  | 'inquiry'
  | 'application_submitted'
  | 'approved'
  | 'home_visit_scheduled'
  | 'home_visit_completed'
  | 'rejected'
  | 'adopted'
  | 'cancelled'

export interface ApplicationForm {
  fullName?: string
  age?: string | number
  address?: string
  phoneNumber?: string
  occupation?: string
  householdMembers?: string | number
  hasOtherPets?: string | boolean
  experienceWithPets?: string
  reasonForAdoption?: string
  agreeToHomeVisit?: string | boolean
}

export interface Adoption {
  _id: string
  animalId: Animal | string
  adopterId: User | string
  status: AdoptionStatus
  applicationForm?: ApplicationForm
  homeVisitDate?: string
  homeVisitNotes?: string
  homeVisitBy?: Ref | string
  homeVisitAcknowledgedAt?: string
  approvedBy?: Ref | string
  rejectionReason?: string
  notes?: string
  adoptionFee?: number
  feePaidAt?: string
  contractSignedAt?: string
  contractNotes?: string
  pickupDate?: string
  pickupLocation?: string
  followUpDate?: string
  followUpNotes?: string
  createdAt?: string
}

export interface DonationReceipt {
  _id: string
  donationId: string
  receiptNumber: string
  donorName?: string
  donorEmail?: string
  amount?: number
  type: 'monetary' | 'in_kind'
  items?: string[]
  description?: string
  paymentMethod?: string
  referenceNumber?: string
  notes?: string
  issuedBy?: Ref | string
  issuedAt: string
  createdAt?: string
}

export interface AuditLog {
  _id: string
  actorId?: Ref | string
  actorRole?: string
  action: string
  entity: string
  entityId?: string
  summary: string
  changes?: Record<string, unknown>
  metadata?: Record<string, unknown>
  ip?: string
  createdAt?: string
}

export interface Message {
  _id: string
  threadType: 'report' | 'adoption'
  threadId: string
  threadKey: string
  senderId: Ref | string
  body: string
  attachments?: string[]
  readBy?: string[]
  createdAt?: string
}

export interface MessageThread {
  type: 'report' | 'adoption'
  id: string
  key: string
  label: string
  subtitle?: string
  lastMessage?: {
    body: string
    senderId: string
    createdAt: string
  } | null
  messageCount: number
  unread: number
}

export interface CalendarEventData {
  range: { from: string; to: string }
  visits: Adoption[]
  followUps: Adoption[]
  vaccinations: Animal[]
}

export interface VaccinationDueResponse {
  animals: Animal[]
  summary: { due: number; overdue: number; horizon: string }
}

export interface Donation {
  _id: string
  donationNumber?: string
  donorId?: Ref | string
  donorName?: string
  donorEmail?: string
  donorPhone?: string
  amount?: number
  type: 'monetary' | 'in_kind'
  paymentMethod?: 'gcash' | 'paymongo' | 'cash' | 'other'
  paymentStatus: 'pending' | 'paid' | 'failed' | 'verified'
  referenceNumber?: string
  proofOfPayment?: string
  items?: string[]
  description?: string
  verifiedBy?: Ref | string
  createdAt?: string
}

export interface Foster {
  _id: string
  animalId: Animal | string
  fosterId: User | string
  startDate: string
  endDate?: string
  status: 'active' | 'completed' | 'cancelled'
  notes?: string
  assignedBy?: Ref | string
  createdAt?: string
}

export interface MedicalRecord {
  _id: string
  animalId: Animal | string
  veterinarian?: string
  diagnosis?: string
  treatment?: string
  medications?: string[]
  vaccinationDate?: string
  vaccinationType?: string
  dueDate?: string
  spayNeuterDate?: string
  notes?: string
  cost?: number
  recordedBy?: Ref | string
  createdAt?: string
}

export interface AppNotification {
  _id: string
  title: string
  message: string
  type: string
  link?: string
  isRead: boolean
  createdAt?: string
}

export interface Municipality {
  _id: string
  name: string
  province?: string
  isActive?: boolean
}

export interface Barangay {
  _id: string
  name: string
  district?: string
  municipalityId?: Ref | string
  isActive?: boolean
}

export interface Rescuer {
  _id: string
  fullName: string
  email: string
  phoneNumber?: string
  role: Role
}

export interface DashboardStats {
  totalAnimals: number
  availableAnimals: number
  adoptedAnimals: number
  cats: number
  dogs: number
  pendingReports: number
  totalReports: number
  activeAdoptions: number
  pendingAdoptions: number
  activeFosters: number
  totalUsers: number
  totalDonations: number
}

export interface DashboardResponse {
  stats: DashboardStats
  recentReports: Report[]
}

export interface DistrictStat {
  _id: string | null
  reports: number
}

export interface PublicStats {
  availableAnimals: number
  adoptedAnimals: number
  animalsInCare: number
  catsAvailable: number
  dogsAvailable: number
  totalReportsResolved: number
  totalDonations: number
}

export interface PublicStatsResponse {
  stats: PublicStats
}

export interface SystemStatus {
  nodeEnv: string
  databaseConnected: boolean
  durableUploads: boolean
  storageDriver: string
  smtpConfigured: boolean
  googleConfigured: boolean
  requireEmailVerification: boolean
  paymongoConfigured: boolean
  publicUrl: string | null
}
