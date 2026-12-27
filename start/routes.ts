/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
|
| Carezone Adoption Center API
|
*/

import router from '@adonisjs/core/services/router'
import mongoose from 'mongoose'
import { middleware } from './kernel.js'

const AuthController = () => import('#controllers/auth_controller')
const AnimalsController = () => import('#controllers/animals_controller')
const ReportsController = () => import('#controllers/reports_controller')
const AdoptionsController = () => import('#controllers/adoptions_controller')
const DonationsController = () => import('#controllers/donations_controller')
const LocationsController = () => import('#controllers/locations_controller')
const UsersController = () => import('#controllers/users_controller')
const MedicalRecordsController = () => import('#controllers/medical_records_controller')
const FostersController = () => import('#controllers/fosters_controller')
const StatsController = () => import('#controllers/stats_controller')
const NotificationsController = () => import('#controllers/notifications_controller')
const UploadsController = () => import('#controllers/uploads_controller')
const MessagesController = () => import('#controllers/messages_controller')
const AuditController = () => import('#controllers/audit_controller')
const CalendarController = () => import('#controllers/calendar_controller')

const adminOnly = middleware.role({ roles: ['admin'] })
const staffOnly = middleware.role({ roles: ['admin', 'staff'] })
const rescueTeam = middleware.role({ roles: ['admin', 'staff', 'rescuer', 'barangay_official'] })

router.get('/', async () => {
  return {
    app: 'Carezone Adoption Center',
    version: '1.0.0',
    description: 'Mobile web-based animal welfare system for stray cats and dogs in Iloilo City',
    docs: '/api',
  }
})

/**
 * Machine-readable API index. Kept intentionally small so the root response's
 * `docs` link resolves instead of returning 404.
 */
router.get('/api', async () => {
  return {
    app: 'Carezone Adoption Center',
    version: '1.0.0',
    auth: {
      register: 'POST /auth/register',
      login: 'POST /auth/login',
      logout: 'POST /auth/logout',
      me: 'GET /auth/me',
    },
    resources: {
      animals: 'GET /animals, GET /animals/:id',
      reports: 'GET /reports, POST /reports/public',
      adoptions: 'GET /adoptions, POST /adoptions/inquire',
      donations: 'GET /donations, POST /donations',
      fosters: 'GET /fosters',
      medicalRecords: 'GET /medical-records',
      locations: 'GET /municipalities, GET /barangays',
      notifications: 'GET /notifications',
      stats: 'GET /stats/dashboard, GET /stats/public',
    },
    health: 'GET /health',
  }
})

/*
|--------------------------------------------------------------------------
| Public routes
|--------------------------------------------------------------------------
*/
router.get('/health', async () => ({
  status: 'ok',
  database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
}))

// Public landing-page numbers (no personal data).
router.get('/stats/public', [StatsController, 'publicSummary'])

router.get('/municipalities', [LocationsController, 'municipalities'])
router.get('/barangays', [LocationsController, 'allBarangays'])
router.get('/barangays/districts/list', [LocationsController, 'districts'])
router.get('/municipalities/:municipalityId/barangays', [
  LocationsController,
  'barangaysByMunicipality',
])

router.get('/animals', [AnimalsController, 'index'])
router.get('/animals/available/list', [AnimalsController, 'available'])
// Staff-only and defined before /animals/:id so "vaccination-due" is not
// interpreted as an animal id.
router
  .get('/animals/vaccination-due', [AnimalsController, 'vaccinationDue'])
  .use(middleware.auth())
  .use(staffOnly)
router.get('/animals/:id', [AnimalsController, 'show'])

// Anyone (even unauthenticated) can submit a stray report, but the endpoint
// is throttled to prevent spam and image-storage abuse.
router
  .post('/reports/public', [ReportsController, 'store'])
  .use(middleware.throttle({ key: 'reports.public', maxAttempts: 10, windowMs: 10 * 60_000 }))

// PayMongo must be able to deliver webhooks; allow a generous burst.
router
  .post('/donations/webhook/paymongo', [DonationsController, 'webhook'])
  .use(middleware.throttle({ key: 'donations.webhook', maxAttempts: 300, windowMs: 60_000 }))

router
  .group(() => {
    router
      .post('/register', [AuthController, 'register'])
      .use(middleware.throttle({ key: 'auth.register', maxAttempts: 5, windowMs: 10 * 60_000 }))
    router
      .post('/login', [AuthController, 'login'])
      .use(middleware.throttle({ key: 'auth.login', maxAttempts: 10, windowMs: 60_000 }))
    router
      .post('/forgot-password', [AuthController, 'forgotPassword'])
      .use(
        middleware.throttle({ key: 'auth.forgot-password', maxAttempts: 5, windowMs: 15 * 60_000 })
      )
    router
      .post('/reset-password', [AuthController, 'resetPassword'])
      .use(
        middleware.throttle({ key: 'auth.reset-password', maxAttempts: 10, windowMs: 15 * 60_000 })
      )
    router.post('/resend-verification', [AuthController, 'resendVerification']).use(
      middleware.throttle({
        key: 'auth.resend-verification',
        maxAttempts: 3,
        windowMs: 15 * 60_000,
      })
    )
    router.get('/verify-email', [AuthController, 'verifyEmail'])
    router.post('/verify-email', [AuthController, 'verifyEmail'])

    // Public feature flags so the signed-out screens can hide options that are
    // not configured yet (for example, the Google button without credentials).
    router.get('/config', [AuthController, 'config'])

    // Google OAuth ("Continue with Google"). Both requests are top-level
    // browser navigations, so they must stay GET and unauthenticated.
    router.get('/google/redirect', [AuthController, 'googleRedirect'])
    router.get('/google/callback', [AuthController, 'googleCallback'])
  })
  .prefix('/auth')

/*
|--------------------------------------------------------------------------
| Protected routes (session auth)
|--------------------------------------------------------------------------
*/
router
  .group(() => {
    // Session / profile
    router.post('/auth/logout', [AuthController, 'logout'])
    router.get('/auth/me', [AuthController, 'me'])
    router.put('/auth/profile', [AuthController, 'updateProfile'])
    router.post('/auth/change-password', [AuthController, 'changePassword'])

    // File uploads (multipart/form-data). Files are served from /uploads/*,
    // except proofs which are private and served by GET /proofs/:filename.
    router
      .post('/uploads', [UploadsController, 'store'])
      .use(middleware.throttle({ key: 'uploads.store', maxAttempts: 30, windowMs: 60_000 }))
    router
      .post('/uploads/multiple', [UploadsController, 'storeMultiple'])
      .use(middleware.throttle({ key: 'uploads.multiple', maxAttempts: 10, windowMs: 60_000 }))
    router
      .post('/uploads/avatar', [UploadsController, 'avatar'])
      .use(middleware.throttle({ key: 'uploads.avatar', maxAttempts: 10, windowMs: 60_000 }))

    // Notifications (including SSE stream)
    router.get('/notifications', [NotificationsController, 'index'])
    router.get('/notifications/stream', [NotificationsController, 'stream'])
    router.post('/notifications/:id/read', [NotificationsController, 'markRead'])
    router.post('/notifications/read-all', [NotificationsController, 'markAllRead'])

    // Stats
    router.get('/stats/dashboard', [StatsController, 'dashboard'])
    router.get('/stats/by-district', [StatsController, 'byDistrict'])
    router.get('/stats/system', [StatsController, 'systemStatus']).use(adminOnly)

    // Conversation inbox and per-report / per-adoption threads.
    router.get('/messages', [MessagesController, 'index'])
    router.get('/messages/:threadType/:threadId', [MessagesController, 'show'])
    router.post('/messages/:threadType/:threadId', [MessagesController, 'store'])

    // Reports
    router.get('/reports', [ReportsController, 'index'])
    router.get('/reports/:id', [ReportsController, 'show'])
    router.post('/reports', [ReportsController, 'store'])

    // Adoptions
    router.get('/adoptions', [AdoptionsController, 'index'])
    router.get('/adoptions/:id', [AdoptionsController, 'show'])
    router.post('/adoptions/inquire', [AdoptionsController, 'inquire'])
    router.post('/adoptions/:id/apply', [AdoptionsController, 'submitApplication'])
    router.post('/adoptions/:id/cancel', [AdoptionsController, 'cancel'])
    router.post('/adoptions/:id/acknowledge-visit', [AdoptionsController, 'acknowledgeHomeVisit'])

    // Donations
    router.get('/donations', [DonationsController, 'index'])
    router.get('/donations/:id', [DonationsController, 'show'])
    router.get('/donations/:id/receipt', [DonationsController, 'showReceipt'])
    router.post('/donations', [DonationsController, 'store'])
    router.post('/donations/paymongo/create', [DonationsController, 'createPaymongoCheckout'])

    // Foster
    router.get('/fosters', [FostersController, 'index'])
    router.get('/fosters/:id', [FostersController, 'show'])

    // Medical records (view)
    router.get('/medical-records', [MedicalRecordsController, 'index'])
    router.get('/medical-records/:id', [MedicalRecordsController, 'show'])

    // Rescuers directory
    router.get('/rescuers', [UsersController, 'rescuers'])

    /*
     * Rescue operations
     */
    router
      .group(() => {
        router.post('/reports/:id/assign', [ReportsController, 'assign'])
        router.post('/reports/:id/rescue', [ReportsController, 'rescue'])
        router.post('/reports/:id/verify', [ReportsController, 'verify'])
        router.post('/reports/:id/reject', [ReportsController, 'reject'])
        router.post('/reports/:id/close', [ReportsController, 'close'])
        router.post('/animals/:id/publish', [AnimalsController, 'publish'])
      })
      .use(rescueTeam)

    router.get('/calendar', [CalendarController, 'index']).use(staffOnly)

    /*
     * Adoption workflow (staff / admin)
     */
    router
      .group(() => {
        router.post('/adoptions/:id/approve', [AdoptionsController, 'approve'])
        router.post('/adoptions/:id/schedule-visit', [AdoptionsController, 'scheduleHomeVisit'])
        router.post('/adoptions/:id/complete-visit', [AdoptionsController, 'completeHomeVisit'])
        router.post('/adoptions/:id/finalize', [AdoptionsController, 'finalizeAdoption'])
        router.post('/adoptions/:id/reject', [AdoptionsController, 'reject'])
        router.put('/adoptions/:id/records', [AdoptionsController, 'updateRecords'])
      })
      .use(staffOnly)

    /*
     * Animal records, medical, foster & donation management (staff / admin)
     */
    router
      .group(() => {
        router.post('/animals', [AnimalsController, 'store'])
        router.put('/animals/:id', [AnimalsController, 'update'])
        router.delete('/animals/:id', [AnimalsController, 'destroy'])

        router.post('/animals/:id/vaccination', [AnimalsController, 'recordVaccination'])

        router.post('/medical-records', [MedicalRecordsController, 'store'])
        router.put('/medical-records/:id', [MedicalRecordsController, 'update'])
        router.delete('/medical-records/:id', [MedicalRecordsController, 'destroy'])

        router.post('/fosters', [FostersController, 'store'])
        router.post('/fosters/:id/complete', [FostersController, 'complete'])
        router.post('/fosters/:id/cancel', [FostersController, 'cancel'])
        router.delete('/fosters/:id', [FostersController, 'destroy'])

        router.post('/donations/:id/verify', [DonationsController, 'verify'])
        router.post('/donations/:id/receipt', [DonationsController, 'issueReceipt'])

        // Private proof-of-payment files (never served by the static server).
        router.get('/proofs/:filename', [UploadsController, 'showProof'])
        router.get('/uploads/status', [UploadsController, 'storageStatus'])
      })
      .use(staffOnly)

    /*
     * Admin-only: user management and geography CRUD
     */
    router
      .group(() => {
        router.get('/audit', [AuditController, 'index'])

        router.get('/users', [UsersController, 'index'])
        router.get('/users/:id', [UsersController, 'show'])
        router.post('/users', [UsersController, 'store'])
        router.put('/users/:id', [UsersController, 'update'])
        router.delete('/users/:id', [UsersController, 'destroy'])

        router.post('/municipalities', [LocationsController, 'createMunicipality'])
        router.put('/municipalities/:id', [LocationsController, 'updateMunicipality'])
        router.delete('/municipalities/:id', [LocationsController, 'deleteMunicipality'])

        router.post('/barangays', [LocationsController, 'createBarangay'])
        router.put('/barangays/:id', [LocationsController, 'updateBarangay'])
        router.delete('/barangays/:id', [LocationsController, 'deleteBarangay'])
      })
      .use(adminOnly)
  })
  .use(middleware.auth())
