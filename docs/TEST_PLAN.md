# Phase 2 verification plan

## Automated local regression tests

Run:

```bash
npm test
```

Current tests cover:

- request transition table and actor roles
- owner-only and borrower-only authorization helpers, including a stranger path
- calendar date validation across boundaries and impossible dates
- non-negative borrow cost calculations
- listing create schema not accepting `ownerId`
- listing update/delete ownership guards
- verified-session request transitions and transaction/double-booking guard presence
- completed-exchange review derivation and transactional reputation update
- binary image signature validation in addition to declared MIME type
- MongoDB-backed rate-limit implementation rather than process memory

## Staging integration matrix

Use isolated test accounts and a test MongoDB/Cloudinary project. Run both successful and malicious paths.

### Authentication

- Register with valid email/password; confirm session persists across reload.
- Confirm verification email is delivered and token expires as configured.
- Confirm password reset does not reveal whether an account exists.
- Confirm repeated invalid sign-ins hit Better Auth rate limits.
- Confirm Google OAuth creates/signs into the expected account and cannot link a different email unexpectedly.
- Confirm logout invalidates the active session.

### Authorization / IDOR

- Account B cannot PATCH or DELETE Account A's listing by public UUID.
- Account B cannot accept/decline Account A's incoming request.
- A third account cannot read or mutate a request between A and B.
- A third account cannot read a conversation thread by choosing either participant ID.
- A user cannot update another user's favorites/profile/review.
- Public profile responses contain no email, phone, auth token, session data, or MongoDB `_id`.

### Listings and validation

- Reject negative/non-integer price/deposit and unsupported enums/areas.
- Reject more than five image references.
- Reject image public IDs outside the authenticated user's Cloudinary folder.
- Delete a listing with pending requests and verify they become declined.
- Block deletion while an accepted/active exchange exists.

### Borrow requests / availability

- Reject past start dates, invalid calendar dates, end <= start, and >30-day ranges.
- Reject borrowing your own listing.
- Reject duplicate overlapping active requests from the same borrower.
- Reject new requests for dates already committed to an accepted/active exchange.
- Create two overlapping pending requests from different borrowers; accept them concurrently and verify only one can commit.
- Verify accepting one request declines other overlapping pending requests.
- Verify stale pending requests become expired and cannot later be accepted.
- Attempt each illegal state jump directly against the API and verify 409/403.

### Exchanges and reviews

- Walk accepted -> ready -> borrowed -> return pending -> completed with the correct actor at each step.
- Retry completion and verify exchange counters increment only once.
- Verify a review is impossible before completion.
- Verify only the two exchange participants can review.
- Verify each participant can review once; a duplicate review returns conflict.
- Verify recipient rating/count are recomputed from persisted reviews, not client input.

### Messaging

- Verify messages persist across sessions/devices.
- Verify read state changes only for the receiver.
- Send messages above the configured burst and verify rate limiting.
- Attempt message text above the server limit and verify validation failure.

### Images

- Upload valid JPEG, PNG, and WebP under limits.
- Reject oversized files, SVG/executable/polyglot attempts, mismatched extension/MIME/signature, and excessive dimensions/pixels.
- Verify one user cannot attach/delete another user's Cloudinary public ID.
- Verify deleting/removing a listing image does not destroy an asset referenced by request history.
- Discard a draft and verify its unused Cloudinary uploads are removed.

### Search / pagination / privacy

- Verify category, text, price, availability, rating, and distance filters execute server-side.
- Verify invalid cursor/filter values return safe validation errors.
- Verify result limits/cursors prevent unbounded reads across marketplace search, saved items, own listings, activity, conversation lists, message history and reviews.
- Verify API responses contain locality/rough distance only and never exact residential coordinates.

### Rate limits and abuse

- Exercise anonymous search/read rate limits from one trusted edge IP.
- Exercise per-user listing/request/review/message/image limits.
- Verify rate-limit counters work across two application instances against the same MongoDB.
- Verify unsafe browser requests with a foreign `Origin` or `Sec-Fetch-Site: cross-site` are rejected.

### Failure and observability

- Force MongoDB/Cloudinary/email failures in staging and verify users receive safe errors without stack traces/secrets.
- Verify every custom API response has an `x-request-id`.
- Verify structured logs contain method/path/status/duration but no tokens/cookies/email/phone.
- Verify important auth/listing/request/review/account events appear in `auditEvents`.
- Verify `/api/health` returns 503 when the database is unavailable and 200 when ready.
