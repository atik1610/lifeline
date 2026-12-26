# Lifeline — Blood Donation Network

Lifeline helps people in Bangladesh publish blood requests, find active donors, respond to requests, and coordinate with the requester. This is a cleaned-up rebuild of the original project with a clear separation between the public website, member workspace, and API.

## Stack

- **Frontend:** Next.js 15, React 19, TypeScript, CSS, Lucide icons.
- **Backend:** Express, TypeScript, Better Auth, JWT, Zod.
- **Database:** MongoDB Atlas.
- **Payments:** Stripe Checkout with server-side session creation, signed webhook verification, async-payment handling, idempotent funding records, and verified checkout-return reconciliation. Requires an eligible Stripe merchant account.
- **Deployment:** Vercel Services (Next.js frontend + Express API on one public origin).

## Run locally

Requirements: Node.js 20+ and npm.

From the repository root in VS Code Terminal:

```powershell
npm install
Copy-Item server/.env.example server/.env
Copy-Item client/.env.example client/.env.local
npm run dev
```

Open `http://localhost:3000`. The Express API listens on `http://localhost:4000`; check `http://localhost:4000/api/health`.

Before using authentication, edit `server/.env` and set:

- `MONGODB_URI` — your MongoDB Atlas connection string.
- `MONGODB_DB=lifeline` — database name.
- `BETTER_AUTH_SECRET` — a private random value at least 32 characters long.
- `BETTER_AUTH_URL=http://localhost:4000`.
- `CLIENT_ORIGIN=http://localhost:3000`.
- `CLIENT_APP_URL=http://localhost:3000`.
- `ADMIN_EMAIL` and `ADMIN_PASSWORD` — optional automatic Admin account. Use a unique password of at least 12 characters.

`server/.env` and `client/.env.local` are private and excluded from Git. Never put an Admin password or backend secret in a `NEXT_PUBLIC_*` variable.

If PowerShell blocks npm scripts, use `npm.cmd install` and `npm.cmd run dev`.

## Main features

### Public website
- Community homepage with live database totals and current pending requests.
- Public blood-request directory with blood group, district, and text filters.
- Donor search by blood group, district, and upazila.
- Request detail pages with private email fields excluded from public responses.

### Member workspace
- Donor registration and sign-in.
- Donor profile with blood group and Bangladesh location fields.
- Create, update, cancel, and delete eligible requests.
- Respond to another member's pending request through an explicit confirmation modal.
- View requests you created and requests you accepted.

### Volunteer and Admin workspace
- Real totals loaded from MongoDB; no demo requests are mixed into production views.
- Request review and status control.
- Admin-only member management, role changes, and account blocking.
- Protection against removing or blocking the last active Admin.
- Admin-only homepage content management.
- Verified contribution ledger and optional Stripe Checkout.

## Data integrity principles

- MongoDB is the source of truth for accounts, requests, content, and funds.
- LocalStorage is used only to retain the short-lived JWT access token; request and funding records are never stored as local demo data.
- A request is shown as published only after the API confirms that MongoDB inserted it.
- A donor response changes a request to `inprogress` only after the API confirms the atomic database update.
- Public request and donor-search responses do not expose email addresses.
- Blocked accounts cannot perform protected write actions.

## Admin setup

Set `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and optional `ADMIN_NAME` in the **backend** environment only. The API provisions the account on the first non-health API request and ensures its role is `admin`. The password is hashed using Better Auth's password utility. The plaintext password is never saved in MongoDB or logged. See [`docs/deployment.md`](docs/deployment.md).

## Build and run

```bash
npm run build
```

For local development, `npm run dev` starts the API and frontend together. To run separately:

```bash
npm run dev:server
npm run dev:client
```

## Important deployment note

The project is configured as two Vercel Services in one project. Import the repository root; do not configure `client` or `server` as the project root. Route `/api/*` to the Express service and all other paths to Next.js using the root `vercel.json`.

This ZIP contains source code and configuration only. It does not contain your real MongoDB URI, Admin credentials, Stripe secrets, or other private environment values. After deploying, run the checks in `docs/deployment.md` before using the production application.
