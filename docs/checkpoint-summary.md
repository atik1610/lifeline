# Checkpoint summary

The assignment tracker contains 242 checkpoints. The project-local workbook has been reviewed against source files, available configuration, and build evidence. Its current status is **212 Done, 21 In Progress, and 9 Blocked**. “Done” means the local implementation exists; it does not mean that production deployment or every live flow has been verified.

## Verified locally

- The Next.js client and TypeScript API both compile with `npm run build`.
- The full Bangladesh locations file contains 64 districts and 497 upazila entries. The tracker’s source snapshot says 495; keep those two checkpoints In Progress until the discrepancy is reconciled.
- The public page uses Framer Motion, donor search has a print-to-PDF action, and the Admin request chart has daily, weekly and monthly ranges.
- The Admin content editor is backed by an Admin-only API route. A local Admin account was previously provisioned; its email and password are excluded from this shared document and workbook.
- Stripe Checkout and signature-verified webhook code exist, but no test key or successful sandbox payment is configured.

## Work still needed before deployment or submission

- Deploy the API and frontend, set production secrets/origins, and verify direct route reload, authentication persistence, CORS and client-to-API calls.
- Configure Stripe test credentials and webhook, then complete a sandbox payment. Add ImageBB credentials and implement/test the avatar upload flow if required.
- Connect and safety-review a real AI provider if the AI chatbot checkpoint is mandatory; the current assistant is a local FAQ.
- Reconcile the 497-upazila current dataset against the tracker’s 495-entry snapshot and review its listed design inspiration resources.
- Complete runtime checks for donor, volunteer, admin and blocked-user access; donation status transitions; and phone/tablet/desktop layouts.
- Create the requested client/server GitHub repositories and meaningful commit history. This folder is not currently a Git repository, and no commit history or URLs were fabricated.
- Add the actual deployment and repository URLs to the README and provide the Admin credentials privately. Rotate the weak demo password before public deployment.

## Local commands

From this folder run `npm install`, configure `server/.env` and `client/.env.local` from the example files, then run `npm run dev`. The web app uses port 3000 and the API uses port 4000. `npm run build` builds both workspaces.
