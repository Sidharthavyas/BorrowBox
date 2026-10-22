# Phase 2 audit and Phase 1 mapping

## Phase 1 audit summary

The supplied Phase 1 application was a polished Next.js App Router frontend with 22 page routes. Its UI state was centralized in the small external store under `src/lib/store`, while listings, people, and reviews were backed by local seed files. Login/register behavior, requests, favorites, messages, reviews, listing mutations, and recent views were browser-local. Search filtered the in-memory listing collection. Photo handling used a frontend upload seam rather than durable cloud storage.

The frontend already had useful integration seams: domain types, store actions, selectors, an image uploader abstraction, shared form validation, and separate feature screens. Phase 2 keeps those screen contracts and replaces the mock persistence beneath them.

## Route audit

Page routes now present (all Phase 1 routes retained, with `/reset-password` added for account recovery):

- `/welcome`
- `/`
- `/search`
- `/items/[id]`
- `/items/[id]/request`
- `/requests/[id]`
- `/people/[id]`
- `/list`
- `/list/published/[id]`
- `/activity`
- `/messages`
- `/messages/[id]`
- `/profile`
- `/profile/listings`
- `/profile/saved`
- `/profile/reviews`
- `/profile/settings`
- `/profile/edit`
- `/profile/verification`
- `/login`
- `/register`
- `/forgot-password`
- `/reset-password`

(The root `/` route is represented by `src/app/page.tsx`; API handlers are not included in this list.)

## Mock-to-real mapping

| Phase 1 surface       | Phase 1 source of truth                     | Phase 2 source of truth / enforcement                                                                         |
| --------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Authentication        | Local browser account/session behavior      | Better Auth + MongoDB sessions/accounts, secure cookies, email verification/recovery, optional Google OAuth   |
| Account/profile       | Local store and seed people                 | Better Auth user + `profiles` collection; private serializer only for current account                         |
| Listings              | Seed data + local mutations                 | `listings` collection with server-derived owner, validation, indexes, ownership checks                        |
| Search                | In-memory browser filter                    | MongoDB query/aggregation with text/category/price/distance/rating/availability + cursor limit                |
| Favorites             | Local store                                 | `favorites` collection with `(userId, listingId)` uniqueness and cursor-paged saved-items API                 |
| Recent activity/views | Local state                                 | `recentViews` plus persisted requests/messages                                                                |
| Borrow requests       | Local request objects                       | `borrowRequests` with server price/deposit snapshots and controlled transitions                               |
| Exchange lifecycle    | UI-only status changes                      | `exchanges` plus transaction-protected state changes                                                          |
| Double booking        | Client behavior                             | MongoDB transaction, listing serialization write, overlap query, competing pending decline                    |
| Reviews               | Static seed reviews                         | Completed-exchange-only `reviews`, unique author/exchange pair, derived reputation                            |
| Messages              | Local thread data / prototype auto behavior | `conversations` and `messages`, participant-derived keys, persisted read state, cursor paging and rate limits |
| Images                | Browser/local image seam                    | Authenticated Cloudinary server upload with signature/MIME/dimension checks and ownership namespace           |
| Location              | Locality names / rough client distance      | Locality-only profile/listing fields, approximate centroid GeoJSON, server query; no exact address            |
| Notifications         | Derived local events                        | Still derived in-app from real requests/messages and server-stored preferences; push transport deferred       |
| Settings              | Local settings                              | Notification preferences stored in profile; device reset clears only browser UX/drafts                        |

## Data model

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

Better Auth owns its authentication collections (including users, sessions, accounts, and verification records). Application documents reference Better Auth user IDs as opaque strings. Marketplace resources use separate public UUIDs, while MongoDB `_id` values stay internal.

## Client state after Phase 2

`localStorage` is no longer trusted for authenticated marketplace state. It keeps only:

- welcome/onboarding completion on that browser
- the currently selected browse locality
- unfinished listing drafts

On startup, `/api/bootstrap` hydrates the client cache from the server. Public users receive public listing/profile data only. Signed-in users also receive their private account projection, favorites, recent views, requests, notification preferences, and conversation summaries.

## Pagination boundaries

Potentially growing collections use bounded reads. Marketplace search, saved items, a member's own listings, request/activity history, conversation lists, message history and reviews all expose cursors. `/api/bootstrap` remains intentionally bounded because it is only an initial client cache warm-up; the dedicated screens fetch additional pages from their own APIs.

## Auth decision

Better Auth was chosen instead of Clerk for Phase 2. The decision favors direct control of identity/session data in BorrowHere's MongoDB, preservation of the existing custom auth screens, no duplicated password implementation, built-in email/password + OAuth flows, and a smaller provider dependency surface. Clerk remains a viable alternative if the product later values a hosted identity control plane and managed auth UI/operations more than direct data control.

## Data integrity decisions

- Price and deposit snapshots are calculated from the server-side listing at request creation.
- Client `ownerId`, `borrowerId`, `recipientId`, reputation counts, or status values are never accepted as authoritative mutation inputs.
- Request creation and acceptance serialize on the listing booking version, so a request cannot race into dates while another booking is being committed.
- Overlapping accepted bookings cannot be committed concurrently for the same listing/date range.
- Pickup and completion writes that change both request/exchange data use transactions.
- Exchange completion increments derived lend/borrow/exchange counts in the same transaction.
- Review creation and recipient rating recomputation use one transaction.
- Request history is retained; expired requests are status-updated instead of deleted by TTL.
- Listing deletion declines its pending requests but is blocked while an active exchange exists.
- Listing/request snapshot images are retained while historical requests still reference them.

## Security boundary

The UI can hide or disable actions for usability, but it is not a security boundary. The Route Handlers re-authenticate and re-authorize every private operation. Dynamic IDs are validated before database access. Public serializers deliberately omit email, phone, MongoDB IDs, secrets, and auth account/session records.
