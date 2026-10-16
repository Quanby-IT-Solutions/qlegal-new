# Quanby Legal — DMS Notarization Integration API

Integration guide for an external **Document Management System (DMS)** that runs Quanby Legal (QLegal) electronic notarization — **REN** (Remote Electronic Notarization) and **IEN** (In-person Electronic Notarization) — from inside the DMS interface.

| Item | Value |
|------|-------|
| Base path | `{host}/api/v1` |
| Content type | `application/json` (uploads: `multipart/form-data`) |
| Auth | Partner API key + per-user token (see [§3](#3-authentication)) |
| Money | Philippine peso, integer `…Php` fields |
| Timestamps | ISO-8601 strings (UTC, e.g. `2026-10-01T02:00:00.000Z`) |
| IDs | Opaque strings — never parse them |

> **Read [§0](#0-integration-readiness) and [§3](#3-authentication) first.** Every notarization endpoint below is also used by the QLegal web app. The DMS calls them from its backend with a partner API key plus a per-user token ([§3.3](#33-partner-api-delegated-access)).

---

## Table of contents

0. [Integration readiness](#0-integration-readiness)
1. [Concepts](#1-concepts)
2. [Conventions and errors](#2-conventions-and-errors)
3. [Authentication](#3-authentication)
4. [User onboarding on QLegal (register, sign in, KYC, liveness)](#4-user-onboarding-on-qlegal)
5. [Upload documents](#5-upload-documents)
6. [Document review requests (request → quote → accept)](#6-document-review-requests)
7. [Payment](#7-payment)
8. [IEN flow (in-person) — live and pre-signed](#8-ien-flow-in-person)
9. [REN flow (remote video)](#9-ren-flow-remote-video)
10. [Signing links](#10-signing-links)
11. [Results: notarized documents](#11-results-notarized-documents)
12. [Cancel, reject, reschedule](#12-cancel-reject-reschedule)
13. [Status tracking](#13-status-tracking)
14. [Enum reference](#14-enum-reference)
15. [Steps that must happen in a browser](#15-steps-that-must-happen-in-a-browser)
16. [Checklist for integrators](#16-checklist-for-integrators)

---

## 0. Integration readiness

| Capability | Status | Notes |
|---|---|---|
| Register / sign in / KYC / liveness on QLegal | **Available (QLegal web app)** | Users do this on QLegal ([§4](#4-user-onboarding-on-qlegal)). |
| Upload, request, quote, pay, accept, IEN, REN endpoints | **Available (user session)** | Documented below. |
| Server-to-server auth for the DMS acting on behalf of a user | **Available** | Partner key (`notarization` scope) + per-user token ([§3.3](#33-partner-api-delegated-access)). |
| Creating the DMS account when a user registers on QLegal | **Available** | Referral link + `user.registered` webhook ([§3.4](#34-account-linking)). |
| Linking an existing QLegal account to the DMS | **Available** | `/connect` consent page ([§3.4](#34-account-linking)). |
| Reading a linked user's KYC / liveness status from the DMS backend | **Available** | `GET /partner/users/{userId}` and the `user.identity-updated` webhook. |
| Outbound webhooks to the DMS | **Available** | HMAC-signed, retried ([§3.5](#35-webhooks)). |
| Embedding QLegal pages (video room, lobby) in a DMS iframe | **Blocked** | QLegal sends `X-Frame-Options: DENY`. Open QLegal pages in a new tab/window ([§15](#15-steps-that-must-happen-in-a-browser)). |

### Auth model in one paragraph

A QLegal admin issues the DMS a **partner API key** (`qleg_live_…`) with the `notarization` scope and a webhook URL. When a user registers on QLegal from a DMS referral link, QLegal pushes a `user.registered` webhook to the DMS containing the user's profile and a **user token**. The DMS stores the token and calls every notarization endpoint in this guide with the partner key and the user token. Payloads are the same as for a browser session.

---

## 1. Concepts

### 1.1 Actors

| Actor | QLegal role | Does what |
|---|---|---|
| **Client / principal** | `client` | Uploads documents, requests notarization, pays, accepts the quote, signs. |
| **ENP** (Electronic Notary Public) | `enp` | Claims or receives the request, sends the quote, plots signature fields, notarizes and seals. |
| **Witness / extra principal** | any QLegal account | Invited by email; attests or signs. Needs their own QLegal account + KYC. |
| **Secretary** | `secretary` | Acts for ENPs in their firm (send quote, prepare signing). Cannot reject. |

Every account is a `client` by default. A user becomes `enp` only after finishing ENP onboarding and certification.

### 1.2 Notarization modes (`sessionMode`)

| Value | Name | How it runs |
|---|---|---|
| `remote` | **REN** | Live video meeting (LiveKit) between ENP and signers. Online payment required. |
| `in_person` | **IEN** | Signers are physically with the ENP. Uses the **QuickSign** queue; each party signs through a per-party link. Cash allowed. |
| `hybrid` | Hybrid | Video meeting; each signer chooses to appear in person or on video. Follows the REN rules for payment. |

### 1.3 Signing modes (`signingMode`) — unsigned vs pre-signed

| Value | Meaning | Signers |
|---|---|---|
| `live` | **Unsigned** document. The principal(s) sign during the notarial act, then the ENP seals. | 2–10: exactly one `enp`, at least one `principal`, optional `witness`. |
| `pre_signed` | **Pre-signed** document. The principal already signed it. Principals/witnesses *attest* (no e-signature); the ENP seals. | 1–10: exactly one `enp`, **no** `principal`, optional `witness`. |

- The **ENP sets `signingMode` per document when sending the quote**. A value sent by the client at upload is overwritten.
- `pre_signed` is only honored for `acknowledgment` and `oath_affirmation`. For `jurat`, `copy_certification` and `signature_witnessing` QLegal forces `live`.
- If any document in a request is `pre_signed`, the request-level `signingMode` is `pre_signed`.

### 1.4 End-to-end lifecycle

```text
 Client (DMS)                          ENP (DMS)                     QLegal
 ─────────────                         ─────────                     ──────
 1. Upload files  ─────────────────────────────────────────────────▶ fileObjectId
 2. Create review request ─────────────────────────────────────────▶ status=pending (directed)
                                                                     status=open    (open pool)
                                       3. Claim (open pool only) ──▶ status=pending
                                       4. Send quote ──────────────▶ status=quote_sent
                                                                     (+ staging appointment if fee > 0)
 5. Pay (wallet) / choose cash (IEN) ──────────────────────────────▶ appointment=confirmed
 6. Accept quote ──────────────────────────────────────────────────▶ status=approved
                                                                     approvedPath=quicksign (IEN)
                                                                     approvedPath=meeting   (REN/hybrid)
 7a. IEN: ENP prepares + plots → finalize → signing links → sign → seal → ENB → done   (§8)
 7b. REN: lobby checks → video room → plot → sign → ENB → ENP ends session → done      (§9)
 8. Download notarized PDF ────────────────────────────────────────▶ (§11)
```

### 1.5 Review request status machine

```text
create (enpId given) ─────────────▶ pending
create (no enpId)    ─────────────▶ open ──claim──▶ pending
pending | quote_sent ─send-quote──▶ quote_sent          (re-quoting allowed)
quote_sent ─pay + accept-quote────▶ approved
quote_sent ─online payment (REN/hybrid)──▶ approved     (payment auto-approves)
pending | quote_sent ─reject / decline-quote / cancel──▶ open   (released to pool; previous ENP excluded)
open (unassigned) ─cancel─────────▶ cancelled
```

`rejected` and `declined` exist in the enum but are not written by the current flow; releases go back to `open`.

---

## 2. Conventions and errors

### 2.1 Requests

- Path parameters are in the URL (`/document-review-requests/{id}`); the same `id` is not repeated in the body.
- `GET` inputs go in the query string; `POST`/`PUT`/`PATCH` inputs are a JSON body.
- Unknown fields are ignored. Optional fields may be omitted.

### 2.2 Error body

Errors use the oRPC error shape:

```json
{
  "defined": false,
  "code": "BAD_REQUEST",
  "status": 400,
  "message": "Only pending or quote-sent requests can receive a quote",
  "data": {}
}
```

| HTTP | `code` | Typical cause |
|---|---|---|
| 400 | `BAD_REQUEST` | Validation failure or wrong state (message explains). |
| 401 | `UNAUTHORIZED` | No / expired session. |
| 403 | `FORBIDDEN` | Wrong role, not the owner, KYC not verified, `MFA required`. |
| 404 | `NOT_FOUND` | Unknown id, or not visible to the caller. |
| 409 | `CONFLICT` | Race lost (e.g. another ENP claimed the upload). |
| 413 | — | Uploaded file too large. |
| 429 | — | Rate limit. Back off and retry. |
| 503 | `SERVICE_UNAVAILABLE` | Dependency down (video, payment provider). |

QuickSign errors add a machine-readable code at `data.quicksign.code`:
`DC_PROJECT_CREATE_FAILED`, `DC_PROJECT_EXPIRED`, `DC_SIGNER_FAILED`, `DC_POPUP_BLOCKED`, `INVALID_STATE`, `FILE_NOT_ACCESSIBLE`, `SIGNER_NOT_REGISTERED`.

Show `message` to the user; it is written for end users.

---

## 3. Authentication

### 3.1 Browser session cookie (QLegal web app; testing only for the DMS)

| Endpoint | Purpose |
|---|---|
| `POST /api/v1/auth/sign-in/email` `{ email, password }` | Starts a session; sets the session cookie. |
| `GET  /api/v1/auth/get-session` | Returns the current session/user. |
| `POST /api/v1/auth/sign-out` | Ends the session. |
| `GET  /api/v1/email/mfa/status` | Whether the session still needs the email OTP. |
| `POST /api/v1/email/mfa/request` | Emails a 6-digit OTP (valid 5 minutes). |
| `POST /api/v1/email/mfa/verify` `{ otp: "123456" }` | Completes MFA for the session. |

- Cookie: `__Secure-better-auth.session_token` (production) / `better-auth.session_token` (local). HttpOnly, `SameSite=Lax`, 7-day sliding lifetime.
- **Email MFA is on by default.** Until the OTP is verified, every notarization endpoint returns `403 MFA required`.
- The cookie is `SameSite=Lax`, so a DMS **web page** cannot reuse a QLegal browser session via cross-site `fetch`. Only a DMS **server** holding the cookie value can call the API.
- Auth routes are rate-limited at the edge to about 10 requests/minute per IP.

### 3.2 Integration API key (existing, read-only)

`Authorization: Bearer qleg_live_…` with scope `enps:read` works only for `GET /external/enps` and `GET /external/enps/{id}`. See [external-enp-api.md](./external-enp-api.md). Use it to populate an ENP picker in the DMS and to check an ENP's `identityStatus` / `certificateStatus` / `scCommissionStatus`.

### 3.3 Partner API (delegated access)

**Setup (QLegal admin → Admin → Integration API keys):** create a key with the `notarization` scope and set:

| Setting | Purpose |
|---|---|
| Webhook URL | HTTPS endpoint on the DMS that receives events ([§3.5](#35-webhooks)). Required for the registration push. |
| Webhook secret (`whsec_…`) | Shown once on create / rotate. Used to verify signatures. |
| Redirect URIs | Only needed for the `/connect` flow ([§3.4](#34-account-linking)). Exact-match, HTTPS. |

The key's **client id** (shown in the admin list) is the value used in referral links.

**Calling notarization endpoints as a user:** send both headers on any endpoint in §4–§12:

```http
X-Api-Key: qleg_live_…                 # or Authorization: Bearer qleg_live_…
X-Qlegal-User-Token: qlu_…             # from user.registered or POST /partner/oauth/token
```

- The request runs as that user, with MFA already satisfied. Role and KYC checks still apply (e.g. `403` if the user is not KYC-verified).
- Only notarization routes are allowed: document review requests, file uploads for notarization, QuickSign, appointments, sessions, wallet (except refunds), tokens, signed/verify, and read-only registry / profile routes. Other routes (auth, admin, settings, MFA) return `403`.
- Rate limit: 600 requests/minute per linked user → `429`.
- QLegal never sets cookies on these responses.
- `401` means the token is invalid or the link was revoked (by the user in QLegal Settings → Connected apps, by an admin, or by the DMS). Ask the user to link again.

**Partner endpoints** (partner key only, no user token):

| Method | Path | Purpose |
|---|---|---|
| POST | `/partner/oauth/token` `{ code, redirectUri }` | Exchange a `/connect` code → `{ userToken, user }` |
| GET | `/partner/users?page=0&limit=50` | Linked users → `{ items: LinkedUser[], total, page, limit }` |
| GET | `/partner/users/{userId}` | One linked user (KYC / liveness status) |
| POST | `/partner/users/{userId}/unlink` | Revoke the link and its token |
| GET | `/partner/webhooks/deliveries?status=failed&limit=50` | Recent webhook deliveries (debugging) |
| POST | `/partner/webhooks/test` | Send a `partner.ping` → `{ deliveryId }` |

`LinkedUser` object:

```json
{
  "userId": "usr_…",
  "email": "juan@example.com",
  "name": "Juan Dela Cruz",
  "role": "client",
  "identityStatus": "verified",
  "identityVerifiedAt": "2026-10-01T02:00:00.000Z",
  "identityLastExpiredAt": null,
  "dailyLivenessValidForDate": "2026-10-01",
  "dailyLivenessComplete": true,
  "linkedAt": "2026-09-30T08:00:00.000Z",
  "lastUsedAt": "2026-10-01T02:05:00.000Z"
}
```

### 3.4 Account linking

**A. Register from the DMS (recommended; no consent screen).** Send the user to:

```text
{QLEGAL_WEB}/register?partner=<clientId>
{QLEGAL_WEB}/login?partner=<clientId>       # user already has a QLegal account
```

After the user signs up (email, Google, or after email verification) or signs in, QLegal links the account to the DMS and immediately sends `user.registered` to the webhook URL:

```json
{
  "id": "whd_…",
  "event": "user.registered",
  "createdAt": "2026-09-30T08:00:00.000Z",
  "userId": "usr_…",
  "data": {
    "user": { "…": "LinkedUser object (§3.3)" },
    "userToken": "qlu_…"
  }
}
```

Create or update the DMS account keyed on `data.user.userId` (and match by `email` if needed), and store `userToken` encrypted. The token is sent only in this event; QLegal does not keep a readable copy. The referral is remembered in the browser for 24 hours. If the user is already linked, nothing is sent again.

**B. Link an existing account (`/connect`, OAuth-style).** Register a redirect URI on the key, then open:

```text
{QLEGAL_WEB}/connect?client_id=<clientId>&redirect_uri=<registered URI>&state=<random>
```

The user signs in, sees what the DMS can do, and approves. QLegal redirects to `redirect_uri?code=…&state=…` (or `?error=access_denied`). Within 10 minutes, exchange the code once with `POST /partner/oauth/token`. Linking again issues a new token and invalidates the old one.

### 3.5 Webhooks

QLegal `POST`s JSON to the key's webhook URL:

```http
Content-Type: application/json
X-Qlegal-Event: user.identity-updated
X-Qlegal-Delivery: whd_…                     # unique; use for idempotency
X-Qlegal-Signature: t=1759219200,v1=5f2c…    # HMAC-SHA256
```

Body: `{ id, event, createdAt, userId, data }`.

**Verify the signature** by computing `hex(HMAC_SHA256(webhookSecret, "<t>.<raw body>"))`. Compare it with `v1` in constant time, and reject if `t` is more than 5 minutes old:

```ts
import { createHmac, timingSafeEqual } from "node:crypto"

function verify(rawBody: string, header: string, secret: string) {
  const parts = Object.fromEntries(header.split(",").map(p => p.split("=")))
  const expected = createHmac("sha256", secret).update(`${parts.t}.${rawBody}`).digest("hex")
  const fresh = Math.abs(Date.now() / 1000 - Number(parts.t)) < 300
  return fresh && timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1 ?? ""))
}
```

**Delivery:** any `2xx` within 10 seconds counts as success. Other results are retried with exponential backoff (30 s, 1 min, 2 min, … capped at 6 h) for up to 8 attempts. Events may arrive more than once or out of order. Dedupe by `X-Qlegal-Delivery` and re-read state from the API when order matters.

| Event | `data` |
|---|---|
| `user.registered` | `{ user, userToken }` ([§3.4](#34-account-linking)) |
| `user.identity-updated` | `{ user, previousIdentityStatus }`: KYC status changed (verified, expired, rejected…). Checked every ~2 minutes. |
| `document-review.open` / `.pending` / `.updated` | Review request changes |
| `appointments.pending` / `.updated` / `.payment-updated` | Appointment / payment changes |
| `appointments.meeting-document-added` / `-removed` | REN document list changed |
| `session.meeting-signing-updated`, `session.enb-signing` | REN signing / ENB progress |
| `wallet.topup-updated` | Wallet top-up status |
| `partner.ping` | Test event |

Non-user events carry the same payload that the QLegal web app receives in real time. Treat them as "something changed" signals and fetch the resource ([§13](#13-status-tracking)).

---

## 4. User onboarding on QLegal

Registration, sign-in, KYC and liveness **always happen on the QLegal web app**. They depend on the HyperVerge SDK, camera, and geolocation inside QLegal pages and cannot run through the API.

### 4.1 Pages to link to from the DMS

| Step | URL on `{QLEGAL_WEB}` | Who |
|---|---|---|
| Register | `/register` | Everyone |
| Sign in | `/login` | Everyone |
| Email OTP | `/mfa` | Everyone (after sign-in) |
| Identity verification (KYC: government ID + face match) | `/profile?focus=kyc` | Clients, witnesses |
| Daily liveness | `/profile?focus=liveness` | Clients and ENPs (once per day, Asia/Manila) |
| ENP onboarding (profile, KYC, course, certificate) | `/onboarding` | Notaries |

Open these in a **new tab or window**. Add `?partner=<clientId>` to `/register` and `/login` so the account is linked to the DMS ([§3.4](#34-account-linking)). After the user finishes KYC, the DMS receives `user.identity-updated`, or it can read `GET /partner/users/{userId}`.

### 4.2 What each actor must complete before notarizing

| Requirement | Client | ENP | Witness / extra signer |
|---|---|---|---|
| QLegal account + email OTP | Required | Required | Required |
| KYC `identityStatus = verified` | Required to **create** a request | Required to **send quote / reject / start session** | Required to join / sign |
| Government ID not expired | Required | Required | — |
| Daily liveness | Required for REN lobby | Required for REN lobby | Per-appointment liveness in lobby |
| Certified + active SC commission | — | Required | — |
| Qredits (session tokens) | — | Enough for the session (checked at claim and quote) | — |

KYC stays valid until the government ID used for verification expires; after that the user must verify again.

### 4.3 Check a user's verification status

```http
GET /api/v1/profile/me
```

Called **as the user**. Relevant fields:

| Field | Values / meaning |
|---|---|
| `role` | `client`, `enp`, `secretary`, … |
| `identityStatus` | `unverified` \| `pending` \| `verified` \| `rejected` |
| `identityLastExpiredAt` | Set when a previous verification lapsed |
| `dailyLivenessRequired`, `dailyLivenessComplete`, `dailyLivenessValidForDate` | Today's liveness |
| `governmentIdValidation` | `{ status: active \| expiring \| blocked, daysRemaining, blocked, blockReason }` |
| `commissionValidation` | ENP commission state |
| `activeContext` | `personal` \| `firm` |

Liveness only:

```http
GET /api/v1/sessions/liveness/daily/status
→ { "isVerified": true, "verifiedAt": "…", "transactionId": "…" }
```

For **ENPs**, the DMS backend can also read status without the ENP's session:

```http
GET /api/v1/external/enps/{enpUserId}
Authorization: Bearer qleg_live_…
```

(`identityStatus` here uses DB values: `unverified | pending | verified | failed`.)

---

## 5. Upload documents

Upload each file first, then reference its `fileObjectId` when creating the review request. **Upload as the client** — the request only accepts files owned by the client.

### 5.1 Directed to a specific ENP

```http
POST /api/v1/files/for-notary
Content-Type: multipart/form-data
```

| Field | Required | Notes |
|---|---|---|
| `file` | Yes | The document |
| `notary_id` | Yes | ENP user id (from `GET /external/enps` or `GET /appointments/directory`) |

### 5.2 Open pool (any certified ENP can claim)

```http
POST /api/v1/files/for-open-upload
Content-Type: multipart/form-data
```

| Field | Required |
|---|---|
| `file` | Yes |

### 5.3 Rules

| Rule | Value |
|---|---|
| Allowed types | `application/pdf`, DOCX (`application/vnd.openxmlformats-officedocument.wordprocessingml.document`), `image/*` |
| Max per file | 50 MB (`413` above) |
| Max total per request | 15 MB by default (25 / 50 MB after a paid upgrade) — enforced at request creation |
| Rate limit | 60 uploads per window per user (default) |
| Virus scan | Queued automatically (ClamAV) |

### 5.4 Response

```json
{
  "fileObjectId": "3f0c2a8e-…",
  "compression": {
    "agent": "AI Compression Agent",
    "version": "1.0.0",
    "status": "applied",
    "originalBytes": 1843200,
    "finalBytes": 920311,
    "savedBytes": 922889
  }
}
```

`compression` may be absent.

### 5.5 Example

Upload into the user's QLegal account, then create the request (`$USER_TOKEN` is the `userToken` from `user.registered`):

```bash
# 1. Upload (open pool). For a specific ENP use /files/for-notary and add -F "notary_id=$ENP_USER_ID"
curl -sS -X POST "$QLEGAL_API_BASE_URL/files/for-open-upload" \
  -H "X-Api-Key: $QLEGAL_PARTNER_KEY" \
  -H "X-Qlegal-User-Token: $USER_TOKEN" \
  -F "file=@./deed-of-sale.pdf;type=application/pdf"
# → { "fileObjectId": "3f0c2a8e-…" }

# 2. Create the notarization request with that file
curl -sS -X POST "$QLEGAL_API_BASE_URL/document-review-requests" \
  -H "X-Api-Key: $QLEGAL_PARTNER_KEY" \
  -H "X-Qlegal-User-Token: $USER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
        "title": "Deed of Absolute Sale – Lot 12",
        "sessionMode": "remote",
        "documents": [{ "fileObjectId": "3f0c2a8e-…", "displayName": "Deed of Absolute Sale" }]
      }'
# → DocumentReviewRequest { id, status: "open" | "pending", … }
```

---

## 6. Document review requests

A **document review request** is the container for the whole notarization: files, quote, payment and the resulting IEN queue or REN appointment.

### 6.1 Endpoint summary

| # | Method | Path | Caller | Purpose |
|---|---|---|---|---|
| 6.2 | POST | `/document-review-requests` | Client | Create (upload request) |
| 6.3 | GET | `/document-review-requests` | Client / ENP | List (client: sent; ENP: received + open pool) |
| 6.3 | GET | `/document-review-requests/{id}` | Client / ENP | Get one |
| 6.4 | POST | `/document-review-requests/{id}/claim` | ENP | Approve (claim) an open-pool upload |
| 6.5 | GET | `/document-review-requests/{id}/client-kyc-id` | ENP / secretary | View client's KYC ID images for review |
| 6.6 | POST | `/document-review-requests/{id}/send-quote` | ENP / secretary | Validate documents and send quote |
| 6.7 | POST | `/document-review-requests/{id}/quote-appointment` | Client | Get the appointment id to pay against |
| 7 | — | see [§7](#7-payment) | Client | Pay |
| 6.8 | POST | `/document-review-requests/{id}/accept-quote` | Client | Accept (starts IEN queue / confirms REN) |
| 6.9 | POST | `/document-review-requests/{id}/decline-quote` | Client | Decline quote (back to open pool) |
| 12 | POST | `/document-review-requests/{id}/reject` | ENP | Reject (back to open pool) |
| 12 | POST | `/document-review-requests/{id}/cancel` | Client | Withdraw |

> `POST /document-review-requests/{id}/approve` is **deprecated and always returns 400**. Use `claim` (open pool) → `send-quote`.

### 6.2 Create

```http
POST /api/v1/document-review-requests
```

| Field | Type | Default | Notes |
|---|---|---|---|
| `enpId` | string | — | Omit to post to the open pool |
| `title` | string 1–255 | — | Required |
| `note` | string ≤2000 | — | Message to the ENP |
| `sessionMode` | `remote` \| `in_person` \| `hybrid` | `remote` | REN / IEN / hybrid |
| `appointmentPurpose` | `notarization` \| `consultation` | `notarization` | |
| `notarizationType` | [enum](#14-enum-reference) | — | Hint; ENP sets the final type per document |
| `clientAppearanceMode` | `in_person` \| `remote` | `in_person` | Hybrid only |
| `clientRecordingRequested` | boolean | `false` | REN only |
| `documents` | `[{ fileObjectId, displayName?, documentType?, dmsReference? }]` ≤100 | `[]` | At least 1 for notarization |
| `proposedSlots` | ISO string[] ≤3 | `[]` | Suggested times |
| `expectedSessionSignerCount` | int 1–10 | `2` | |
| `durationMinutes` | 30…180 (steps of 30) | — | Consultation only (₱50 per 30 min) |
| `uploadLimitPaymentIntentId` | string | — | Paid upload-limit upgrade to apply |

Preconditions: client `identityStatus = verified`; government ID valid; target ENP certified; files owned by the caller.

```json
{
  "enpId": "user_enp_123",
  "title": "Deed of Absolute Sale – Lot 12",
  "note": "Two sellers, one buyer.",
  "sessionMode": "in_person",
  "documents": [
    { "fileObjectId": "3f0c2a8e-…", "displayName": "Deed of Absolute Sale" }
  ],
  "proposedSlots": ["2026-10-02T02:00:00.000Z"]
}
```

Response: the [DocumentReviewRequest](#610-documentreviewrequest-object) with `status: "pending"` (directed) or `"open"` (open pool).

Common errors:
- `Complete identity verification on your Profile before booking an appointment.`
- `ENP not found or not certified`
- `One or more files are missing, not owned by you, or not marked as appointment attachments`
- `Total upload size cannot exceed 15MB per request`

#### DMS record and document reference

When submitting a DMS document, include the original destination on that file:

```json
{
  "fileObjectId": "qlegal-uploaded-file-id",
  "displayName": "Lease.pdf",
  "dmsReference": {
    "recordId": "original-dms-record-id",
    "documentId": "original-dms-document-id",
    "requestId": "ab3f5af8-a293-4dc1-b605-27bb930f270e"
  }
}
```

QLegal persists this metadata on each review file and returns it in `files[].dmsReference` when creating or reading the review. The record and document IDs are nonempty strings up to 200 characters; the request ID is the DMS notarization request UUID. Ordinary uploads may omit the reference. Historical files return no reference or null.

The DMS sender takes these IDs from its own stored notarization request and requires the create response to echo the exact reference. A missing or mismatched reference leaves the handoff uncertain; do not repeat the create POST automatically. Correlation metadata does not grant access to a DMS record. The DMS must use its own stored, authorized record/document mapping when publishing the result; never trust a destination URL or caller-supplied metadata alone.

Deploy the QLegal `20261016110000_document_review_dms_reference` database migration and backend before deploying the updated DMS sender. No new environment variable is needed for these IDs. This change adds correlation only; publishing the returned PDF into the document's source version history is a separate DMS operation. It must create a new current version of that same document and retain the original version.

### 6.3 List / get

```http
GET /api/v1/document-review-requests
GET /api/v1/document-review-requests/{id}
```

The list is scoped to the caller: a client sees their own requests; an ENP sees requests assigned to them plus open-pool uploads they can claim.

### 6.4 Claim (open pool, ENP)

```http
POST /api/v1/document-review-requests/{id}/claim
```

No body. `open` → `pending`. Rules:
- ENP certified, commission active, enough Qredits.
- Maximum 3 active exclusive uploads per ENP.
- An ENP can claim a given upload only once (after release it cannot claim it again).
- `409 This upload was already approved by another notary or is no longer available` on a race.

### 6.5 Client KYC ID (ENP review aid)

```http
GET /api/v1/document-review-requests/{id}/client-kyc-id
→ { "clientName": "…", "governmentIdType": "…",
    "front": { "fileObjectId": "…", "contentType": "image/jpeg", "url": "…", "expiresInSeconds": 900 },
    "back": null }
```

ENP / secretary only. URLs expire in 15 minutes.

### 6.6 Send quote (ENP)

```http
POST /api/v1/document-review-requests/{id}/send-quote
```

| Field | Type | Notes |
|---|---|---|
| `lineItems` | [BookingQuoteLineItem](#611-bookingquotelineitem)[] ≤10 | **Exactly one per uploaded document** |
| `notes` | string ≤2000 | Shown to the client |
| `durationMinutes` | int | Session length |
| `quoteProposedSlots` | ISO string[] ≤5 | Firm/sub-org ENPs: offered times (client picks one) |
| `enpRecordingRequested` | boolean | REN only |
| `consultationFeePhp` | int | Consultation without documents |

Preconditions: caller is the assigned ENP (or their secretary); status `pending` or `quote_sent`; ENP KYC verified; commission active; enough Qredits.

Effect: status → `quote_sent`. If the total fee is above ₱0, QLegal creates a **staging appointment** (`quoteAppointmentId`) that the client pays against. No email is sent — the DMS should notify the client.

```json
{
  "notes": "Please bring two valid IDs.",
  "durationMinutes": 60,
  "lineItems": [
    {
      "fileObjectId": "3f0c2a8e-…",
      "notarizationType": "acknowledgment",
      "documentType": "Deed of Absolute Sale",
      "feePhp": 1500,
      "edstCount": 1,
      "signingMode": "live",
      "expectedSessionSignerCount": 3,
      "sessionSignerRoles": ["principal", "principal", "enp"],
      "sessionSignerSlots": [
        { "role": "principal", "scheduledAt": "2026-10-02T02:00:00.000Z" },
        { "role": "principal", "scheduledAt": "2026-10-02T02:00:00.000Z" },
        { "role": "enp",       "scheduledAt": "2026-10-02T02:00:00.000Z" }
      ]
    }
  ]
}
```

Pre-signed example line (no principal):

```json
{
  "fileObjectId": "9a1d…",
  "notarizationType": "acknowledgment",
  "feePhp": 800,
  "signingMode": "pre_signed",
  "expectedSessionSignerCount": 1,
  "sessionSignerRoles": ["enp"],
  "sessionSignerSlots": [{ "role": "enp", "scheduledAt": "2026-10-02T03:00:00.000Z" }]
}
```

> For `pre_signed` lines, **always send `sessionSignerSlots`**. If omitted, QLegal defaults to `["enp","principal"]`, which fails the pre-signed rule.

Common errors:
- `Approve this upload first, then send a quote` (open-pool row not claimed)
- `Quote must include exactly one line item per uploaded document`
- `Each document in the quote must have a document type`
- `Pre-signed documents do not include the client as a session signer.`
- `Signer N schedule cannot be in the past.`
- `You need at least X Qredits for this session. Buy Y more on Profile before approving this upload.`

### 6.7 Quote appointment (client)

```http
POST /api/v1/document-review-requests/{id}/quote-appointment
{ "selectedSlot": "2026-10-02T02:00:00.000Z" }     // only when the quote offered times
→ { "appointmentId": "apt_…", "reviewRequest": { … } }
```

Idempotent. Returns the appointment to pay against. Fails with `This quote has no fees to pay` for ₱0 quotes (skip payment and go straight to accept).

### 6.8 Accept quote (client)

```http
POST /api/v1/document-review-requests/{id}/accept-quote
```

| Field | Notes |
|---|---|
| `selectedSlot` | Required when the quote offered times |
| `paymentMethod` | `online` (default) or `cash`. `cash` is **IEN only** |

Behavior by mode:

| Mode | Fee | What happens |
|---|---|---|
| IEN (`in_person`) | > 0, `cash` | Appointment confirmed as cash; IEN QuickSign queue starts. |
| IEN | > 0, `online` | Requires a completed payment ([§7](#7-payment)); then the IEN queue starts. |
| IEN | ₱0 | IEN queue starts. |
| REN / hybrid | > 0 | Must already be paid online. Payment itself approves the request; `accept-quote` then just returns the approved state (idempotent). |
| REN / hybrid | ₱0 | Creates a confirmed meeting appointment and emails the client a lobby link. |

Response:

```json
{
  "reviewRequest": { "status": "approved", "approvedPath": "quicksign", "activeQuicksignProjectId": "qs_…", … },
  "appointment": { "id": "apt_…", "status": "confirmed", … },
  "quicksign": {
    "quicksignProjectId": "qs_…",
    "documentFileId": "…",
    "documentTitle": "Deed of Absolute Sale",
    "queue": { "reviewRequestId": "…", "totalDocuments": 2, "currentIndex": 1, "completedCount": 0, "hasMore": true },
    "clientEmail": "client@example.com",
    "clientFirstName": "Ana",
    "clientLastName": "Reyes",
    "notarizationType": "acknowledgment",
    "signingMode": "live"
  }
}
```

`quicksign` is present for IEN, `null` for REN.

Errors: `Only review requests with a sent quote can be accepted`, `Complete payment before accepting this quote`, `Remote sessions must be paid online before acceptance`.

### 6.9 Decline quote (client)

```http
POST /api/v1/document-review-requests/{id}/decline-quote
{ "declineReason": "Fee too high" }
```

`quote_sent` → `open`. The upload returns to the open pool; the previous ENP cannot claim it again; the staging appointment is cancelled.

### 6.10 `DocumentReviewRequest` object

| Field | Type | Notes |
|---|---|---|
| `id` | string | |
| `clientId`, `clientName`, `clientEmail` | string | |
| `enpId`, `enpName` | string \| null | `null` while in the open pool |
| `title`, `note` | string | |
| `status` | [enum](#14-enum-reference) | |
| `sessionMode` | `remote` \| `in_person` \| `hybrid` | |
| `signingMode` | `live` \| `pre_signed` | |
| `appointmentPurpose` | `notarization` \| `consultation` | |
| `notarizationType` | enum \| null | |
| `proposedSlots` | string[] | Client-suggested |
| `quoteSentAt`, `quoteNotes` | | |
| `quoteProposedSlots` | string[] | ENP-offered times |
| `quoteScheduledAt`, `quoteDurationMinutes` | | |
| `quoteFeePhp`, `quoteTotalPhp` | int \| null | |
| `quoteAppointmentId` | string \| null | Appointment to pay against |
| `approvedAppointmentId` | string \| null | Appointment after approval |
| `childAppointmentIds` | string[] | Split REN: one meeting per signer schedule |
| `approvedPath` | `meeting` \| `quicksign` \| null | REN vs IEN |
| `activeQuicksignProjectId` | string \| null | IEN: document currently in progress |
| `quicksignQueue` | `{ totalDocuments, currentIndex, completedCount, hasMore }` \| null | IEN queue |
| `notarizationComplete` | boolean | **True when every document is fully notarized** |
| `expectedSessionSignerCount`, `sessionSignerRoles`, `sessionSignerSlots` | | Aggregate across documents |
| `uploadLimitMb` | 15 \| 25 \| 50 | |
| `rejectionReason`, `declineReason` | string \| null | |
| `files` | DocumentReviewRequestFile[] | See below |
| `createdAt`, `updatedAt`, `respondedAt` | string | |

`files[]`: `fileObjectId`, `displayName`, `documentType`, `mimeType`, `sizeBytes`, `sortOrder`, `notarizationType`, `feePhp`, `edstCount`, `signingMode`, `expectedSessionSignerCount`, `sessionSignerRoles`, `sessionSignerSlots`, `enpDocumentTypeId`, `quicksignProjectId`, `createdAt`.

### 6.11 `BookingQuoteLineItem`

| Field | Type | Required | Notes |
|---|---|---|---|
| `fileObjectId` | string | Yes | One line per uploaded file |
| `notarizationType` | [enum](#14-enum-reference) | Yes | |
| `feePhp` | int ≥ 0 | Yes | ₱0 waives the fee. If > 0 it is raised to at least ₱30 × `edstCount` |
| `documentType` | string 1–255 | Recommended | Instrument name (e.g. "Special Power of Attorney") |
| `enpDocumentTypeId` | string | No | ENP catalog entry |
| `signingMode` | `live` \| `pre_signed` | No (default `live`) | |
| `edstCount` | int 0–10 | No (default 0) | BIR eDST stamps |
| `expectedSessionSignerCount` | int 1–10 | No | Must equal `sessionSignerSlots.length` |
| `sessionSignerRoles` | `("enp"\|"principal"\|"witness")[]` | No | Must match slot roles |
| `sessionSignerSlots` | `[{ role, scheduledAt }]` | Recommended | Per-signer schedule, future times |

---

## 7. Payment

Quotes with a fee above ₱0 are paid from the client's **QLegal Wallet** (IEN may use cash instead). The old booking-quote card checkout (`POST /appointments/{id}/booking-quote/payment`) now always returns 400 *"Booking quotes are paid from your QLegal Wallet"*.

| Step | Method | Path | Notes |
|---|---|---|---|
| Fee breakdown | GET | `/appointments/{appointmentId}/booking-quote/payment` | `totalFeePhp`, `breakdown`, `amountDuePhp`, `paid` |
| Wallet balance | GET | `/wallet` | `{ availableBalancePhp, recentLedger, pendingRefundPhp }` |
| Top-up brands | GET | `/wallet/top-up/payment-brands` | GCash, Maya, QR Ph, cards… |
| Top up | POST | `/wallet/top-up` `{ amountPhp, paymentOptionCode? }` | Returns `{ paymentIntentId, checkoutUrl, qrCode }` |
| Top-up status | GET | `/wallet/top-up/{paymentIntentId}?syncFromRemote=true` | Poll until `paid: true` |
| **Pay the quote** | POST | `/wallet/apply-to-quote` `{ appointmentId }` | Must cover the full amount due |
| Undo (before accept) | POST | `/wallet/remove-from-quote` `{ appointmentId }` | Only while appointment is `quote_sent` |

Flow:

1. `POST /document-review-requests/{id}/quote-appointment` → `appointmentId`.
2. `GET /appointments/{appointmentId}/booking-quote/payment` → `amountDuePhp`.
3. If `GET /wallet` balance is short: `POST /wallet/top-up`, open `checkoutUrl` (or show `qrCode`) in the browser, poll the status endpoint.
4. `POST /wallet/apply-to-quote` →

   ```json
   { "appliedPhp": 1650, "remainingDuePhp": 0, "availableBalancePhp": 350,
     "fullyCovered": true, "appointmentId": "apt_…", "appointmentStatus": "confirmed" }
   ```

5. `POST /document-review-requests/{id}/accept-quote` with `paymentMethod: "online"`.

For REN/hybrid, step 4 already approves the review request; step 5 is still safe to call.

**IEN cash:** skip steps 2–4 and call `accept-quote` with `paymentMethod: "cash"`.

---

## 8. IEN flow (in-person)

After `accept-quote`, the request has `approvedPath: "quicksign"` and a queue of documents. Each document is a **QuickSign project**. The ENP processes one document at a time.

All `/quicksign/*` endpoints are **ENP only** (the project owner).

### 8.1 IEN — live (unsigned document)

| # | Caller | Call | Purpose |
|---|---|---|---|
| 1 | ENP | `GET /document-review-requests/{id}` then `GET /quicksign/{projectId}` | Load queue and current document |
| 2 | ENP (optional) | `PUT /quicksign/{projectId}/quote-signers` | Add witnesses / extra principals / extra ENPs |
| 3 | ENP | `POST /document-review-requests/{id}/prepare-quicksign-signing` `{ "scope": "all" }` | Create DocOnChain signing projects for every document |
| 4 | ENP | `POST /quicksign/{projectId}/plot-link` | Get DocOnChain field editor URL → **open in browser, place fields** |
| 5 | ENP | `POST /quicksign/{projectId}/plot-complete` | Confirm fields placed |
| 6 | ENP | `POST /quicksign/{projectId}/finalize` `{ …, "sessionMode": "in_person", "prepareOnly": true }` | Create/link the appointment and signers (no links sent yet) |
| 7 | ENP | `POST /sessions/presence/enp-anchor` | ENP liveness + location anchor (**browser**) |
| 8 | ENP | `POST /quicksign/{projectId}/finalize` (same body, `prepareOnly: false`) | **Sends signing links** to principals |
| 9 | Principal | Opens link → presence check → attestation → signs in DocOnChain → `mark-signed` | [§8.4](#84-signer-side-calls-ien) |
| 10 | Witness | Same as principal, after all principals sign (links sent automatically) | |
| 11 | ENP | Receives own link after all parties sign → attests → signs + seals → `mark-signed` | |
| 12 | QLegal | Records ENB entries, ends appointment, writes registry act, emails notarized PDF | Automatic |
| 13 | ENP | Poll `GET /quicksign/{projectId}` until `notarizedPdfReady: true` | |
| 14 | ENP | `POST /document-review-requests/{id}/quicksign-next` | Move to the next document; repeat 2–13 |

When `quicksign-next` returns `quicksign: null`, the queue is done and `reviewRequest.notarizationComplete` becomes `true`.

### 8.2 IEN — pre-signed

| # | Caller | Call | Purpose |
|---|---|---|---|
| 1 | ENP (optional) | `PUT /quicksign/{projectId}/quote-signers` | Witnesses |
| 2 | ENP | `POST /document-review-requests/{id}/prepare-quicksign-signing` `{ "scope": "all" }` | Create DocOnChain projects |
| 3 | ENP | `POST /quicksign/{projectId}/plot-link` → **browser** → `POST /quicksign/{projectId}/plot-complete` | Plot **only the notary seal/signature fields** |
| 4 | ENP | `POST /quicksign/{projectId}/finalize` `{ …, "sessionMode": "in_person" }` | Creates the appointment; **sends attestation invites** to principals and witnesses |
| 5 | Principal / witness | Opens link → presence check → `POST /appointments/{aptId}/ien-attestation` | Attest (no DocOnChain signature) |
| 6 | ENP | Poll `GET /appointments/{aptId}/ien-attestations?documentFileId=…` until `partyAttestationsComplete: true` | |
| 7 | ENP | `POST /sessions/presence/enp-anchor` → `GET /appointments/{aptId}/ien-sign-url?role=enp&documentFileId=…` → seal in DocOnChain → `mark-signed` | |
| 8 | QLegal | Opens the ENB and emails each principal/witness an `/enb-sign` link | Automatic |
| 9 | Principal / witness | `GET /sessions/meetings/{aptId}/enb-signing/requests` → `POST /sessions/meetings/{aptId}/enb-signing/sign` | Sign the notarial book entry |
| 10 | QLegal | ENB complete → appointment ended → registry act → PDF emailed | Automatic |
| 11 | ENP | `GET /quicksign/{projectId}` → `notarizedPdfReady: true`; `quicksign-next` for the next document | |

### 8.3 QuickSign endpoint reference (ENP)

| Method | Path | Input | Output / notes |
|---|---|---|---|
| GET | `/quicksign/{id}` | — | [QuicksignProject](#85-quicksignproject-object) (syncs DocOnChain progress) |
| GET | `/quicksign/in-person-sessions` | — | Resumable IEN projects |
| PUT | `/quicksign/{id}/quote-signers` | `{ additionalPrincipals[], additionalEnps[], witnesses[] }`, each `{ firstName, lastName, email }` | Counts must match the quote. Resets any sent links. |
| PATCH | `/quicksign/{id}/signing-mode` | `{ signingMode }` | Override live / pre-signed |
| POST | `/quicksign/{id}/initiate-signing` | — | Create DocOnChain project for one document (alternative to `prepare-quicksign-signing` scope `current`) |
| POST | `/quicksign/{id}/plot-link` | — | `{ plotLink, projectUuid }` — open `plotLink` in a browser |
| POST | `/quicksign/{id}/plot-complete` | — | `{ ok: true, plotCompletedAt }` |
| POST | `/quicksign/{id}/finalize` | see below | see below |
| POST | `/quicksign/{id}/retry-dc` | — | Retry DocOnChain project creation |
| POST | `/document-review-requests/{id}/prepare-quicksign-signing` | `{ scope: "current" \| "all", projectId? }` | `{ bootstrappedCount, initiatedCount, totalDocuments, allReady }` |
| POST | `/document-review-requests/{id}/quicksign-next` | — | `{ quicksign: bootstrap \| null, reviewRequest }` |
| GET | `/quicksign/{id}/notarized-pdf[?download=1]` | — | PDF stream |
| GET | `/quicksign/{id}/integrated-notarized-bundle[?download=1]` | — | PDF bundle stream |

**Finalize input**

| Field | Default | Notes |
|---|---|---|
| `sessionMode` | `hybrid` | **Send `in_person` for IEN** |
| `notarizationType` | `acknowledgment` | |
| `clientUserId` | — | Principal's QLegal user id (defaults to matching the signer email) |
| `scheduledAt` | now | |
| `durationMinutes` | 60 | ≤ 1440 |
| `title`, `notes` | — | |
| `prepareOnly` | `false` | `true` = create appointment without sending links (live IEN) |

**Finalize output**

```json
{
  "appointmentId": "apt_…",
  "quicksignProjectId": "qs_…",
  "doconchainProjectUuid": "…",
  "clientJoinUrl": "https://…/appointments/apt_…/lobby",
  "enpJoinUrl": "https://…/appointments/apt_…/lobby",
  "signDocumentUrl": "https://…/appointments/apt_…/ien-sign?documentFileId=…&role=principal",
  "clientSignDocumentUrl": "https://…/appointments/apt_…/ien-sign?documentFileId=…&role=principal",
  "enpSignDocumentUrl": "https://…/appointments/apt_…/ien-sign?documentFileId=…&role=enp",
  "principalSignerStatus": { "email": "…", "name": "…", "hasSigned": false, "signedAt": null },
  "witnessSignerStatuses": [],
  "documentFileId": "…",
  "signingLinksSent": true,
  "signingComplete": false,
  "registrySynced": false
}
```

> Never show `enpSignDocumentUrl` to the principal.

Finalize errors: `Plot signature fields for each signer before sending signing links`, `Set the ENP signing location before sending IEN signing links.`, `Add at least one signer before finalizing`.

### 8.4 Signer-side calls (IEN)

Called **as the signer** (principal, witness, or ENP for their own turn):

| Method | Path | Input | Notes |
|---|---|---|---|
| GET | `/appointments/pending-ien-quicksign` | — | Items the user must sign: `appointmentId`, `documentFileId`, `documentTitle`, `signerRole`, `canSignNow`, `availableAt` |
| POST | `/sessions/presence/capture` | liveness + location | **Browser** (camera + GPS near the ENP) |
| GET | `/sessions/presence/status` | — | |
| POST | `/appointments/{aptId}/ien-attestation` | `{ documentFileId, role, acknowledged: true }` | Acknowledge the notarial statement |
| GET | `/appointments/{aptId}/ien-attestations?documentFileId=…` | — | `{ attestations[], partyAttestationsComplete, … }` |
| GET | `/appointments/{aptId}/ien-sign-url?documentFileId=…&role=…` | — | `{ signDocumentUrl \| null, attestationRequired, attestationComplete }` — DocOnChain URL, open in browser |
| POST | `/sessions/meetings/{aptId}/documents/{documentFileId}/mark-signed` | — | Call after the DocOnChain tab closes; QLegal verifies with DocOnChain |

Order is enforced: principals → witnesses → ENP. `ien-sign-url` returns an error until it is the caller's turn and their scheduled window is open.

### 8.5 `QuicksignProject` object

| Field | Notes |
|---|---|
| `id`, `title`, `description` | |
| `status` | `draft` \| `pending_signatures` \| `partially_signed` \| `completed` \| `expired` \| `cancelled` |
| `signingMode` | `live` \| `pre_signed` |
| `documentFileId` | Original file |
| `doconchainProjectUuid` | |
| `appointmentId` | Set after finalize |
| `plotCompletedAt`, `principalSigningInviteSentAt` | |
| `signatories[]` | `{ id, name, email, role: principal \| witness \| notary, signedAt, order }` |
| `signingComplete` | All signatures done |
| `notarizedPdfReady` | Sealed PDF can be downloaded |
| `registrySynced`, `registryActId` | Notarial registry entry |
| `documentPassword` | Password to open the sealed PDF |
| `expiresAt`, `completedAt`, `createdAt`, `updatedAt` | |

---

## 9. REN flow (remote video)

After payment (and `accept-quote`), the request has `approvedPath: "meeting"` and `approvedAppointmentId`. If signers were quoted with different times, `childAppointmentIds` lists one meeting per non-ENP signer.

### 9.1 Sequence

| # | Caller | Call | Purpose |
|---|---|---|---|
| **Before the meeting** ||||
| 1 | ENP / secretary | `POST /sessions/invite-guest` | Invite extra principals / witnesses ([§9.3](#93-invite-additional-signers)) |
| 2 | Client (hybrid) | `GET/POST /sessions/hybrid-signer-setup` | Choose in-person vs video per signer |
| 3 | ENP (optional) | `PUT /appointments/{id}/ren-signer-slots` | Reschedule signer times |
| — | QLegal | Sets `canStart` 15 min before `scheduledAt` | |
| **Start** ||||
| 4 | ENP or client | `PUT /appointments/{id}/status` `{ "status": "in_session" }` | Opens the session room |
| **Lobby (browser, each participant)** ||||
| 5 | ENP / client | Daily liveness (`/sessions/liveness/daily/*`) | **Browser** |
| 5g | Guest | KYC + per-appointment liveness (`/sessions/liveness/start`, `/complete`) | **Browser** |
| 6 | All | `POST /sessions/location/vpn-check`, `POST /sessions/location/verify` | Philippines location + no VPN |
| 7 | All | `POST /sessions/lobby-check` `{ appointmentId, guestInviteToken? }` | `{ kind: "ok", … }` or reason |
| 8 | ENP / client | `POST /sessions/join-token` `{ appointmentId }` | LiveKit token |
| 8g | Guest | `POST /sessions/guest/join-token` `{ appointmentId, guestInviteToken }` | |
| **In the meeting** ||||
| 9 | ENP | `PUT /sessions/meetings/{aptId}/documents/{docId}/signers` `{ signers: [{ userId, role }] }` | Assign signers (ENP always last) |
| 10 | ENP | `POST …/documents/{docId}/plot-link` → **browser** → `POST …/plot-complete` | Place fields |
| 11 | Each signer in order | `POST …/documents/{docId}/initiate-signing` `{ email }` → `{ link }` → sign in DocOnChain → `POST …/mark-signed` | |
| 12 | Anyone | `GET …/documents/{docId}/signers?awaitDoconchainSync=true` | Progress, `notarizedPdfReady`, `documentPassword` |
| 13 | ENP | `POST /sessions/meetings/{aptId}/enb-signing/start` | Open notarial book signing |
| 14 | Principals | `GET /sessions/meetings/{aptId}/enb-signing` → `POST …/enb-signing/sign` | Sign ENB entry |
| **End** ||||
| 15 | ENP | `PUT /appointments/{id}/status` `{ "status": "ended" }` | Requires all signatures + ENB complete; writes registry, charges Qredits |

`…` = `/sessions/meetings/{aptId}`. `meetingId` is always the appointment id; `documentId` is the `fileObjectId`.

### 9.2 Video room

- Video is **LiveKit**. `POST /sessions/join-token` returns:

  ```json
  {
    "token": "eyJ…",
    "livekitUrl": "wss://…",
    "livekitRoomName": "qlegal-apt-apt_…",
    "sessionRoomId": "…",
    "participantRole": "client",
    "displayName": "Ana Reyes",
    "meetingEndsAt": "…",
    "sessionStartedAt": "…",
    "clientNoShowGraceMinutes": 10,
    "enpNoShowGraceMinutes": 10
  }
  ```

  The token is valid for 15 minutes; call again to refresh.
- QLegal pages cannot be iframed. The DMS can either:
  - **Recommended:** open `{QLEGAL_WEB}/appointments/{appointmentId}/lobby` in a new tab/window; QLegal runs the lobby checks and the meeting.
  - **Advanced:** after the lobby checks pass, call `join-token` and render the room with a LiveKit client SDK inside the DMS. Liveness, location and DocOnChain steps still open QLegal / DocOnChain pages.
- `lobby-check` result `kind`: `ok`, `unauthenticated`, `not_found`, `forbidden`, `wrong_status`, `session_ended`, `identity_required`, `guest_invite_invalid`, `guest_invite_expired`.

### 9.3 Invite additional signers

```http
POST /api/v1/sessions/invite-guest
{
  "appointmentId": "apt_…",
  "recipientEmail": "witness@example.com",
  "intendedRole": "witness",
  "appearanceMode": "remote",
  "sendEmail": true
}
→ { "guestInviteToken": "…", "expiresAt": "…",
    "joinMeetingUrl": "https://…/appointments/apt_…/meeting?guest=…",
    "inviteKind": "…" }
```

- ENP or secretary; appointment `confirmed` or `in_session`; remote or hybrid.
- Number of invites is capped by the quoted signer count.
- The invitee must sign in to QLegal with the invited email, have verified KYC, and pass per-appointment liveness and location checks.
- Link expiry: the later of 48 hours from now or `scheduledAt` + 7 days. A new invite replaces the previous link token.

---

## 10. Signing links

QLegal **generates and delivers** signing links itself; the DMS does not have to send emails, but it can show the same links.

| Link | Format | Sent by QLegal | Returned by API |
|---|---|---|---|
| IEN sign (principal / witness / ENP) | `{WEB}/appointments/{aptId}/ien-sign?documentFileId=…&role=principal\|witness\|enp` | Email + in-app message when it is the signer's turn | `finalize` → `clientSignDocumentUrl`, `enpSignDocumentUrl` |
| IEN DocOnChain signing URL | DocOnChain URL | No | `GET /appointments/{aptId}/ien-sign-url` (signer's own session, after attestation + presence) |
| Pre-signed attestation | `{WEB}/appointments/{aptId}/ien-sign?…` | Email at `finalize` | `finalize` |
| ENB signing (pre-signed IEN) | `{WEB}/appointments/{aptId}/enb-sign` | Email after the ENP seals | — |
| REN guest join | `{WEB}/appointments/{aptId}/meeting?guest={token}` | Email when `sendEmail: true` | `invite-guest` → `joinMeetingUrl` |
| REN lobby | `{WEB}/appointments/{aptId}/lobby` | Email on ₱0 REN approval | `finalize` → `clientJoinUrl` |
| REN DocOnChain signing URL | DocOnChain URL | No | `POST /sessions/meetings/{aptId}/documents/{docId}/initiate-signing` |

When links are sent (IEN):
- **Live:** principals at `finalize` (not `prepareOnly`), after the ENP location anchor is set → witnesses after all principals sign → ENP after all parties finish.
- **Pre-signed:** attestation invites to all principals/witnesses at `finalize` → ENB links after the ENP seals.
- Changing signers (`quote-signers`), re-initiating, or re-plotting resets the "sent" flags so links are sent again.

---

## 11. Results: notarized documents

| Method | Path | Caller | Returns |
|---|---|---|---|
| GET | `/signed/documents` | Client | List of completed notarized documents |
| GET | `/sessions/meetings/{aptId}/documents/{documentFileId}/notarized-pdf[?download=1]` | Any participant | Sealed PDF stream |
| GET | `/sessions/meetings/{aptId}/documents/{documentFileId}/integrated-notarized-bundle[?download=1]` | Any participant | Bundle PDF |
| GET | `/quicksign/{projectId}/notarized-pdf[?download=1]` | ENP (owner) | Sealed PDF |
| GET | `/registry/acts/{registryActId}/notarized-pdf[?download=1]` | ENP | Sealed PDF from the notarial registry |
| POST | `/verify/document` `{ code }` | Anyone | Verify a notarized PDF by its DocOnChain code / QR |

`GET /signed/documents` item:

```json
{
  "id": "apt_…:file_…",
  "appointmentId": "apt_…",
  "documentFileId": "file_…",
  "documentTitle": "Deed of Absolute Sale",
  "documentType": "Deed of Absolute Sale",
  "enpId": "user_enp_123",
  "enpName": "Atty. Juan Dela Cruz",
  "appointmentKind": "quicksign",
  "notarizationType": "acknowledgment",
  "completedAt": "2026-10-02T03:14:00.000Z",
  "registryActId": "…",
  "documentPassword": "…"
}
```

Notes:
- The sealed PDF is password-protected. The password is `documentPassword` (also in the `X-Qlegal-Document-Password` response header on the stream endpoints).
- Non-ENP participants must have paid (or chosen cash) before downloading: `403 Complete session fee payment before viewing or downloading notarized documents`.
- QLegal also emails the notarized PDF to participants on completion.

---

## 12. Cancel, reject, reschedule

| Method | Path | Caller | Rules |
|---|---|---|---|
| POST | `/document-review-requests/{id}/cancel` | Client | `open` (unassigned) → `cancelled`; `pending`/`quote_sent` → released to `open` |
| POST | `/document-review-requests/{id}/reject` `{ rejectionReason }` | Assigned ENP | `pending`/`quote_sent` → released to `open`; client is emailed |
| POST | `/document-review-requests/{id}/decline-quote` `{ declineReason }` | Client | `quote_sent` → `open` |
| GET | `/appointments/{id}/cancel-preview` | Client | `{ isFirstFreeCancellation, cancellationFeePhp, creditToTokenPhp, … }` |
| POST | `/appointments/{id}/cancel` `{ reason, reasonCode? }` | ENP or client | Client: before the meeting starts; first cancel free, then ₱50 (added to the next quote). Paid amounts return to the wallet. |
| POST | `/appointments/{id}/client-no-show` | ENP | After 10-min grace if the client never joined |
| POST | `/appointments/{id}/enp-no-show` | Client | After 10-min grace; full refund to wallet |
| PUT | `/appointments/{id}/ren-signer-slots` `{ sessionSignerSlots }` | ENP | REN/hybrid; times only (roles fixed) |
| PUT | `/appointments/{id}/ien-signer-slots` `{ sessionSignerSlots }` | ENP | IEN; cannot reschedule a signer who already signed |

---

## 13. Status tracking

Use the webhooks in [§3.5](#35-webhooks) as triggers, then read the resource. As a fallback, poll these (every 10–30 s while a user is waiting, less often otherwise):

| What | Poll | Done when |
|---|---|---|
| Quote arrived | `GET /document-review-requests/{id}` | `status = quote_sent` |
| Approved | same | `status = approved` |
| IEN document progress | `GET /quicksign/{projectId}` | `signingComplete`, then `notarizedPdfReady` |
| IEN whole request | `GET /document-review-requests/{id}` | `notarizationComplete = true` |
| REN document progress | `GET /sessions/meetings/{aptId}/documents/{docId}/signers` | `notarizedPdfReady` |
| Appointment | `GET /appointments/{id}` | `status = ended` |
| User to-do (signer) | `GET /appointments/pending-ien-quicksign` | item `canSignNow = true` |
---

## 14. Enum reference

| Enum | Values |
|---|---|
| Review status | `open`, `pending`, `quote_sent`, `approved`, `rejected`, `declined`, `cancelled` |
| `approvedPath` | `meeting` (REN/hybrid), `quicksign` (IEN) |
| `sessionMode` | `remote` (REN), `in_person` (IEN), `hybrid` |
| `signingMode` | `live` (unsigned), `pre_signed` |
| `appointmentPurpose` | `notarization`, `consultation` |
| `notarizationType` | `acknowledgment`, `jurat`, `oath_affirmation`, `copy_certification`, `signature_witnessing` |
| Session signer role | `enp`, `principal`, `witness` |
| QuickSign signer role | `principal`, `witness`, `notary` |
| Appearance mode (hybrid) | `in_person`, `remote` |
| Appointment status | `pending`, `quote_sent`, `confirmed`, `in_session`, `ended`, `declined`, `cancelled` |
| QuickSign status | `draft`, `pending_signatures`, `partially_signed`, `completed`, `expired`, `cancelled` |
| ENB signing status | `not_started`, `active`, `completed` |
| Payment intent status | `pending`, `processing`, `succeeded`, `failed`, `refunded`, `cancelled` |
| `identityStatus` (`/profile/me`) | `unverified`, `pending`, `verified`, `rejected` |

---

## 15. Steps that must happen in a browser

These steps use the camera, GPS, or third-party UIs and cannot be done purely via API. The DMS should open them in a **new tab or popup window** (not an iframe):

| Step | Where it runs | Who |
|---|---|---|
| Register, sign in, email OTP | QLegal `/register`, `/login`, `/mfa` | All |
| KYC (ID + face) | QLegal `/profile?focus=kyc` (HyperVerge) | Clients, witnesses, ENPs |
| Daily / session liveness | QLegal (HyperVerge hosted) | REN participants |
| Location + VPN check | Browser geolocation | REN participants, IEN signers |
| IEN presence check / ENP anchor | Browser camera + GPS | IEN signers, ENP |
| Plotting signature fields | DocOnChain editor (`plotLink`) | ENP |
| E-signing | DocOnChain signing page | Each signer |
| Wallet top-up | Payment provider checkout (`checkoutUrl`) | Client |
| REN video meeting | QLegal `/appointments/{id}/lobby` → `/meeting` (or DMS-hosted LiveKit client) | All |

Allow popups for the QLegal and DocOnChain domains, and grant camera, microphone and location permissions.

---

## 16. Checklist for integrators

1. Get the QLegal API host and web host for staging and production.
2. Get a partner key with scopes `notarization` (+ `enps:read` for the ENP picker), your webhook URL registered, and the webhook secret ([§3.3](#33-partner-api-delegated-access)).
3. Implement the webhook receiver with signature verification, and test it with `POST /partner/webhooks/test` ([§3.5](#35-webhooks)).
4. In the DMS, add "Register / Sign in with Quanby Legal" linking to `/register?partner=<clientId>` / `/login?partner=<clientId>`. On `user.registered`, create the DMS account and store the `userToken`. Then send the user to `/profile?focus=kyc`.
5. Before letting a user request notarization, check `identityStatus = verified` ([§4.3](#43-check-a-users-verification-status)).
6. Implement: upload ([§5](#5-upload-documents)) → create request ([§6.2](#62-create)) → ENP claim/quote ([§6.4](#64-claim-open-pool-enp), [§6.6](#66-send-quote-enp)) → pay ([§7](#7-payment)) → accept ([§6.8](#68-accept-quote-client)).
7. Branch on `approvedPath`: `quicksign` → [§8](#8-ien-flow-in-person); `meeting` → [§9](#9-ren-flow-remote-video).
8. Open browser-only steps in new windows ([§15](#15-steps-that-must-happen-in-a-browser)).
9. Poll status ([§13](#13-status-tracking)) and download results ([§11](#11-results-notarized-documents)).

---

## Related

- ENP directory API: [external-enp-api.md](./external-enp-api.md)
- Supreme Court eNotarization sync (what QLegal does after notarization): [sc-enotarization-enfp.md](./sc-enotarization-enfp.md)
- Interactive OpenAPI (non-production only): `{host}/api/v1/docs`
