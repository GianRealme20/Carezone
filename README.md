# Carezone Adoption Center API

Mobile/web-based animal welfare system for stray cats and dogs in Iloilo City.
Built with **AdonisJS 6** + **MongoDB (Mongoose)**, with a React web app in
`frontend/`.

## Run it online (the real system)

The deployed app is **https://carezone-web.onrender.com**. Both the API and the
web app are deployed from this repository via `render.yaml`. The web host
rewrites `/api/*` to the API service, so the browser only ever talks to one
public host — that is what makes sign-in cookies and Google OAuth work on any
phone or browser without localhost.

You do **not** need any `localhost` command to use the system. To publish a
change, commit and push to `main`; Render rebuilds both services. Set
`MONGODB_CONNECTION`, `GOOGLE_CLIENT_ID`, and `GOOGLE_CLIENT_SECRET` once in the
Render dashboard (see the deployment section below).

If the public address ever changes, update `APP_URL`, `GOOGLE_CALLBACK_URL`,
and `CORS_ORIGINS` together, plus the redirect URI in Google Cloud Console.

---

## 1. Requirements

- Node.js 20+ (tested on Node 22)
- MongoDB running locally (or a MongoDB Atlas connection string)
- npm

---

## 2. Local development (optional)

This section is only for changing the code locally. The deployed system does
not use any of it.

```bash
npm install
```

`.env.example` is the **production** template. For a local copy, keep your
existing `.env` or copy it and replace the public URLs with local values:

```env
MONGODB_CONNECTION=mongodb://localhost:27017/carezone
APP_KEY=<generate with: node ace generate:key>
SESSION_DRIVER=cookie
APP_URL=http://localhost:5173
GOOGLE_CALLBACK_URL=http://localhost:5173/api/auth/google/callback
CORS_ORIGINS=http://localhost:5173
```

Optional integrations:

```env
# Frontend URL used in verification/reset links
APP_URL=http://localhost:5173
# Public URL of this API
API_URL=http://localhost:3333

# Optional: durable uploads. When all four are set, images and private proofs
# go to an S3-compatible bucket instead of the ephemeral local filesystem.
# Works with AWS S3, Cloudflare R2, DigitalOcean Spaces, MinIO, Backblaze B2, etc.
S3_BUCKET=
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=
S3_ENDPOINT=
S3_REGION=auto
# Optional: public base URL when the bucket serves files directly instead of
# through this API's /uploads route.
S3_PUBLIC_BASE_URL=
S3_FORCE_PATH_STYLE=false

# PayMongo (GCash). Leave the keys blank for the manual proof-of-payment flow.
PAYMONGO_SECRET_KEY=
PAYMONGO_PUBLIC_KEY=
PAYMONGO_API_URL=https://api.paymongo.com/v1
# Webhook signing secret from the PayMongo dashboard. Required in production.
PAYMONGO_WEBHOOK_SECRET=

# SMTP. When SMTP_HOST is blank, verification/reset links are printed to the
# server log instead of being emailed.
# Gmail: SMTP_HOST=smtp.gmail.com, SMTP_PORT=587, SMTP_PASSWORD=<app password>
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USERNAME=
SMTP_PASSWORD=
MAIL_FROM_ADDRESS=no-reply@carezone.local
MAIL_FROM_NAME=Carezone Adoption Center
# Set to true to block login until the email address is verified.
REQUIRE_EMAIL_VERIFICATION=false

# Google OAuth ("Continue with Google"). Leave blank to disable the button.
# Authorized redirect URI: http://localhost:5173/api/auth/google/callback
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_CALLBACK_URL=http://localhost:5173/api/auth/google/callback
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

### Web frontend (role-based workflows)

A React + TypeScript frontend lives in [`frontend/`](./frontend/README.md). It
contains the sign-in screen plus a workspace tailored to each role: role-aware
navigation, rescue reports, the adoption state machine, foster care, medical
records, donations, notifications, profile settings, and admin user/barangay
management. The demo role buttons on the login screen sign you in instantly.

Signed-out visitors can browse adoptable animals at **`/browse`** without an
account. Signed-in roles get actionable daily screens: rescuers verify reports
and record proof/notes, barangay officials verify reports, staff schedule home
visits and record vaccination/follow-up, adopters acknowledge visits and apply,
and donors can view/print receipts. Staff and admins also get inbox messaging,
a visit/vaccination calendar, and an audit log; admins can filter that log in
**Audit** from the sidebar.

**Start everything with one command** (from the project root):

```bash
npm install                 # first time only
npm install --prefix frontend  # first time only
npm run dev:all             # API + web app together
```

It prints the addresses to open:

```text
  Web app : http://localhost:5173
  Phone   : http://192.168.x.x:5173
  API     : http://localhost:3333
```

Open the **Web app** or **Phone** address. Do **not** open the API address in a
browser — it only returns JSON, it is not the sign-in page.

<details>
<summary>Prefer two terminals?</summary>

```bash
# terminal 1 — API
npm run dev

# terminal 2 — web app
npm run dev:web     # same as: npm --prefix frontend run dev
```

</details>

The frontend proxies `/api` to `http://localhost:3333`, so no CORS setup is
needed in the browser. To open it on a phone on the same Wi-Fi, visit
`http://<your-PC-IP>:5173`, and add that same origin to `CORS_ORIGINS` in `.env`
(see [`frontend/README.md`](./frontend/README.md) for firewall steps).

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
- `app/helpers/audit.ts` – records admin/staff actions in `AuditLog`
- `app/services/storage_service.ts` – local/S3-compatible upload storage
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

When `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and `S3_ENDPOINT`
are all set, uploads and proofs are written to an S3-compatible bucket instead.
Public images are returned through the normal `/uploads/*` URL (or
`S3_PUBLIC_BASE_URL` when configured); private proofs still require the
authenticated `/proofs/:filename` route. This is what makes uploads survive a
Render restart/deploy.

### Database collections (Mongoose models)

| Model            | Collection        | Used by                            |
| ---------------- | ----------------- | ---------------------------------- |
| `User`           | `users`           | auth, users, rescuers              |
| `Animal`         | `animals`         | animals, reports.rescue, adoptions |
| `Report`         | `reports`         | stray reports and rescue workflow  |
| `Adoption`       | `adoptions`       | adoption workflow                  |
| `Foster`         | `fosters`         | foster assignments                 |
| `MedicalRecord`  | `medicalrecords`  | vaccination / treatment records    |
| `Donation`       | `donations`       | monetary and in-kind donations     |
| `DonationReceipt`| `donationreceipts`| printed/recorded donation receipts |
| `Notification`   | `notifications`   | in-app notifications               |
| `Message`        | `messages`        | report/adoption coordination inbox |
| `AuditLog`       | `auditlogs`       | admin-visible action trail         |
| `Municipality`   | `municipalities`  | location data                      |
| `Barangay`       | `barangays`       | location data                      |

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
| GET    | `/auth/config`                        | Public feature flags           |
| POST   | `/auth/forgot-password`               | Request password reset email   |
| POST   | `/auth/reset-password`                | Set a new password with token  |
| GET    | `/auth/google/redirect`               | Start Google OAuth sign-in     |
| GET    | `/auth/google/callback`               | Google OAuth callback          |

The signed-out web app at **`/browse`** uses only the public animal and barangay
lists above. Animal photos are public; proof images are not.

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
- Messaging: `GET /messages`, `GET/POST /messages/:threadType/:threadId`
  (`threadType` is `report` or `adoption`). Threads are limited to the reporter/adopter
  and staff/admin; unread counts are tracked per user.

List/detail endpoints return only the caller's own records unless the caller is
staff/admin (donations, adoptions, fosters, reports).

### Staff / admin

- Animal records: `POST /animals`, `PUT/DELETE /animals/:id`
- Rescue: `POST /reports/:id/assign|verify|rescue|reject|close`, `POST /animals/:id/publish`
- Adoption: `POST /adoptions/:id/approve|schedule-visit|complete-visit|finalize|reject`,
  `PUT /adoptions/:id/records`, `POST /adoptions/:id/acknowledge-visit` (adopter)
- Vaccination: `GET /animals/vaccination-due`, `POST /animals/:id/vaccination`
- Calendar: `GET /calendar` (home visits, follow-ups, vaccination due dates)
- Medical records: `POST /medical-records`, `PUT/DELETE /medical-records/:id`
- Fosters: `POST /fosters`, `POST /fosters/:id/complete|cancel`, `DELETE /fosters/:id`
- Donations: `POST /donations/:id/verify`, `POST/GET /donations/:id/receipt`,
  `GET /proofs/:filename`
- Audit: `GET /audit` (admin only; filters by action/entity/actor/date)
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
  adopt or exceed the 2-animal limit. Finalization requires the adopter to
  acknowledge the completed home visit first.
- Adoption applications can only be edited/cancelled by their owner (or staff/admin).
- Report verification/rescue and donation receipt issuance are audited, and
  receipts are issued once per donation (repeat requests return the same receipt).
- Message threads are scoped to the related report/adoption; only the reporter/
  adopter and staff/admin can read or write them.
- Medical records automatically update `isVaccinated` / `isSpayedNeutered`.
- Fosters require an existing, non-adopted animal and an active user; an animal
  can only have one active foster at a time.
- Login, registration, password reset, resend-verification, public reports, and
  uploads are rate-limited.

---

## 5. Scripts

| Command              | What it does                              |
| -------------------- | ----------------------------------------- |
| `npm run dev`        | Start **only the API** (port 3333)        |
| `npm run dev:all`    | Start **API + web app** together          |
| `npm run dev:web`    | Start only the web app (port 5173)        |
| `npm run dev:stop`   | Free ports 3333 and 5173 (cleanup)        |
| `npm run build`      | Compile production build into `build/`    |
| `npm start`          | Start compiled server (from `build/`)     |
| `npm run seed`       | Seed barangays + demo accounts            |
| `npm run db:indexes` | Create/update MongoDB indexes             |
| `npm run typecheck`  | TypeScript check                          |
| `npm run lint`       | ESLint                                    |
| `npm run format`     | Prettier write                            |
| `npm test`           | Japa unit + functional tests              |

### The page will not open / port already in use

Development servers only exist while their terminal is open. Closing VS Code
shuts them down — that is normal, not a bug.

| Symptom                                                     | Fix                                                    |
| ----------------------------------------------------------- | ------------------------------------------------------ |
| `localhost:5173` says "can't reach this page"               | You started only the API. Run `npm run dev:all`        |
| `Port 5173 is already in use`                               | `npm run dev:stop`, then `npm run dev:all`             |
| `Cannot call users.findOne() before initial connection ...` | Old API process still alive. `npm run dev:stop` first   |
| Page works, then dies when you close VS Code                | Restart with `npm run dev:all`, or run it in a separate Windows Terminal window |

**Stopping cleanly:** press `Ctrl+C` once in the `dev:all` terminal and wait for
the `stopped` line before closing. If you already closed the window, run
`npm run dev:stop` to release the ports.

### Easiest on Windows: double-click it

| File                 | What it does                                            |
| -------------------- | ------------------------------------------------------- |
| `start-carezone.cmd` | Opens a window and starts API + web app                 |
| `stop-carezone.cmd`  | Stops anything left running on ports 3333 / 5173        |

Keep the black window open while you use the site. Closing that window stops
the website — that is expected. Because it is a normal window (not the VS Code
terminal), you can close VS Code and the site keeps running.

In VS Code you can also use **Terminal → Run Task…** →
`Carezone: start (API + web)` / `Carezone: stop (free ports 3333/5173)`.
These tasks live in `.vscode/tasks.json` (gitignored, local to your machine).

### The database is online

`MONGODB_CONNECTION` points at MongoDB Atlas, so the PC needs internet for
sign-in and every other database page. If your connection drops you will see
errors like `before initial connection is complete` or timeouts — the website
itself is fine. To work fully offline, install MongoDB Community locally and
set:

```env
MONGODB_CONNECTION=mongodb://localhost:27017/carezone
```

then re-run `npm run seed`.

**Keeping it alive while VS Code is closed:** run `npm run dev:all` in a normal
Windows Terminal / PowerShell window instead of the VS Code terminal. The
servers belong to that window, so the editor can close freely.

The test suite covers token hashing, pagination, rate limiting, PayMongo
signatures, health/info routes, auth input validation, and database-backed
workflows (rescue → animal/audit, adoption state machine with adopter
acknowledgement, donation receipts, and messaging/unread tracking). The
workflow tests create uniquely tagged users/records and delete them afterward;
they never truncate shared collections. A running MongoDB is required for those
tests.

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

This repository includes a `render.yaml` blueprint that creates two services:

- `carezone-api` – the AdonisJS API.
- `carezone-web` – the built React app. It rewrites `/api/*`, `/uploads/*`, and
  `/proofs/*` to the API, so the browser only ever talks to this host and the
  session cookie stays first-party.

1. Push the repository to GitHub (`.env` is ignored; never commit it).
2. In Render: **New + → Blueprint**, connect the repository, and apply the
   blueprint.
3. Fill the secret environment variables Render prompts for:
   - `MONGODB_CONNECTION` – the Atlas connection string.
   - `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` – the same values from your
     local `.env`. Without these, the online "Continue with Google" button is
     disabled.
   - `PAYMONGO_WEBHOOK_SECRET` and `PAYMONGO_SECRET_KEY` / `PAYMONGO_PUBLIC_KEY`
     if GCash is enabled.
   - `SMTP_*` if you want real verification/reset emails.
4. In **MongoDB Atlas → Network Access**, allow Render. For a demo, add
   `0.0.0.0/0`; for production, restrict it to Render's egress IPs.
5. Deploy, then open `https://carezone-api.onrender.com/health`. It must return
   `{"status":"ok","database":"connected"}`.
6. Open `https://carezone-web.onrender.com` — **that** is the website. Do not
   open the API URL in a browser.

#### Google sign-in online

The blueprint already sets these on the API service:

```env
APP_URL=https://carezone-web.onrender.com
GOOGLE_CALLBACK_URL=https://carezone-web.onrender.com/api/auth/google/callback
CORS_ORIGINS=https://carezone-web.onrender.com
SESSION_SAME_SITE=lax
```

In **Google Cloud Console → APIs & Services → Credentials → your OAuth client**:

1. Authorized JavaScript origins: `https://carezone-web.onrender.com`
2. Authorized redirect URIs:
   `https://carezone-web.onrender.com/api/auth/google/callback`
3. If the consent screen is still in **Testing**, add each Google account that
   will sign in under **Test users** — otherwise Google blocks it with 403.

Wait for both Render services to finish deploying, then try the button at
`https://carezone-web.onrender.com`. Your local `.env` keeps using
`http://localhost:5173`; the deployed service uses its own Render environment
variables. If you attach a custom domain later, replace every
`carezone-web.onrender.com` URL above with that domain and redeploy.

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
- The filesystem is **ephemeral**. Without the `S3_*` variables, files uploaded
  to `public/uploads` or `storage/proofs` are lost on deploy/restart. Set the
  `S3_*` variables (R2/S3/Spaces/B2/MinIO) so uploads survive restarts.
- The in-memory rate limiter and SSE notification hub only work on a single
  instance. Fine for the free single-instance demo.
- Messaging and coordination are stored in MongoDB, but live unread updates
  currently require polling/notifications rather than a shared push bus.
- Set `SESSION_SAME_SITE=none` only when the frontend and API are on different
  sites. It requires HTTPS (Render provides it).

---

## 6. Still missing / recommended next features

1. **Native mobile app** – the responsive web frontend covers the role
   workflows; a native app would need its own build and store release.
2. **Live shelter pilot** – the workflows are implemented and tested in code,
   but they still need to be validated with a real shelter client.
3. **Multi-instance infrastructure** – the SSE notification hub and rate
   limiter are in-memory. Use Redis pub/sub and a shared counter store when
   running more than one API instance.
4. **Public homepage stats** – `/stats/dashboard` requires login; add a small
   public summary endpoint if the landing page needs counts.
