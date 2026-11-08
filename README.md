# Carezone Adoption Center API

Mobile/web-based animal welfare system for stray cats and dogs in Iloilo City.
Built with **AdonisJS 6** + **MongoDB (Mongoose)**.

This repository is the **backend API**. A separate frontend/mobile client can
consume the endpoints listed below.

---

## 1. Requirements

- Node.js 20+ (tested on Node 22)
- MongoDB running locally (or a MongoDB Atlas connection string)
- npm

---

## 2. Setup

```bash
npm install
```

Copy `.env.example` to `.env` if `.env` does not exist, then set:

```env
MONGODB_CONNECTION=mongodb://localhost:27017/carezone
APP_KEY=<generate with: node ace generate:key>
SESSION_DRIVER=cookie
```

Optional integrations:

```env
# Frontend URL used in verification/reset links
APP_URL=http://localhost:5173
# Public URL of this API
API_URL=http://localhost:3333

# PayMongo (GCash). Leave the keys blank for the manual proof-of-payment flow.
PAYMONGO_SECRET_KEY=
PAYMONGO_PUBLIC_KEY=
PAYMONGO_API_URL=https://api.paymongo.com/v1
# Webhook signing secret from the PayMongo dashboard. Required in production.
PAYMONGO_WEBHOOK_SECRET=

# SMTP. When SMTP_HOST is blank, verification/reset links are printed to the
# server log instead of being emailed.
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USERNAME=
SMTP_PASSWORD=
MAIL_FROM_ADDRESS=no-reply@carezone.local
MAIL_FROM_NAME=Carezone Adoption Center
# Set to true to block login until the email address is verified.
REQUIRE_EMAIL_VERIFICATION=false
```

Browser/deployment settings:

```env
# Comma-separated frontend origins allowed to call the API with cookies.
CORS_ORIGINS=http://localhost:5173
# Use "none" when the frontend is on a different site than the API (HTTPS required).
SESSION_SAME_SITE=lax
# Trust X-Forwarded-* headers when running behind Render/Railway/Nginx.
TRUST_PROXY=true
```

Start MongoDB, then seed the geography and demo accounts:

```bash
npm run seed
npm run db:indexes   # optional: ensure all MongoDB indexes exist
```

Start the development server:

```bash
npm run dev
```

The API runs on <http://localhost:3333>.
Health check: <http://localhost:3333/health>

### Demo accounts created by the seed

| Role              | Email                   | Password      |
| ----------------- | ----------------------- | ------------- |
| Admin             | admin@carezone.local    | Admin123!     |
| Staff             | staff@carezone.local    | Staff123!     |
| Rescuer           | rescuer@carezone.local  | Rescuer123!   |
| Barangay official | official@carezone.local | Official123!  |
| Adopter           | adopter@carezone.local  | Adopter123!   |

---

## 3. How the files connect

```
.env
 └─ start/env.ts                 validates env vars
     ├─ config/app.ts            APP_KEY, cookies
     ├─ config/database.ts       MONGODB_CONNECTION
     ├─ config/session.ts        SESSION_DRIVER
     ├─ config/static.ts         serves public/ (uploaded files)
     └─ config/logger.ts         LOG_LEVEL

adonisrc.ts
 ├─ providers/mongoose_provider.ts   connects Mongoose on boot, closes on shutdown
 ├─ start/kernel.ts                  error handler + global middleware + named middleware
 └─ start/routes.ts                  imports controllers and maps URL -> controller method

HTTP request
 └─ start/kernel.ts (bodyparser, session, auth, CORS, JSON, static files)
     └─ start/routes.ts
         └─ app/controllers/*.ts      business rules
             ├─ app/helpers/*.ts      pagination, tokens, rate limits, signatures
             ├─ app/services/*.ts     mail, notifications, PayMongo
             └─ app/models/*.ts       Mongoose schemas
                 └─ MongoDB collections
```

Supporting files:

- `app/middleware/` – auth, guest, role checks, JSON responses, rate limiting
- `app/helpers/pagination.ts` – opt-in `page` / `limit` support for list routes
- `app/helpers/tokens.ts` – hashed email-verification and password-reset tokens
- `app/helpers/paymongo_signature.ts` – PayMongo webhook signature verification
- `app/helpers/rate_limiter.ts` – in-memory fixed-window limiter
- `app/services/mail_service.ts` – SMTP email (or console fallback in development)
- `app/services/notification_service.ts` – persists notifications + SSE push
- `app/services/paymongo_service.ts` – GCash checkout sessions + webhook checks
- `app/auth/mongoose_user_provider.ts` – AdonisJS session auth backed by Mongoose
- `database/seed.ts` – idempotent seeder
- `database/sync_indexes.ts` – creates/updates all schema indexes
- `database/data/iloilo.ts` – Iloilo City barangay data
- `database/seeders/municipality_seeder.ts` – geography seeding helper

Uploaded files are written to `public/uploads/<folder>` and served by
`@adonisjs/static` at `/uploads/<folder>/<filename>`. Supported folders:
`animals`, `reports`, `proofs`, `avatars`.

Proof-of-payment files (`folder=proofs`) are **private**: they are stored in
`storage/proofs` (outside `public`) and can only be downloaded by staff through
`GET /proofs/:filename`.

### Database collections (Mongoose models)

| Model           | Collection       | Used by                            |
| --------------- | ---------------- | ---------------------------------- |
| `User`          | `users`          | auth, users, rescuers              |
| `Animal`        | `animals`        | animals, reports.rescue, adoptions |
| `Report`        | `reports`        | stray reports and rescue workflow  |
| `Adoption`      | `adoptions`      | adoption workflow                  |
| `Foster`        | `fosters`        | foster assignments                 |
| `MedicalRecord` | `medicalrecords` | vaccination / treatment records    |
| `Donation`      | `donations`      | monetary and in-kind donations     |
| `Notification`  | `notifications`  | in-app notifications               |
| `Municipality`  | `municipalities` | location data                      |
| `Barangay`      | `barangays`      | location data                      |

Indexes are declared on the schemas (`status`, `type`, `barangayId`,
`createdAt`, user/animal foreign keys, token lookups, etc.). Run
`npm run db:indexes` after deploying schema changes.

> The old Lucid/SQL migration files were removed because this project uses
> MongoDB, not SQL. `database/seed.ts` is the single source of seed data.

---

## 4. API overview

### Public

| Method | Endpoint                              | Purpose                        |
| ------ | ------------------------------------- | ------------------------------ |
| GET    | `/`                                   | API info                       |
| GET    | `/health`                             | Health + database status       |
| GET    | `/municipalities`                     | List municipalities            |
| GET    | `/barangays`                          | List barangays                 |
| GET    | `/barangays/districts/list`           | List districts                 |
| GET    | `/municipalities/:id/barangays`       | Barangays of a municipality    |
| GET    | `/animals`                            | List/search animals            |
| GET    | `/animals/available/list`             | Animals available for adoption |
| GET    | `/animals/:id`                        | Animal details                 |
| POST   | `/reports/public`                     | Public stray report            |
| POST   | `/donations/webhook/paymongo`         | PayMongo webhook               |
| POST   | `/auth/register`                      | Register adopter               |
| POST   | `/auth/login`                         | Login (session cookie)         |
| GET    | `/auth/verify-email?token=...`        | Verify email from link         |
| POST   | `/auth/verify-email`                  | Verify email with JSON token   |
| POST   | `/auth/resend-verification`           | Resend verification email      |
| POST   | `/auth/forgot-password`               | Request password reset email   |
| POST   | `/auth/reset-password`                | Set a new password with token  |

### Authenticated

- `POST /auth/logout`, `GET /auth/me`, `PUT /auth/profile`, `POST /auth/change-password`
- `POST /uploads`, `POST /uploads/multiple`, `POST /uploads/avatar` (multipart)
- `GET /notifications`, `GET /notifications/stream` (SSE), `POST /notifications/:id/read`, `POST /notifications/read-all`
- `GET /stats/dashboard`, `GET /stats/by-district`
- `GET /reports`, `GET /reports/:id`, `POST /reports`
- `GET /animals`, `GET /animals/:id`
- `GET /adoptions`, `GET /adoptions/:id`, `POST /adoptions/inquire`, `POST /adoptions/:id/apply`, `POST /adoptions/:id/cancel`
- `GET /donations`, `GET /donations/:id`, `POST /donations`, `POST /donations/paymongo/create`
- `GET /fosters`, `GET /fosters/:id`
- `GET /medical-records`, `GET /medical-records/:id`
- `GET /rescuers` (rescue team only)

List/detail endpoints return only the caller's own records unless the caller is
staff/admin (donations, adoptions, fosters, reports).

### Staff / admin

- Animal records: `POST /animals`, `PUT/DELETE /animals/:id`
- Rescue: `POST /reports/:id/assign|rescue|reject|close`, `POST /animals/:id/publish`
- Adoption: `POST /adoptions/:id/approve|schedule-visit|complete-visit|finalize|reject`
- Medical records: `POST /medical-records`, `PUT/DELETE /medical-records/:id`
- Fosters: `POST /fosters`, `POST /fosters/:id/complete|cancel`, `DELETE /fosters/:id`
- Donations: `POST /donations/:id/verify`, `GET /proofs/:filename`
- Admin: user CRUD and municipality/barangay CRUD

### Pagination

List endpoints are paginated **opt-in**. Without query parameters they keep
returning every matching document (backwards compatible). Send `page` and/or
`limit` to receive a `meta` object:

```
GET /animals?page=2&limit=20
{
  "animals": [...],
  "meta": {
    "page": 2,
    "limit": 20,
    "total": 45,
    "totalPages": 3,
    "hasNextPage": true,
    "hasPreviousPage": true
  }
}
```

`limit` is capped at 100. Pagination applies to animals, reports, adoptions,
donations, fosters, medical records, users, and notifications.

### File uploads

Send `multipart/form-data`:

| Endpoint               | Fields                                  | Result                       |
| ---------------------- | --------------------------------------- | ---------------------------- |
| `POST /uploads`        | `file`, optional `folder`               | `{ url, file }`              |
| `POST /uploads/multiple` | `files` (max 10), optional `folder`   | `{ urls, files }`            |
| `POST /uploads/avatar` | `file`                                  | `{ url, file, user }`        |

Allowed types: `jpg`, `jpeg`, `png`, `webp`, `gif`. Max 5 MB per file
(2 MB for avatars). The returned `url` can be stored in `images`,
`proofOfPayment`, `avatar`, etc.

### Email verification and password reset

- Registration sends a verification email and stores only a SHA-256 token hash.
- `POST /auth/forgot-password { email }` always returns the same generic
  response, whether or not the email exists.
- `POST /auth/reset-password { token, password }` consumes a one-hour token.
- Verification tokens last 24 hours.

When `SMTP_HOST` is blank **and** `NODE_ENV=development`, the verification/reset
link is also included in the JSON response (`verificationUrl` / `resetUrl`) and
printed to the server log, so the flow can be tested without an email provider.
In production, links are only delivered by email.

`REQUIRE_EMAIL_VERIFICATION` defaults to `false` so accounts created before
this feature existed are not locked out. Set it to `true` to reject login with
HTTP 403 `EMAIL_NOT_VERIFIED` until the user confirms their address (new
registrations will not be auto-logged-in). Admin-created users are marked
verified automatically.

### PayMongo webhook security

`POST /donations/webhook/paymongo` verifies the `Paymongo-Signature` header with
HMAC-SHA256 over `${timestamp}.${rawBody}` using `PAYMONGO_WEBHOOK_SECRET`
(5-minute timestamp tolerance). In production the endpoint refuses to process
events when the secret is not configured. In development it logs a warning and
accepts the payload so local testing remains possible.

### Business rules enforced

- Only cats and dogs are accepted.
- An adopter can keep at most **2 animals** through the system.
- Inquiry is only allowed for animals with status `available_for_adoption`.
- A report cannot be rescued twice, and reports cannot be assigned/rejected/
  closed after they reach a terminal state.
- Only active rescue-team members can be assigned a report.
- Adoption applications follow a strict state machine:
  `inquiry → application_submitted → approved → home_visit_scheduled →
  home_visit_completed → adopted`, with `rejected`/`cancelled` as terminal
  states. Steps cannot be skipped.
- Finalizing an adoption updates the animal to `adopted` and runs inside a
  MongoDB transaction (when supported) so concurrent requests cannot double
  adopt or exceed the 2-animal limit.
- Adoption applications can only be edited/cancelled by their owner (or staff/admin).
- Medical records automatically update `isVaccinated` / `isSpayedNeutered`.
- Fosters require an existing, non-adopted animal and an active user; an animal
  can only have one active foster at a time.
- Login, registration, password reset, resend-verification, public reports, and
  uploads are rate-limited.

---

## 5. Scripts

| Command              | What it does                              |
| -------------------- | ----------------------------------------- |
| `npm run dev`        | Start dev server with HMR                 |
| `npm run build`      | Compile production build into `build/`    |
| `npm start`          | Start compiled server (from `build/`)     |
| `npm run seed`       | Seed barangays + demo accounts            |
| `npm run db:indexes` | Create/update MongoDB indexes             |
| `npm run typecheck`  | TypeScript check                          |
| `npm run lint`       | ESLint                                    |
| `npm run format`     | Prettier write                            |
| `npm test`           | Japa unit + functional tests              |

The test suite covers token hashing, pagination, rate limiting, PayMongo
signatures, health/info routes, and auth input validation. Database-backed
flows need a running MongoDB to test end-to-end.

### Production build (local test)

```bash
npm run build
npm start
```

`npm start` runs `node build/bin/server.js`. The compiled server reads the same
environment variables as development; either export them or create
`build/.env`.

The build copies `public/` so uploaded files are served in production. Private
proofs live in `storage/proofs` and are only reachable through the authenticated
`GET /proofs/:filename` route.

### Deploy to Render (free tier)

This repository includes a `render.yaml` blueprint.

1. Push the repository to GitHub (`.env` is ignored; never commit it).
2. In Render: **New + → Blueprint**, connect the repository, and apply the
   blueprint.
3. Fill the secret environment variables Render prompts for:
   - `MONGODB_CONNECTION` – the Atlas connection string.
   - `APP_URL` – the frontend URL (`http://localhost:5173` for the demo).
   - `API_URL` – the Render URL, e.g. `https://carezone-api.onrender.com`.
   - Optional: `PAYMONGO_*` and `SMTP_*`.
4. In **MongoDB Atlas → Network Access**, allow Render. For a demo, add
   `0.0.0.0/0`; for production, restrict it to Render's egress IPs.
5. Deploy, then open `https://<service>.onrender.com/health`. It must return
   `{"status":"ok","database":"connected"}`.
6. Update `API_URL` (and `APP_URL` if the frontend moves) in the Render
   dashboard after the first deploy and redeploy.

### Point the local frontend at the deployed API

The browser must send the session cookie on every API request:

```js
fetch(`${import.meta.env.VITE_API_URL}/animals`, { credentials: 'include' })
```

Set `VITE_API_URL` to the Render URL (for example
`https://carezone-api.onrender.com`). Two things commonly break this:

- **The Origin must match exactly.** `http://localhost:5173` and
  `http://127.0.0.1:5173` are different origins. Add the one the browser
  actually uses to `CORS_ORIGINS` in Render.
- **Third-party cookies.** Because `localhost` and `onrender.com` are different
  sites, the browser treats the session cookie as third-party. Chrome may block
  it depending on the user's cookie settings. If login does not persist, proxy
  the API through the Vite dev server instead so the browser sees a same-origin
  request:

  ```js
  // vite.config.js
  export default defineConfig({
    server: {
      proxy: {
        '/api': {
          target: 'https://carezone-api.onrender.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
      },
    },
  })
  ```

  Then call the API with a relative base URL (`/api`) and `credentials: 'include'`.
  This avoids third-party cookie restrictions entirely. With a proxy you can
  also set `SESSION_SAME_SITE=lax`.

Free-tier warnings:

- The service sleeps after ~15 minutes of inactivity; the first request after
  that can take 30–60 seconds.
- The filesystem is **ephemeral**. Files uploaded to `public/uploads` or
  `storage/proofs` are lost on deploy/restart. Use Cloudinary/S3 or a paid
  persistent disk if uploads must survive.
- The in-memory rate limiter and SSE notification hub only work on a single
  instance. Fine for the free single-instance demo.
- Set `SESSION_SAME_SITE=none` only when the frontend and API are on different
  sites. It requires HTTPS (Render provides it).

---

## 6. Still missing / recommended next features

1. **Frontend / mobile app** – this repository is API-only. Email links assume
   frontend routes `/verify-email` and `/reset-password` exist.
2. **Soft deletes / audit trail** – deletes are permanent and not logged.
3. **Multi-instance infrastructure** – the SSE notification hub and rate
   limiter are in-memory. Use Redis pub/sub and a shared counter store when
   running more than one API instance.
4. **Public homepage stats** – `/stats/dashboard` requires login; add a small
   public summary endpoint if the landing page needs counts.
5. **Broader automated coverage** – add database-backed functional tests for
   the adoption, rescue, and donation workflows.
