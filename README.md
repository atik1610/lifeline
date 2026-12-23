# Lifeline — Blood Donation Network

Lifeline connects blood donors with people who need an urgent donation. This project follows the supplied Assignment-10_CAT_0002 brief and its 242-checkpoint tracker.

## Run locally in VS Code

1. Install Node.js 20 or newer.
2. Open this folder (the one containing this `package.json`) in VS Code.
3. In Terminal → New Terminal, run:

   ```powershell
   npm install
   Copy-Item server/.env.example server/.env
   Copy-Item client/.env.example client/.env.local
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000). The API listens on [http://localhost:4000](http://localhost:4000); its health check is [http://localhost:4000/api/health](http://localhost:4000/api/health).

`server/.env` is required for the full stack. Set `MONGODB_URI` to your Atlas or local MongoDB URI, and set a private random `BETTER_AUTH_SECRET` with at least 32 characters. Never put server secrets in `client/.env.local` or any `NEXT_PUBLIC_*` variable. Keep both env files private; `.gitignore` excludes them.

If the browser reports a connection error, check that both the web and API processes started. If Next.js prints that port 3000 is already in use, stop the old `next dev` process or use the new port it prints; the configured dev servers use ports 3000 and 4000. If Atlas reports `querySrv ECONNREFUSED`, verify that the computer's DNS resolver can resolve the Atlas SRV record; the application cannot connect until DNS and Atlas network access are available.

PowerShell users who get a script-execution error can run `npm.cmd install` and `npm.cmd run dev`.

## Run frontend preview only

To run only the browser preview, use `npm run dev:client`. It can display local demo data without a database; account and API-backed features require the full stack above.

## Project structure

- `client/` — Next.js App Router application, public donor discovery, dashboards, chatbot and responsive styles.
- `server/` — Express API, MongoDB, Better Auth, JWT/role middleware, donations, users, funds, content and payments.
- `docs/` — setup, deployment and checkpoint notes.

## Key features

- Donor, Volunteer and Admin access roles.
- Blood request creation, public listing, private details and status lifecycle.
- Donor profile, request management and status filters.
- Admin user controls, request management, funding, dashboard statistics and home-page content editing.
- Volunteer request review, filters and status-only actions.
- Donor search by blood group and Bangladesh district/upazila.
- Stripe Checkout/webhook integration points and a donation FAQ assistant.

## Stack

Next.js, React, TypeScript, Tailwind CSS 4, DaisyUI 5, Express, Better Auth, MongoDB, Stripe, Recharts and Lucide React.

## Build

Run `npm run build` from this folder to build the Next.js client and type-check the API.

## Deployment and submission

This project has not been deployed and does not contain GitHub repository URLs. Admin credentials are intentionally omitted from tracked files and should be provided through the assignment's private channel. The reviewed local tracker is [`docs/Progress-Tracker-Updated.xlsx`](docs/Progress-Tracker-Updated.xlsx); its status totals distinguish locally implemented checkpoints from production or runtime work still open. See [`docs/checkpoint-summary.md`](docs/checkpoint-summary.md) and [`docs/implementation-status.md`](docs/implementation-status.md) for the evidence and remaining gaps.

Deployment configuration is in [`render.yaml`](render.yaml); follow [`docs/deployment.md`](docs/deployment.md) to connect Render and Vercel and set production environment variables.
