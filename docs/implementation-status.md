# Rebuild implementation status

This is the rebuilt Lifeline codebase. The previous app used a single large client component, custom browser-history routing, demo records, and localStorage persistence for request data. The rebuilt source removes that mixed persistence model and separates UI, API, authentication, and database responsibilities.

## Implemented in source

- Next.js public homepage, request directory, request details, donor search, login, and registration.
- Responsive member dashboard with donor, volunteer, and Admin navigation.
- Request create, update, accept, cancel, and delete API workflows with server-side validation.
- Atomic pending-to-in-progress donor acceptance.
- MongoDB-backed overview counts and activity data.
- Admin user management, role changes, account blocking, and last-active-Admin safeguards.
- Admin homepage content editor.
- Automatic Admin bootstrap via private backend environment variables.
- Optional Stripe Checkout with signature-verified webhook persistence.
- Public API responses omit request and donor email addresses.
- Local development rewrites `/api/*` to the Express API.
- Vercel Services configuration for frontend and backend.

## Verification completed in the rebuild environment

- Server TypeScript production compilation: passed (`npm --workspace server run build`).
- Frontend strict TypeScript check: passed (`npx tsc --noEmit -p client/tsconfig.json`).
- Frontend Next.js production build: not completed. The uploaded archive contained only the Windows SWC binary; this Linux environment could not download the Linux SWC package because the npm registry was unreachable.
- Full clean dependency installation: not completed for the same offline registry limitation. The generated `package-lock.json` is included; install dependencies with `npm ci` on your machine or CI.

## Verification still required

A live MongoDB/Vercel integration test has not been run because production credentials are not available in this environment. Before public launch, run `npm ci` and `npm run build`, then complete the checks in `docs/deployment.md`.

In particular, test the deployed Better Auth cookie/JWT exchange against the exact production hostname, test a full request lifecycle using two separate accounts, and verify Admin bootstrap against the actual MongoDB database. Stripe remains optional and should remain disabled until its test-mode checkout and webhook are verified.
