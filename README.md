# BorrowHere — Phase 2 backend & production integration

BorrowHere Phase 2 keeps the supplied Phase 1 Next.js UI/UX and replaces browser-only marketplace state with production-oriented backend infrastructure.

The core flow is now real server-backed functionality:

**Users → Authentication → Listings → Search → Requests → Exchanges → Reviews → Profiles → Images**

with server-side authentication, authorization, validation, rate limiting, MongoDB persistence, Cloudinary image storage, structured logging, audit events, and security headers.

> Phase 2 is production-oriented, not a claim that the product is fully production-ready. Legal/compliance, payments, deeper trust & safety, phone/student-ID verification operations, realtime transport, and production load/security testing remain separate work.

## Stack

| Area           | Choice                                                                         |
| -------------- | ------------------------------------------------------------------------------ |
| Framework      | Next.js 16.3 App Router, React 19.2, TypeScript strict mode                    |
| Authentication | Better Auth 1.7 with MongoDB adapter                                           |
| Database       | MongoDB; transactions are required for booking/exchange integrity              |
| Images         | Cloudinary Node SDK; authenticated server upload proxy                         |
| Validation     | Zod schemas on every mutation/query boundary                                   |
| Email          | Resend for verification/password-recovery mail                                 |
| Styling        | Existing Phase 1 CSS/design system retained                                    |
| Client state   | Small cache over APIs; `localStorage` only for device UX and unfinished drafts |
| Tests          | Node test runner for domain/security regressions + documented staging matrix   |

## Why Better Auth instead of Clerk

Both were evaluated. Better Auth was selected because Phase 2 already has custom auth screens and MongoDB, and BorrowHere benefits from keeping identity/session records in its own database rather than introducing a hosted identity control plane. It supports email/password, Google OAuth, secure server-side sessions, verification and password recovery while avoiding a second custom password implementation.

Clerk remains a reasonable future alternative if managed identity operations and hosted UI become more important than direct data control.

## Project structure

```text
src/
  app/
    api/
      auth/[...all]/       Better Auth handler
      bootstrap/           initial public/private client hydration
      listings/            search/create/read/edit/delete/favorite/view
      requests/            create/list/read + controlled state transitions
      reviews/             completed-exchange-only reviews
      messages/            conversations + persisted messages
      profile/             current account/profile data
      people/              public profiles
      images/              validated Cloudinary upload/delete
      health/              database readiness
    ...                    Phase 1 page routes retained
  features/                Existing screen-level UI
  components/              Existing UI/layout/forms/listing/request components
  lib/
    server/
      auth.ts              Better Auth configuration
      db.ts                Mongo client reuse/timeouts
      models.ts            application collection models
      indexes.ts           production indexes + TTL index
      session.ts           session / verified-session guards
      validation.ts        server schemas
      rate-limit.ts        MongoDB-backed app limits
      cloudinary.ts        image inspection/upload/delivery/delete
      serializers.ts       public/private response projections
      audit.ts             important action audit events
      logger.ts            structured logs without secrets
    store/                 client cache + API-backed actions
    api/client.ts          consistent API envelope/error handling
    request-state.ts       controlled borrow lifecycle
    data/                  categories/locality/reference UI constants only

docs/
  PHASE2_AUDIT.md          Phase 1 audit and mock → real mapping
  TEST_PLAN.md             staging happy/malicious-path test matrix
  VERIFICATION.md          checks performed for this handoff
```

## Routes retained

All Phase 1 page routes are retained. `/reset-password` was added for account recovery.

Main user routes include:

- `/`, `/welcome`, `/search`
- `/items/[id]`, `/items/[id]/request`
- `/requests/[id]`, `/activity`
- `/messages`, `/messages/[id]`
- `/people/[id]`
- `/list`, `/list/published/[id]`
- `/profile`, `/profile/edit`, `/profile/listings`, `/profile/saved`, `/profile/reviews`, `/profile/settings`, `/profile/verification`
- `/login`, `/register`, `/forgot-password`, `/reset-password`

## Environment setup

Copy the example file:

```bash
cp .env.example .env.local
```

Required production variables:

```env
NEXT_PUBLIC_SITE_URL=https://borrowbox.example

MONGODB_URI=mongodb+srv://...
MONGODB_DB=borrowbox

BETTER_AUTH_URL=https://borrowbox.example
BETTER_AUTH_SECRET=<high-entropy-secret-at-least-32-bytes>

# Optional until Google OAuth is enabled
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

# Required for auth email delivery in production
RESEND_API_KEY=re_...
EMAIL_FROM="BorrowHere <noreply@your-verified-domain.example>"

# Required for image uploads in production
CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...
```

Never commit `.env.local` or production credentials. `.env.example` contains placeholders only.

## Local run

Requires Node.js 20.9+; Node 22 is recommended.

```bash
npm install
npm run dev
```

Then open `http://localhost:3000`.

For local MongoDB transaction testing, use a replica set. MongoDB Atlas is the easiest production/staging option because BorrowHere uses transactions to enforce booking/exchange integrity.

## Quality commands

```bash
npm test
npm run typecheck
npm run lint
npm run format:check
npm run build
```

CI runs the same checks on push/PR.

## Authentication & session security

- Better Auth owns password hashing/session/account/verification records.
- BorrowHere does not implement its own password hashing.
- Email/password registration/login/logout and password recovery are wired to Better Auth.
- Google OAuth is enabled when both Google credentials are configured.
- Session cookies use Better Auth defaults plus a BorrowHere prefix and secure cookies in production.
- CSRF/origin checks remain enabled.
- OAuth token encryption is enabled.
- Sensitive marketplace actions call `requireVerifiedSession()`.
- Session-derived user IDs are authoritative; APIs do not trust client-supplied `ownerId`, `borrowerId`, or reputation data.

## Authorization

Every private API re-authenticates and checks ownership/participation server-side.

Examples:

- only a listing owner can edit/delete a listing
- only that owner can accept/decline the listing's requests
- only the borrower can mark pickup/return steps assigned to the borrower
- only exchange participants can read/change a request
- only conversation participants can read messages
- favorites/profile changes are scoped to the current session
- reviews are derived from completed exchange participants, not a client-provided recipient

UI hiding/disabling is treated as usability only, never as the security boundary.

## MongoDB data model

Application-owned collections:

- `profiles`
- `listings`
- `favorites`
- `recentViews`
- `borrowRequests`
- `exchanges`
- `reviews`
- `conversations`
- `messages`
- `appRateLimits`
- `auditEvents`

Better Auth owns its authentication collections (users, sessions, accounts, verification and auth rate-limit data).

Application resources use public UUIDs. MongoDB `_id` values remain internal. Better Auth user IDs are treated as opaque identity keys.

## Borrow request state machine

The client cannot choose arbitrary statuses.

```text
PENDING
  ├─ owner decline → DECLINED
  ├─ borrower cancel → CANCELLED
  ├─ stale pickup date → EXPIRED
  └─ owner accept → ACCEPTED
       → owner ready → READY_FOR_PICKUP
       → borrower picked up → BORROWED
       → borrower requests return → RETURN_PENDING
       → owner completes → COMPLETED
```

Acceptance and request creation serialize on the listing inside MongoDB transactions. Overlapping accepted/active bookings are checked again within the transaction, so two concurrent accepts cannot both commit for the same item/date range.

## Listings & search

Listings are stored in MongoDB with ownership, pricing/deposit, availability, condition, approximate locality, image references, status, timestamps and booking version.

Search executes on the server and supports:

- text
- category
- price
- locality/distance where a supported approximate locality is known
- rating
- availability
- cursor pagination

Indexes cover text search, geospatial filtering, ownership/status, request overlap access patterns, conversations, reviews, favorites and rate-limit TTL cleanup.

The browser never fetches the entire listings database just to filter locally.

## Location privacy

BorrowHere stores locality/city and an approximate locality centroid for geo search. Exact residential coordinates are not stored or returned by these marketplace APIs.

Public serializers omit email, phone, session/auth records, secrets and MongoDB `_id` values.

## Images & Cloudinary

Uploads go through `/api/images` rather than exposing Cloudinary secrets to the browser.

Server checks include:

- authenticated + verified user
- 8 MB maximum upload
- JPEG/PNG/WebP allow-list
- extension check
- binary file-signature check (not only browser MIME)
- image dimensions / pixel limit
- per-user abuse limits
- owner-scoped Cloudinary folder

Cloudinary returns the durable public ID; MongoDB stores that ID and required dimensions. Delivery URLs use automatic format/quality transformations. Image deletion checks ownership and refuses to delete assets still referenced by live listings or request history.

SVG is intentionally not accepted.

## Reviews & reputation

A review can only be created after a completed exchange and only by one of its two participants. The recipient is derived server-side from the exchange. A unique `(exchangeId, authorId)` index blocks duplicates.

Rating/count are recomputed from persisted reviews in the same transaction, rather than accepting reputation values from the client. Completed lend/borrow/exchange counters are incremented transactionally when the exchange completes.

## Messaging

Messages and conversations are persisted in MongoDB. Conversation keys are derived from sorted participant IDs; reads/writes are authenticated, messages have a maximum length, read state is stored, and sends are rate-limited.

Realtime sockets/push transport are intentionally deferred; the current Phase 2 implementation is secure persisted messaging over API calls.

## Rate limiting

Two layers exist:

1. Better Auth database-backed limits for sign-in/sign-up/password operations.
2. Application limits stored in MongoDB for search, listings, requests, reviews, messaging, images, profile/favorites, reads and other abuse-sensitive endpoints.

No process-memory-only rate limiter is used, so limits can work across multiple app instances sharing MongoDB.

For production, deploy behind a trusted reverse proxy/CDN that normalizes the client-IP headers used by the app and validate that proxy behavior as part of staging security testing.

## API response & error model

Successful custom APIs return:

```json
{ "ok": true, "data": {} }
```

Errors return safe user-facing messages:

```json
{ "ok": false, "error": { "code": "...", "message": "..." } }
```

Internal stack traces/database/provider details are logged server-side rather than returned to clients. Custom API responses include an `x-request-id` and default to `Cache-Control: no-store` unless a route explicitly sets safe public caching.

## Security headers

`next.config.ts` configures:

- Content Security Policy
- HSTS in production
- `X-Content-Type-Options: nosniff`
- strict referrer policy
- frame denial / `frame-ancestors 'none'`
- restrictive Permissions Policy
- no `X-Powered-By`

The CSP allows only the origins required by the current application and Cloudinary image delivery. Re-evaluate it before adding analytics, realtime providers, payment gateways or other third-party scripts.

## Observability

The app includes:

- structured JSON-style application logs
- request IDs, status and duration for custom APIs
- audit events for important account/listing/request/review/message actions
- `/api/health` database readiness endpoint

Logs deliberately avoid cookies, passwords, email bodies, phone numbers and tokens.

External error tracking/APM is intentionally not hard-wired; add the production provider (for example Sentry/OpenTelemetry stack) during deployment without changing the domain model.

## Caching

Public bootstrap data has a short shared-cache window. Private/user-specific API data defaults to `no-store`.

Do not add shared caching to authenticated profile, favorites, messages, request/exchange or other user-specific responses.

## Deployment checklist

1. Provision production/staging MongoDB with transaction support and backups.
2. Configure all production environment variables in the hosting platform.
3. Create/verify the Resend sending domain and `EMAIL_FROM`.
4. Create the Cloudinary account/folder policy and verify upload quotas.
5. Configure Google OAuth callback URL: `https://<domain>/api/auth/callback/google` if Google sign-in is enabled.
6. Point `NEXT_PUBLIC_SITE_URL` and `BETTER_AUTH_URL` to the canonical HTTPS origin.
7. Deploy behind HTTPS/trusted proxy and validate forwarded client-IP behavior.
8. Run the malicious/happy-path matrix in `docs/TEST_PLAN.md` against staging.
9. Confirm indexes are created, `/api/health` is ready, auth email works and Cloudinary uploads work.
10. Connect production error tracking/monitoring and alerts.
11. Run `npm test`, typecheck, lint, format check and production build in CI.
12. Load-test search/messages/request transitions before calling the deployment production-ready.

## Intentionally deferred

Phase 2 does **not** add features merely because a backend exists. Deferred items include:

- real payments / deposits / refunds / webhooks
- push/email marketplace notifications beyond auth mail
- realtime socket messaging
- phone OTP and student-ID verification operations/admin workflow
- moderation/reporting/blocking system
- legal/compliance/business/trust research planned for Phase 3
- sophisticated fraud/risk scoring
- full malware scanning service for image uploads
- production error-tracking vendor configuration
- cross-region/scaling design beyond the current production-oriented baseline

## Handoff documents

- `docs/PHASE2_AUDIT.md` — Phase 1 audit and mock-to-real backend mapping
- `docs/TEST_PLAN.md` — full staging integration/security test matrix
- `docs/VERIFICATION.md` — checks completed in the handoff environment and known environment limitation
