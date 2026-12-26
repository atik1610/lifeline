# Lifeline deployment guide — Vercel Services

Lifeline is deployed as one Vercel project with two services sharing the same public domain:

- `client/` — Next.js frontend.
- `server/` — Express API entrypoint (`src/app.ts`).

The repository-root `vercel.json` routes `/api/*` to the API service and all other paths to the frontend service. Vercel Services are configured with a service root, and a backend entrypoint can be declared in the service definition. Read the current [Vercel Services documentation](https://vercel.com/docs/services) when changing this configuration.

## 1. Import the repository

1. Push the rebuilt source to your GitHub repository.
2. In Vercel, import the repository.
3. Keep the Vercel project Root Directory at the **repository root**.
4. Confirm that Vercel recognizes both `client` and `server` services from `vercel.json`.
5. Confirm the routing table sends `/api/*` to `server` and `/(.*)` to `client`.

Do not create separate Root Directory settings for the two services inside this project.

## 2. Add project environment variables

Add the following in **Vercel → Project → Settings → Environment Variables**. Use Production and Preview scopes intentionally; do not expose secrets to the browser.

| Variable | Required | Value |
|---|---:|---|
| `MONGODB_URI` | Yes | MongoDB Atlas connection string |
| `MONGODB_DB` | Yes | `lifeline` or the actual existing database name |
| `BETTER_AUTH_SECRET` | Yes | Private random secret, at least 32 characters |
| `BETTER_AUTH_URL` | Yes | `https://<your-production-domain>` |
| `CLIENT_ORIGIN` | Yes | `https://<your-production-domain>` |
| `CLIENT_APP_URL` | Yes | `https://<your-production-domain>` |
| `ADMIN_EMAIL` | Yes for automatic Admin | The Admin email address |
| `ADMIN_PASSWORD` | Yes for automatic Admin | Unique password, at least 12 characters |
| `ADMIN_NAME` | No | Defaults to `Lifeline Administrator` |
| `NEXT_PUBLIC_API_URL` | No | `/api`; this is the frontend default |
| `NEXT_PUBLIC_STRIPE_ENABLED` | No | `false` until Stripe is fully configured |
| `STRIPE_SECRET_KEY` | No | Stripe secret key; keep private |
| `STRIPE_WEBHOOK_SECRET` | No | Stripe webhook signing secret; keep private |

`ADMIN_EMAIL` and `ADMIN_PASSWORD` must both be set or both be omitted. Never place Admin credentials in `client/.env.local`, source code, Git, or any `NEXT_PUBLIC_*` variable.

For Preview deployments, set `BETTER_AUTH_URL`, `CLIENT_ORIGIN`, and `CLIENT_APP_URL` to the preview domain that you intend to test. Better Auth's cookie and issuer URLs must match the domain being used.

## 3. Admin bootstrap behavior

On the first API request other than the health check, the backend:

1. Connects to the configured MongoDB database.
2. Looks up the account matching `ADMIN_EMAIL`.
3. Creates the account through Better Auth if it does not exist.
4. Ensures the account has `role: "admin"` and `status: "active"`.
5. Synchronizes the Better Auth credential password with `ADMIN_PASSWORD` through Better Auth's password hashing utility.

The process is idempotent for a warm backend instance and can run again after a deployment. If `ADMIN_PASSWORD` is intentionally changed, update the Vercel variable and redeploy. The next API request will synchronize it.

## 4. Deploy and test

After all required environment variables are saved, redeploy the project.

Check the following in order:

1. Open `https://<your-domain>/api/health`. Expected response: `status: "ok"` and `database: "connected"`.
2. Open `/register`, create a regular donor, and verify in MongoDB that the role is `donor`.
3. Open `/login` and sign in using `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
4. Open `/dashboard`. The Admin workspace should show Members, All requests, Funding, and Homepage content.
5. Create a test blood request from the donor account. Confirm one document appears in `donationRequests`.
6. Sign in as a different donor and open `/donation-requests`. Respond to the test request. Confirm its status changes from `pending` to `inprogress` and donor identity is recorded.
7. Verify request completion/cancellation, user role changes, account blocking, and homepage content edits.
8. Reload `/dashboard` and `/dashboard/all-users` directly to verify route handling.

## 5. Stripe setup (optional)

Do not set `NEXT_PUBLIC_STRIPE_ENABLED=true` until both Stripe backend secrets are configured and tested in Stripe test mode.

Configure the Stripe webhook endpoint as:

`https://<your-domain>/api/payments/webhook`

Subscribe to `checkout.session.completed`. The backend records funding only after the webhook signature is verified and the Checkout Session has `payment_status: "paid"`. The webhook uses the Stripe session ID as an idempotency key.

## 6. Security and operations

- Keep MongoDB Atlas network access restricted to the intended deployment access pattern.
- Use a unique production `BETTER_AUTH_SECRET` and Admin password.
- Rotate any secret that was previously committed or shared in an archive.
- Do not manually insert fake donation requests to make dashboard totals appear non-zero.
- Keep Stripe disabled until checkout and webhook verification are complete.
- Test account blocking, role permissions, and all API error paths before announcing the site publicly.
