# BorrowHere Phase 2 deployment checklist

This document covers the infrastructure needed to deploy the Phase 2 code safely. It is intentionally provider-light except where the implementation already depends on MongoDB, Better Auth, Resend and Cloudinary.

## 1. Runtime

- Use Node.js 20.9 or newer.
- Deploy the Next.js application on a runtime that supports the Node.js Route Handler runtime used by the API routes.
- Configure HTTPS on the public domain before production traffic.
- Set `NEXT_PUBLIC_SITE_URL` and `BETTER_AUTH_URL` to the final HTTPS origin.
- Do not expose development environment files or source maps containing secrets.

## 2. MongoDB

Use MongoDB Atlas or another replica-set/sharded deployment that supports multi-document transactions.

Set:

```text
MONGODB_URI=...
MONGODB_DB=borrowbox
```

Operational requirements:

- restrict database network access to the application/runtime where practical
- use a dedicated least-privilege database user
- enable backups and test restoration
- monitor storage, connections, slow queries and transaction failures
- allow `src/lib/server/indexes.ts` to create required indexes during controlled deployment/startup, or create/verify the same indexes ahead of traffic
- verify the TTL index on `appRateLimits.expiresAt`

Do not run production request/exchange flows against a standalone MongoDB node because transactions are required for booking/exchange integrity.

## 3. Better Auth

Set a high-entropy `BETTER_AUTH_SECRET`; do not reuse a development value.

```text
BETTER_AUTH_URL=https://your-domain.example
BETTER_AUTH_SECRET=...
```

Validate in staging:

- registration
- verification email
- login/session persistence
- logout
- password reset
- expired/invalid verification and reset tokens
- auth rate limiting
- cookie `Secure`, `HttpOnly` and SameSite behavior over HTTPS

### Google OAuth (optional)

If enabled, set both:

```text
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
```

Create the production web OAuth client in Google Cloud and register the Better Auth Google callback URL for the production origin. Test account linking with both matching and non-matching emails before enabling publicly.

## 4. Resend

Verify the sender domain/address and set:

```text
RESEND_API_KEY=...
EMAIL_FROM="BorrowHere <noreply@your-domain.example>"
```

Test both verification and password-reset delivery. Do not log reset/verification URLs or tokens.

## 5. Cloudinary

Use a production Cloudinary environment and set server-side only:

```text
CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...
```

Confirm:

- API secret never appears in client bundles or public logs
- only JPEG/PNG/WebP uploads pass the server validator
- maximum byte/pixel/dimension rules work
- assets are created under `borrowbox/listings/<auth-user-id>/...`
- cross-user public IDs cannot be attached or deleted
- CDN URLs render through `next/image`
- deletion preserves assets still referenced by request history

Plan a later scheduled orphan cleanup for uploads abandoned before a listing/draft cleanup request reaches the server.

## 6. Security headers and origins

`next.config.ts` sets the current CSP and browser security headers. Before launch, review the deployed browser console/network behavior after adding any analytics, monitoring, realtime or other third-party origins. Do not weaken CSP globally just to silence a blocked resource; add only the exact required origin/directive.

Confirm foreign-origin browser mutation requests receive `403` and normal same-origin application requests continue to work behind the selected reverse proxy/CDN.

## 7. CI/CD release gate

Run on the exact commit/artifact being deployed:

```bash
npm install --no-audit --no-fund
npm test
npm run typecheck
npm run lint
npm run format:check
npm run build
```

The repository includes `.github/workflows/ci.yml` with these checks. A deployment should not proceed if any check fails.

For deterministic production builds, generate and commit a fresh `package-lock.json` from a successful networked install before formal release. Do not restore the old Phase 1 lockfile because it does not describe the Phase 2 dependency graph.

## 8. Staging before production

Run the full matrix in `docs/TEST_PLAN.md`, especially:

- IDOR/authorization attempts using three separate accounts
- concurrent overlapping request acceptance
- duplicate completion/review retries
- upload spoofing and cross-user asset attempts
- anonymous and authenticated rate limits across more than one app instance
- database/Cloudinary/email failure behavior
- pagination with enough records to cross every page boundary
- public API inspection for private fields and exact coordinates

## 9. Observability

The application emits structured request logs and audit events. In the deployment platform:

- retain application errors and request IDs long enough for incident investigation
- add an error-tracking/monitoring provider if required by operations
- alert on repeated 5xx responses, MongoDB connection failures and elevated latency
- monitor Cloudinary/Resend/provider usage and failures
- avoid ingesting cookies, authorization headers, passwords, email bodies or reset/verification links into logs

`/api/health` checks database readiness; wire it to platform health checks only if the platform's cadence is appropriate for the database.

## 10. Launch readiness

Before calling the product production-ready, verify all production credentials, backups, domains, HTTPS, OAuth callbacks, email delivery, image delivery, database indexes, error monitoring and the staging security matrix. Payments, phone/student verification, push transport, automated moderation and deeper legal/compliance work remain intentionally deferred.
