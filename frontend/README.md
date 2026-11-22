# Carezone Web

React + TypeScript + Vite frontend for the Carezone Adoption Center API.

It talks to the backend through Vite's dev proxy (`/api` → `http://localhost:3333`),
so the session cookie stays first-party and no CORS setup is needed in the browser.

## Run it

The easiest way — from the **project root**, one command starts both:

```powershell
npm install --prefix frontend   # first time only
npm run dev:all                 # API + this app together
```

It prints the addresses to open, including the Wi-Fi one for a phone. Open the
**Web app** address, not the API port.

### Or two terminals

```powershell
# terminal 1 - project root
npm run dev          # API on http://localhost:3333

# terminal 2 - this folder
cd frontend
npm install          # first time only
npm run dev          # app on http://localhost:5173
```

Open http://localhost:5173 and sign in with a seed account:

| Role     | Email                   | Password      |
| -------- | ----------------------- | ------------- |
| Admin    | admin@carezone.local    | Admin123!     |
| Staff    | staff@carezone.local    | Staff123!     |
| Rescuer  | rescuer@carezone.local  | Rescuer123!   |
| Official | official@carezone.local | Official123!  |
| Adopter  | adopter@carezone.local  | Adopter123!   |

## Open it on your phone (same Wi-Fi)

1. Find the PC's IPv4 address:

   ```powershell
   ipconfig
   ```

2. Start both servers. `npm run dev` here already listens on `0.0.0.0`.
3. On the phone, open `http://<PC-IP>:5173` (e.g. `http://192.168.68.136:5173`).

If the phone can't connect:

- Allow ports **5173** (frontend) and **3333** (API) through Windows Firewall.
  Run **PowerShell as Administrator**:

  ```powershell
  New-NetFirewallRule -DisplayName 'Carezone frontend (5173)' -Direction Inbound -Protocol TCP -LocalPort 5173 -Action Allow -Profile Private
  New-NetFirewallRule -DisplayName 'Carezone API (3333)' -Direction Inbound -Protocol TCP -LocalPort 3333 -Action Allow -Profile Private
  ```

- Make sure the Wi-Fi network is marked as **Private** in Windows
  (Settings → Network & Internet → Wi-Fi → your network).
- Sign-in from the phone requires the frontend origin to be allowed by the API.
  Add it to `CORS_ORIGINS` in the root `.env` and restart the backend:

  ```env
  CORS_ORIGINS=http://localhost:5173,http://192.168.68.136:5173
  ```

  If your router gives the PC a different IP later, update this line.

## Sign in with Google (OAuth)

The button on the sign-in card calls `GET /api/auth/google/redirect`. To make it
work you need a Google OAuth client — one-time setup:

1. Open <https://console.cloud.google.com/apis/credentials> and create (or pick)
   a project.
2. Configure the **OAuth consent screen** (External is fine; while the app is in
   "Testing", add your Gmail address under **Test users**).
3. **Create credentials → OAuth client ID → Web application**.
   - Authorized JavaScript origins: `http://localhost:5173`
   - Authorized redirect URIs: `http://localhost:5173/api/auth/google/callback`
4. Copy the client id and secret into the **root** `.env`:

   ```env
   GOOGLE_CLIENT_ID=...apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=...
   GOOGLE_CALLBACK_URL=http://localhost:5173/api/auth/google/callback
   ```

5. Restart the API (`npm run dev` in the project root). The Google button then
   redirects properly; until credentials are set it sends you back to
   `/login?error=google_not_configured`.

Behaviour:

- First Google sign-in creates an **adopter** account with a random password.
- If an account with the same email already exists, the Google id is linked to
  it and the email is marked verified.
- Deactivated accounts are refused.

> Google only allows `http://localhost` for local redirect URIs. The Google
> button therefore works at `http://localhost:5173`, **not** at
> `http://192.168.68.136:5173`. Password login works over Wi-Fi. To use Google
> from a phone you need HTTPS (a tunnel such as ngrok/cloudflared or a deployed
> domain) and must register that HTTPS redirect URI in Google Cloud.

## Email verification and password reset

Pages: `/register`, `/verify-email?token=...`, `/forgot-password`,
`/reset-password?token=...`.

Emails are sent through SMTP. With `SMTP_HOST` empty, links are written to the
API log and (in development) shown directly on the register/forgot-password
pages so you can test without a mail provider.

To send real email from a Gmail account:

1. Turn on **2-Step Verification** for the Google account.
2. Create an **App Password** (Google Account → Security → App passwords).
3. Fill the root `.env`:

   ```env
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_SECURE=false
   SMTP_USERNAME=yourname@gmail.com
   SMTP_PASSWORD=abcd efgh ijkl mnop
   MAIL_FROM_ADDRESS=yourname@gmail.com
   MAIL_FROM_NAME=Carezone Adoption Center
   ```

4. Optional: block sign-in until the address is verified.

   ```env
   REQUIRE_EMAIL_VERIFICATION=true
   ```

   The five demo accounts are already verified, so they still work. Newly
   registered or Google-created accounts must be verified first. If someone
   loses the email, signing in with the right password shows a
   **Resend verification email** button instead of letting them in.

   > If you start the API from a shell that already exports these variables,
   > the shell value wins over `.env`. Check with `$env:REQUIRE_EMAIL_VERIFICATION`
   > (PowerShell) or `echo $REQUIRE_EMAIL_VERIFICATION` (bash).

Gmail is fine for a demo/thesis (about 500 recipients per day); for production
use a transactional provider (Resend, SendGrid, Brevo) with proper SPF/DKIM.


## Scripts

| Command             | Description                                  |
| ------------------- | -------------------------------------------- |
| `npm run dev`       | Dev server with hot reload on port 5173      |
| `npm run typecheck` | TypeScript checks only (`tsc --noEmit`)      |
| `npm run build`     | Production build into `frontend/dist`        |
| `npm run preview`   | Serve the production build locally           |

## Where things live

```
src/
  main.tsx              app entry point
  App.tsx               session restore + screen/route switching
  api.ts                fetch wrapper (credentials: 'include') + API methods
  types.ts              TypeScript shapes matching the API responses
  components/AuthLayout.tsx  shared split-screen shell for signed-out pages
  components/Layout.tsx header, nav, user box
  pages/LoginPage.tsx   email sign-in, Google button, demo shortcuts
  pages/RegisterPage.tsx     adopter sign-up
  pages/VerifyEmailPage.tsx  /verify-email?token=...
  pages/ForgotPasswordPage.tsx /forgot-password
  pages/ResetPasswordPage.tsx  /reset-password?token=...
  pages/DashboardPage.tsx  stats cards + recent reports
  pages/AnimalsPage.tsx animal list with search/filters
  styles.css            all styling
```

## Notes

- `/animals` is public, everything else used here (`/auth/me`, `/stats/dashboard`,
  `/auth/logout`) needs a valid session.
- A 401 from the API automatically returns you to the login screen.
- The dev server serves `index.html` for unknown paths, so the email links
  (`/verify-email`, `/reset-password`) work locally. When hosting the production
  build, configure an SPA fallback to `index.html` for those routes.
- To point the proxy at another API host, run:
  `$env:API_PROXY_TARGET='http://127.0.0.1:3333'; npm run dev`
