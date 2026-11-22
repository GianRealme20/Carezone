export type Role = 'admin' | 'staff' | 'rescuer' | 'barangay_official' | 'adopter'

export interface User {
  _id: string
  fullName: string
  email: string
  role: Role
  phoneNumber?: string
  address?: string
  avatar?: string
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
  isSpayedNeutered?: boolean
  isVaccinated?: boolean
  createdAt?: string
  barangayId?: { name?: string; district?: string }
}

export interface Report {
  _id: string
  animalType: 'cat' | 'dog'
  description?: string
  location?: string
  status: 'pending' | 'assigned' | 'rescued' | 'closed' | 'rejected'
  priority?: 'low' | 'medium' | 'high'
  createdAt?: string
  barangayId?: { name?: string; district?: string } | string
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
