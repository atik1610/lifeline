# Rebuild summary

The main reliability change is that MongoDB is now the source of truth. No demo blood requests, demo users, or browser-local funding records are inserted into the live interface.

## Core flows

1. **Registration and login:** Better Auth manages account creation, password verification, and sessions. The frontend obtains a short-lived JWT for the Express API.
2. **Request creation:** the API validates and inserts a request into `donationRequests`; the UI confirms publication only after a successful API response.
3. **Donor response:** the donor sees a real pending request, opens an explicit confirmation modal, and submits a real MongoDB ObjectId. The API atomically changes the request only if it is still pending and is not the donor's own request.
4. **Request lifecycle:** the requester, assigned donor, volunteer, and Admin have distinct status permissions. The API enforces these permissions, not just the UI.
5. **Admin operations:** all member lists, counts, content changes, and request lists are loaded from MongoDB. User roles and account status are checked on the server.
6. **Funding:** records are written only by a verified Stripe webhook after successful payment confirmation.

## Production verification

A successful source build does not prove a live deployment is correctly configured. The production hostname, MongoDB URI/database, Better Auth secret, Admin credentials, and Stripe secrets (if enabled) must be set in Vercel. Complete the production test checklist in `deployment.md`.
