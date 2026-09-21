# Backend reuse audit — what the mobile app can use from `apps/backend`

**As at:** 2026-08-28 · **Scope:** `apps/backend/src`, `packages/contracts/src/modules/v1`, `packages/auth`, `packages/db`
**Method:** route-by-route reading of the published oRPC contracts and their NestJS controllers, with the auth decorator on each handler checked individually. Nothing below is inferred from a name.

---

## The finding that changes everything

The mobile app was built assuming most of the backend was unreachable. **That assumption was
right about the symptom and wrong about the size of the fix.**

Every authenticated route — HTTP *and* WebSocket — resolves its session through **one call**:

```ts
// apps/backend/src/common/session/session-context.service.ts:46
session = await getAuth().api.getSession({ headers: fromNodeHeaders(req.headers) })
```

```ts
// apps/backend/src/modules/v1/events/events.gateway.ts:113  — the same call
session = await getAuth().api.getSession({ headers: fromNodeHeaders(client.handshake.headers) })
```

It passes **all request headers** to Better Auth. Better Auth reads the session cookie today
because `packages/auth/src/config.ts` registers only two plugins:

```ts
plugins: [ authCookieCleanupPlugin(), openAPI({ path: "/reference" }) ]
```

**Registering Better Auth's `bearer()` plugin makes every one of those routes accept
`Authorization: Bearer <token>` — with no controller changes, no per-route work, and no
change to the guards.** The HTTP API and the Socket.IO `/events` gateway are unblocked by the
same one-line registration, because both funnel through the same call.

This is `R-01` — the risk carried since AUTH-1 as the single largest blocker. It is a
configuration change, not an engineering project.

> **Verified 2026-08-28.** The package was installed and inspected. `better-auth@1.4.12`
> exports `bearer` from `better-auth/plugins`; its own documentation string is *"Converts
> bearer token to session cookie"*, which is exactly the mechanism described above, and the
> token is returned to the client in the **`set-auth-token`** response header. `BearerOptions`
> has a single field, `requireSignature`, defaulting to `false` — a choice to make
> deliberately rather than inherit.

---

## Scale of what is already built

| | Count |
|---|---|
| Published API modules | **48** |
| Published routes | **437** |
| Handlers reachable **without any session** | **37** |

The mobile app currently uses **4**.

---

## 1. Usable today — no auth change needed

These carry `@AllowAnonymous()` and are already implemented. Four are wired; the rest are not.

### Already wired ✅

| Route | Used by |
|---|---|
| `POST /auth/forget-password` | AUTH-3 password reset |
| `POST /verify/document` | DEL-1 document verification |
| `GET /maintenance/status` | OPS-1 maintenance kill-switch |
| `GET /platform-modules/*` (5) | OPS-1 feature flags |

### Available and **not** wired — the immediate wins

| Route | What it gives the mobile app | Replaces |
|---|---|---|
| **`GET /appointments/directory`** | Certified notaries filtered by city, notarization type, max fee and session mode. Returns name, city, province, **specializations**, **`baseFee`**, available modes, rating, review count. | REQ-1's notary selection, which currently shows a fee with no source |
| **`GET /appointments/booking-invite/resolve`** | Resolves an ENP booking-invite token to the notary's identity | INV-1's `InvitationClient`, which refuses — see §4 for the caveat |
| **`GET /enp-document-types`** (`listForEnp`) | The document types a given notary handles | REQ-1's act selection |

| **`GET /health`, `/health/ready`, `/health/live`** | Liveness and readiness | FND-6's connectivity probe, which currently guesses from a failed request |
| **`POST /tickets`** | Submit a support ticket | SUP-1 / FND-4 escalation with no session |
| `POST /chatbot/chat`, `GET /chatbot/featured-questions` | A site chatbot | **Not suitable — see §4** |

**`GET /appointments/directory` is the highest-value unwired route in the backend.** It turns
REQ-1's notary step from a placeholder into a real one, and it needs no auth work at all.

> **Correction, 2026-08-28.** `GET /maintenance/notices` was listed here and has been removed.
> It carries `@AllowAnonymous()` but its handler returns `[]` without a session
> (`if (!qlegal?.userId) return []`), so an anonymous caller is not rejected — they are simply
> told nothing. **The decorator answers "will this route reject me?", not "will it tell me
> anything?"** Every other route in this table was re-checked for the same pattern and none
> shares it. See `WN-069`.
>
> Every route in this table was confirmed by reading the decorator on its own handler.
> `GET /appointments/document-type-overview` reads as though it belongs here and does **not**:
> it carries no `@AllowAnonymous()` and is session-gated. It is listed in §2 instead.

---

## 2. Unblocked by the bearer plugin alone

Once `bearer()` is registered, these become reachable with no other backend change. The mobile
side has the screens, validation, error handling and offline behaviour already built against a
refusing seam — wiring each is replacing one class.

### The complete client journey exists server-side

| Mobile ticket | Backend route(s) | Currently |
|---|---|---|
| **AUTH-1** sign-in, session | Better Auth `/api/auth/*` | `UnavailableAuthClient` refuses |
| **AUTH-2** OTP MFA | `GET/POST /email/mfa/{status,request,verify,preference}` | `MfaClient` refuses — **routes were already confirmed implemented** (`WN-038`) |
| **ONB-6** email verification | `GET /email/verification/status`, `POST /request`, `POST /verify` | refuses |
| **ONB-8/9** identity | `POST /onboarding/hyperverge/start`, `POST /onboarding/hyperverge/sdk-callback` | `IdCaptureSdk` refuses — the **server side of KYC exists**; only the native SDK licence is missing |
| **ONB-11** resume | `GET /onboarding/progress`, `POST /onboarding/step` | resume is local-only today; the server has a canonical copy |
| **DOC-1** upload | `POST /files/for-open-upload`, `POST /appointments/{id}/meeting-documents` | `DocumentUploader` refuses |
| **DOC-2/3** list, preview | `GET /appointments`, `GET /quicksign`, `GET /files/{id}` | list is cache-only |
| **REQ-1** request | `POST /appointments`, `POST /appointments/{id}/booking-quote`, `GET /appointments/document-type-overview` | `IntentSync` refuses |
| **REQ-2** payment | `POST /appointments/{id}/booking-quote/payment`, `GET .../brands`, `GET /payments/{id}` | `PaymentClient` refuses |
| **VID-1** lobby | **`POST /sessions/lobby-check`**, `GET /sessions/location/lobby-status`, `POST /sessions/join-token` | `SessionJoinClient` refuses |
| **VID-2** live session | `PUT /sessions/{id}/status`, `POST /sessions/{id}/recording/{start,stop}`, `POST /sessions/presence/capture`, `GET/POST /sessions/{id}/messages` | `SessionEvents` refuses |
| **SGN-1** signing | `POST /quicksign`, `/signers`, `/initiate-signing`, `/plot-link`, `/finalize` | blocked on Annex E #24 — **note the backend does not settle the question**; see §4 |
| **DEL-1** delivery | `GET /files/{id}` (the sealed PDF), `GET /appointments/{id}` | download refuses; **verification already works** |
| **SET-1** profile | `GET /profile/me`, `PUT /profile/me`, `GET /profile/identity-history` | name and email are unknown to the app (`WN-057`) |
| **FND-4 / SUP-1** support chat | **`GET /messages/peers/support`**, `POST /messages/conversations/open`, `POST /messages` | `SupportChatOpener` refuses — see §4, this is better than it looks |
| **OPS-1** realtime | Socket.IO `/events` namespace | `SessionEvents` refuses; **the same bearer change unblocks the socket** |

---

## 3. Genuinely absent — needs new backend work

Everything below was searched for by name across `apps/backend/src`,
`packages/contracts/src` and `packages/db/src/schema.ts` and returned nothing.

| Missing | Blocks | Size of the work |
|---|---|---|
| **Push notifications** — no `fcm`, `apns`, `firebase` or `device_token` anywhere; no device-token table, no sender | NOT-1 delivery, DEL-1's completion notification, AC-F-05 | Device registration + fan-out. Contract already specified in `docs/integrations/not-1-push-contract.md`, including the two load-bearing constraints (**data-only payloads**, **registry route names not URLs**) |
| **Data-subject rights** — no data-copy, no self-service deletion. `/admin/users/soft-delete` is a staff action *on* a user; `/compliance/exports` belongs to compliance-audit | SET-1's privacy screen, SEC-12 | Four routes + a receipt reference |
| **Per-purpose consent records** — consent is one `users.termsAcceptedAt` timestamp; there is no consent table | "view your consents", "withdraw one" | A consent table. SEC-08 and ONB-7 are written as though this exists |
| **Minimum app version** — nothing publishes one | OPS-1 forced update, NFR-REL-02 | One field on an existing config route |
| **Resumable upload** — `/files/for-open-upload` is a single multipart POST with no ranged or chunked variant | NFR-OFF-02 upload resume | A chunked upload route |
| **A notification feed** — the DM system has conversations and read state, but there is no notification entity | NOT-1's centre is local-only | Could be modelled on the existing messages tables |

---

## 4. Four things that look usable and are not — read before wiring

**These are the traps.** Each would produce a working-looking integration that is wrong.

### The chatbot is a marketing bot, not support

`POST /chatbot/chat` is anonymous and tempting. Its own contract says *"scoped to public
marketing content"*. A user whose liveness check just failed would get marketing answers to a
support question — worse than the current honest "chat isn't available, here is the hotline".

**Use `GET /messages/peers/support` instead**, which lists real ENA and admin contacts and is
a genuine DM channel with read receipts. It needs a session, so it comes with the bearer
change. This meaningfully improves on `INT-09`'s recorded position: the platform has its own
support channel, so a third-party chat vendor may not be needed at all.

### `booking-invite/resolve` is the notary's link, not a signer invitation

It resolves an **ENP booking invite** — a link a notary shares so clients can book with them.
INV-1 needs the opposite: a link a *client* sends a *counterparty* to come and sign their
document. The two are different capabilities with similar names (`WN-048`).

Wire it for what it is — a booking deep link, a real feature — and keep INV-1's
`InvitationClient` refusing until a signer-invitation contract exists.

### The quicksign module does not answer Annex E #24

`POST /quicksign` and its signing routes exist and look like they settle SGN-1's blocked
question. They do not. #24 asks whether intent (b) is a **distinct non-notarial e-signature
service** or a variant of the notarization wizard — a commercial and legal determination.
Quicksign is the notarial signing pipeline. Building SGN-1 on it would be **assuming the
answer**, which `FR-SGN-01` explicitly forbids.

### `isValid: false` from `/verify/document` means two different things

Already handled in DEL-1, and repeated here because any future consumer will hit it: the route
returns `isValid: false` both for *"the registry has no such document"* and for *"DocOnChain
could not be reached"*. Read `verificationStatus`, never `isValid` (`WN-054`).

---

## 5. Recommended sequence

Ordered by unblocked-work per unit of effort.

| # | Action | Owner | Unblocks |
|---|---|---|---|
| **1** | **Register `bearer()` in `packages/auth/src/config.ts`** and return the token on sign-in | Backend | AUTH-1, AUTH-2, ONB-6, ONB-11, DOC-1/2/3, REQ-1/2, VID-1/2, DEL-1's download, SET-1 — **and the WebSocket** |
| **2** | Wire `GET /appointments/directory` into REQ-1 | Mobile | Real notary selection with real fees. **Needs no backend change** |
| **3** | Wire `GET /health/ready` into FND-6 | Mobile | A real connectivity probe. **Needs no backend change** |
| **4** | Wire `GET /messages/peers/support` into FND-4 | Mobile (after 1) | Real in-app support; may close `INT-09` without a vendor |
| **5** | Supply the HyperVerge native SDK licence and keys | Client | ONB-8, ONB-9 — the **server side already exists** |
| **6** | Supply LiveKit configuration | Client | VID-1, VID-2 |
| **7** | Answer Annex E **#24** | Client | SGN-1 and its designs |
| **8** | Build push registration and fan-out | Backend | NOT-1, DEL-1's notification, AC-F-05 |
| **9** | Build the data-rights routes and a consent table | Backend | SET-1's privacy screen, SEC-12 |
| **10** | Publish a minimum app version | Backend | OPS-1 forced update |

**Steps 2 and 3 can start immediately** — they need nothing from anyone.

---

## 6. Practical notes for wiring

* **Call the routes as plain REST.** `@orpc/nest`'s `@Implement` maps each contract's declared
  `method` and `path` onto an ordinary endpoint under `/api/v1`, so mobile's existing Dio
  client works unchanged. This is already proven: `HttpDocumentVerifier` and
  `HttpRemoteConfigClient` call the real paths and work today.
* **`/verify/document` is rate-limited per IP** (`VERIFY_DOCUMENT_RATE_LIMIT_PER_IP`, 60 s
  window) and returns 429. Any new consumer of a public route should assume the same shape.
* **Cookies would not work on mobile even if the app could store them** — the auth config sets
  a cookie domain and trusted origins for browser flows. Bearer is the correct mechanism, not
  a workaround for one.
* **Keep the refusing seams.** They are one class each and they are what makes an unwired
  capability visible instead of silently broken. Replace them one at a time as routes come
  online; every one has a test asserting the refusal, which becomes the test asserting the
  wiring.

---

## 7. Corrections to previously recorded positions

This audit changes three things the governance record currently states:

1. **`R-01` is a configuration change, not an engineering project.** The risk register
   describes it accurately as a gap; it does not record that a single plugin registration
   closes it for every route and the WebSocket at once.
2. **`INT-09` (chat vendor) may not need a vendor.** The platform has its own DM system with a
   designated support peer list.
3. **The KYC *server* side exists.** `R-04` reads as though the whole integration is missing;
   `POST /onboarding/hyperverge/start` and `sdk-callback` are implemented. What is missing is
   the **native SDK licence and keys**, which is a smaller ask than the risk entry implies.
