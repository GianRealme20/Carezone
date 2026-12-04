import type { Role } from './types'

export type View =
  | 'dashboard'
  | 'animals'
  | 'reports'
  | 'adoptions'
  | 'donations'
  | 'fosters'
  | 'medical'
  | 'users'
  | 'locations'
  | 'rescuers'
  | 'notifications'
  | 'districts'
  | 'profile'
  | 'messages'
  | 'calendar'
  | 'audit'
  | 'catalog'

export interface NavItem {
  view: View
  label: string
  icon: string
  group: string
}

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrator',
  staff: 'Staff',
  rescuer: 'Rescuer',
  barangay_official: 'Barangay Official',
  adopter: 'Adopter',
  public: 'Public',
}

export function isStaff(role: Role) {
  return role === 'admin' || role === 'staff'
}

export function isAdmin(role: Role) {
  return role === 'admin'
}

export function isRescueTeam(role: Role) {
  return role === 'admin' || role === 'staff' || role === 'rescuer' || role === 'barangay_official'
}

const OVERVIEW: NavItem = { view: 'dashboard', label: 'Dashboard', icon: '🏠', group: 'Overview' }
const ANIMALS: NavItem = { view: 'animals', label: 'Animals', icon: '🐾', group: 'Overview' }
const REPORTS: NavItem = { view: 'reports', label: 'Stray reports', icon: '📍', group: 'Rescue' }
const ADOPTIONS: NavItem = { view: 'adoptions', label: 'Adoptions', icon: '🏡', group: 'Care' }
const DONATIONS: NavItem = { view: 'donations', label: 'Donations', icon: '💛', group: 'Support' }
const FOSTERS: NavItem = { view: 'fosters', label: 'Foster care', icon: '🤲', group: 'Care' }
const MEDICAL: NavItem = { view: 'medical', label: 'Medical records', icon: '🩺', group: 'Care' }
const USERS: NavItem = { view: 'users', label: 'Users & roles', icon: '👥', group: 'Administration' }
const LOCATIONS: NavItem = {
  view: 'locations',
  label: 'Barangays',
  icon: '🗺️',
  group: 'Administration',
}
const RESCUERS: NavItem = {
  view: 'rescuers',
  label: 'Rescue team',
  icon: '🚑',
  group: 'Rescue',
}
const DISTRICTS: NavItem = {
  view: 'districts',
  label: 'District insights',
  icon: '📊',
  group: 'Rescue',
}
const NOTIFICATIONS: NavItem = {
  view: 'notifications',
  label: 'Notifications',
  icon: '🔔',
  group: 'Account',
}
const PROFILE: NavItem = { view: 'profile', label: 'My profile', icon: '⚙️', group: 'Account' }
const MESSAGES: NavItem = {
  view: 'messages',
  label: 'Messages',
  icon: '💬',
  group: 'Coordination',
}
const CALENDAR: NavItem = {
  view: 'calendar',
  label: 'Calendar',
  icon: '🗓️',
  group: 'Coordination',
}
const AUDIT: NavItem = {
  view: 'audit',
  label: 'Audit trail',
  icon: '🧾',
  group: 'Administration',
}

const NAV: Record<Role, NavItem[]> = {
  admin: [
    OVERVIEW,
    ANIMALS,
    REPORTS,
    ADOPTIONS,
    DONATIONS,
    FOSTERS,
    MEDICAL,
    MESSAGES,
    CALENDAR,
    RESCUERS,
    DISTRICTS,
    USERS,
    LOCATIONS,
    AUDIT,
    NOTIFICATIONS,
    PROFILE,
  ],
  staff: [
    OVERVIEW,
    ANIMALS,
    REPORTS,
    ADOPTIONS,
    DONATIONS,
    FOSTERS,
    MEDICAL,
    MESSAGES,
    CALENDAR,
    RESCUERS,
    DISTRICTS,
    NOTIFICATIONS,
    PROFILE,
  ],
  rescuer: [OVERVIEW, ANIMALS, REPORTS, MESSAGES, DISTRICTS, RESCUERS, NOTIFICATIONS, PROFILE],
  barangay_official: [OVERVIEW, ANIMALS, REPORTS, MESSAGES, DISTRICTS, NOTIFICATIONS, PROFILE],
  adopter: [
    OVERVIEW,
    ANIMALS,
    REPORTS,
    ADOPTIONS,
    MESSAGES,
    DONATIONS,
    FOSTERS,
    NOTIFICATIONS,
    PROFILE,
  ],
  public: [
    OVERVIEW,
    ANIMALS,
    REPORTS,
    ADOPTIONS,
    MESSAGES,
    DONATIONS,
    FOSTERS,
    NOTIFICATIONS,
    PROFILE,
  ],
}

/** Navigation is derived from the server-assigned role, never from the URL. */
export function navigationFor(role: Role): NavItem[] {
  return NAV[role] ?? NAV.public
}

export function canOpen(role: Role, view: View): boolean {
  return navigationFor(role).some((item) => item.view === view)
}

export const VIEW_LABELS: Record<View, string> = {
  dashboard: 'Dashboard',
  animals: 'Animals',
  reports: 'Stray reports',
  adoptions: 'Adoptions',
  donations: 'Donations',
  fosters: 'Foster care',
  medical: 'Medical records',
  users: 'Users & roles',
  locations: 'Barangays',
  rescuers: 'Rescue team',
  notifications: 'Notifications',
  districts: 'District insights',
  profile: 'My profile',
  messages: 'Messages',
  calendar: 'Calendar',
  audit: 'Audit trail',
  catalog: 'Browse pets',
}
