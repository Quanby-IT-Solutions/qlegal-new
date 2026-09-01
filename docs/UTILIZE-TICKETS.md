# QLegal Mobile — Backend Utilisation Tickets

Source: **`docs/governance/backend-reuse-audit.md`** (2026-08-28) — a route-by-route reading of
the 437 published routes across 48 modules in `apps/backend`, with the auth decorator checked
on each handler individually.

These tickets exist because the mobile app is **built and the backend is built, and they are
not connected**. Every mobile feature ships today behind an `Unavailable*` seam that refuses
rather than pretending — one class per capability, each with a test asserting the refusal.
Wiring a capability means replacing one class and turning that refusal test into a wiring test.

**29 tickets · 2 epics · 3 waves:** FREE → UNLOCK → EXTEND.
The Standard Definition of Done is **§3 of `docs/TICKETS.md`** and applies unchanged.

---

## 1. Epic map

| Epic key | Label | Where the work happens | Note |
|---|---|---|---|
| `BEN` | Backend enablement | `apps/backend`, `packages/auth`, `packages/db` | Seven changes on the server. **BEN-1 unblocks seventeen mobile tickets on its own; BEN-6 is the one that unblocks onboarding at all.** |
| `WIR` | Mobile wiring | `apps/mobile` | Replacing a refusing seam with a real client. Screens, validation, error handling and offline behaviour already exist. |

---

## 2. Build order

### Wave FREE — no dependencies, start today

These call routes that carry `@AllowAnonymous()` **and return real data without a session**.
They need nothing from anyone.

> The second half of that sentence is load-bearing. `@AllowAnonymous()` means the route does
> not reject an anonymous caller — it does **not** mean the caller gets anything. WIR-3 was
> in this wave until its handler was read: `listForUser` returns `[]` when there is no
> session. Verify the handler body, not just the decorator.

| # | Ticket | Why here |
|---|---|---|
| 1 | **WIR-1** Notary directory | The highest-value unwired route in the backend. Real notaries, real fees. |
| 2 | **WIR-2** Readiness probe | Replaces a guess with an answer. |
| 3 | **WIR-4** Support ticket submission | A working escalation with no session. |
| 4 | **WIR-5** Booking-invite deep link | A capability the app does not have at all. One criterion — the resume *through* sign-in — is provable only once WIR-6 lands; the ticket says so. |

### Wave UNLOCK — everything behind one backend change

| # | Ticket | Why here |
|---|---|---|
| 6 | **BEN-1** Bearer-token authentication | **The keystone.** One plugin registration; unblocks 7–20 and the WebSocket. |
| 7 | **WIR-6** Session and sign-in | Every authenticated ticket depends on this landing first. |
| 8 | **WIR-7** OTP MFA | The 403 reaches every authenticated screen; handle it before the rest. |
| 9 | **WIR-8** Email verification | Issues the first session (ONB-6). |
| 10 | **WIR-9** Onboarding progress sync | |
| 11 | **WIR-10** Identity verification | Also needs the KYC SDK licence (`R-04`). |
| 12 | **WIR-11** Profile | Gives Settings a real name and email. |
| 13 | **WIR-12** Document upload | |
| 14 | **WIR-13** Document list and detail | |
| 15 | **WIR-14** Request submission | Consumes WIR-1's directory. |
| 16 | **WIR-15** Payment | |
| 17 | **WIR-16** Lobby and join token | |
| 18 | **WIR-17** Live session and recording | |
| 19 | **WIR-18** Realtime events | Same bearer change; the socket reads the same headers. |
| 20 | **WIR-19** Support direct messages | May close `INT-09` without a chat vendor. |
| 20b | **WIR-3** Scheduled maintenance notice | Moved here from Wave FREE: `listForUser` is anonymous but returns `[]` without a session. |
| 21 | **WIR-20** Notarized document download | Verification already works; only the file is missing. |

### Wave EXTEND — needs new backend work

| # | Ticket | Why here |
|---|---|---|
| 22 | **BEN-2** Push registration and fan-out → **WIR-21** | |
| 23 | **BEN-3** Data-subject rights and consent records → **WIR-22** | |
| 24 | **BEN-4** Minimum app version → **WIR-23** | |
| 25 | **BEN-5** Resumable upload → **WIR-24** | |
| 27 | **BEN-7** Google OAuth clients for iOS and Android → **WIR-26** | **Client code is built and gated; the OAuth clients are outstanding.** The web client id is configured and the backend now enables Google sign-in; iOS and Android clients are still to be created, and the control is not drawn until they are (`WN-090`). |
| 26 | **BEN-6** Onboarding account creation → **WIR-25** | **Done.** Was sequenced first within this wave: until it landed no user reached Annex A screen 6, so every ticket behind onboarding was theoretical. Closed by registering `emailOTP` rather than by writing a bespoke auth path (`WN-089`). |

### Sequencing rules

1. A `WIR` ticket may not start until every route it names is reachable — the audit records
   each route's auth decorator, and a route's reachability is checked, never assumed.
2. **A refusing seam is deleted only when its replacement is tested against the real route.**
   The refusal test becomes the wiring test; it is never simply removed.
3. Backend gaps (Sec. 3.5) are still not worked around client-side. A `BEN` ticket that slips
   holds its `WIR` ticket; the `WIR` ticket does not grow a substitute.

---

## 3. Full tickets

### Epic: `BEN` — Backend enablement

---

**Title:** [BEN-1] Bearer-token authentication for native clients
**Epic:** `BEN`
**TOR references:** INT-02; SEC-02, SEC-04; risk `R-01`
**Problem / context:** Every authenticated route — HTTP **and** the Socket.IO `/events` gateway — resolves its session through a single call, `getAuth().api.getSession({ headers: fromNodeHeaders(req.headers) })`, which passes **all** request headers to Better Auth. It reads the session cookie today because `packages/auth/src/config.ts` registers only `authCookieCleanupPlugin()` and `openAPI()`. A native client cannot hold a browser cookie, so 400 of 437 routes are unreachable from the phone. **`R-01` has been carried since AUTH-1 as the largest blocker in the engagement; it is a configuration change, not an engineering project.**
**User story:** As the mobile app, I want to authenticate with a token I can store in the device keychain, so that I can use the API the web app already uses.
**Acceptance criteria:**
- *Given* the auth config, *when* `bearer()` is registered, *then* every existing authenticated route accepts `Authorization: Bearer <token>` **with no controller, guard or contract change**.
- *Given* a successful sign-in, *when* the response is returned, *then* the session token is available to a native client in the **`set-auth-token`** response header, and the header is documented for the mobile team.
- *Given* `BearerOptions.requireSignature`, *when* configured, *then* the choice is **deliberate and recorded** — it defaults to `false`, and a default inherited without a decision is a security posture nobody chose.
- *Given* a Socket.IO handshake carrying the same header, *when* `/events` resolves the session, *then* the connection authenticates — the gateway uses the same `getSession` call.
- *Given* an expired or revoked token, *when* any route is called, *then* a **machine-readable** 401 is returned, distinguishable from the MFA 403 (`WN-038`).
- *Given* a token refresh, *when* performed, *then* rotation and reuse detection behave as specified in `docs/governance/auth-1-client-interface.md` §2.
- *Given* cookie-based web clients, *when* the plugin is added, *then* **nothing about their behaviour changes** — a regression test on an existing web flow proves it.
**In scope:** Plugin registration; token issue, refresh, revoke; the documented response shape; a regression test for cookie clients.
**Out of scope:** Any per-route change. If a route needs editing, that is a finding — report it, do not absorb it.
**Technical notes:** **Verified against the installed package on 2026-08-28**, not inferred. `better-auth@1.4.12` exports `bearer` from `better-auth/plugins` as `(options?: BearerOptions) => { id: "bearer", ... }`. Its own documentation string is *"Converts bearer token to session cookie"* — it reads `Authorization: Bearer <token>` and converts it internally, which is precisely why `getSession` then resolves it with no other change. The token reaches the client in the **`set-auth-token`** response header (confirmed in the plugin source).

`BearerOptions` has one field: `requireSignature`, **default `false`**. Decide it deliberately rather than inheriting it — with `false` the raw session token is accepted as presented. Whichever is chosen, record the reason.

The client-side contract this must satisfy already exists and was submitted at AUTH-1: `docs/governance/auth-1-client-interface.md`.
**Definition of done:** Standard + a signed-in mobile build calling three previously unreachable routes, and a passing web-client regression test.
**Dependencies:** None.
**Screen reference:** — (no UI)

---

**Title:** [BEN-2] Push device registration and notification fan-out
**Epic:** `BEN`
**TOR references:** FR-NOT-01, FR-NOT-03, FR-NOT-06; INT-08; AC-F-05; risk `R-03`; open item `DEV-02`
**Problem / context:** Nothing exists: `fcm`, `apns`, `firebase` and `device_token` return zero matches across `apps/backend/src`, `packages/contracts/src` and `packages/db/src/schema.ts`. There is no device-token table and no sender. NOT-1 is fully built on the client — permission policy, delivery rules, notification centre, deep-link resolution for all three app states — behind a registrar that refuses.
**User story:** As the platform, I want to reach a user's phone when their notary is ready and when their document is done, so that they do not have to keep opening the app to find out.
**Acceptance criteria:**
- *Given* a signed-in device, *when* it registers, *then* the token is stored against the user and replaces any previous token for that device — one row per device, never accumulating.
- *Given* sign-out, *when* de-registration is called, *then* the token is retired; **calling it twice succeeds** — a token already retired is a success, not a 404.
- *Given* a completed notarization, *when* the document is ready, *then* a push is sent that deep-links to it (FR-DEL-01).
- *Given* any push, *when* sent, *then* it is **data-only** — no `notification` block on FCM, `content-available` on APNs. **The OS renders a `notification` block before the app sees it, which makes FR-NOT-06's lock-screen redaction impossible.**
- *Given* a payload's deep link, *when* set, *then* it carries a **NAV-1 registry route name**, never a URL or a path — a path arriving over the network is a path an attacker chooses.
- *Given* a payload, *when* built, *then* `category` is one of the four the app publishes; an uncategorised message is one the user cannot switch off.
**In scope:** Device-token table; register/refresh/deregister routes; fan-out on the completion and session-ready events; the data-only payload contract.
**Out of scope:** Quiet hours and category preferences — those are honoured **on the device** (NOT-1), where the user set them and where they work offline.
**Technical notes:** The full contract, including both load-bearing constraints, is already written and submitted: `docs/integrations/not-1-push-contract.md`. `EventsService.emitToUser` already fans out to authenticated sockets — that is the in-app half and is a different transport from this one.
**Definition of done:** Standard + AC-F-05's three-state delivery recorded on both platforms.
**Dependencies:** BEN-1 (registration is authenticated).
**Screen reference:** — (no UI)

---

**Title:** [BEN-3] Data-subject rights and per-purpose consent records
**Epic:** `BEN`
**TOR references:** SEC-12; FR-SET-04; RA 10173; open item `DEV-03`
**Problem / context:** Two gaps, different in kind. **No data-subject-rights route exists**: `/admin/users/soft-delete` is a staff action performed *on* a user and `/compliance/exports` belongs to the compliance-audit module — neither is a person exercising a right over their own data. And **consent is a single `users.termsAcceptedAt` timestamp**, not a set of records, so "view your consents" has nothing granular to show and "withdraw one" has nothing to withdraw. SEC-08 and ONB-7 are written as though per-purpose records exist.
**User story:** As a user, I want to see what I agreed to, get a copy of my data and ask for my account to be deleted, without having to phone anyone.
**Acceptance criteria:**
- *Given* a consent given at ONB-7, *when* recorded, *then* it is stored **per purpose** with its timestamp and its lawful basis — one row per purpose, not one flag per user.
- *Given* a request for a data copy, *when* submitted, *then* a **reference** is returned. "We got it" with nothing to quote is an animation, not a receipt.
- *Given* a deletion request, *when* submitted, *then* a reference is returned and the response states what is retained — notarized documents already issued stay valid, and the notarial record is retained because the law requires it.
- *Given* a withdrawal request, *when* the consent cannot lawfully be withdrawn (a notarization is in progress), *then* the **server** says which and why — the client does not know and must not guess.
- *Given* any of the four operations, *when* called twice with the same idempotency key, *then* one request is recorded.
**In scope:** A consent table; list, withdraw, request-copy and request-deletion routes; the receipt reference.
**Out of scope:** The Settings UI — SET-1 built it and it is waiting.
**Technical notes:** The client already models `DataRight` with its consequence statements and `DataRightReceipt`, which **returns null for a blank reference** so a receipt without one cannot be displayed. See `WN-058`.
**Definition of done:** Standard + each of the four rights demonstrated end to end with its receipt.
**Dependencies:** BEN-1.
**Screen reference:** `mock_settings.png` — proposed design (the UI already exists)

---

**Title:** [BEN-4] Publish the minimum supported app version
**Epic:** `BEN`
**TOR references:** NFR-REL-02; AC-F-03; open item `DEV-04`
**Problem / context:** OPS-1's forced-update screen, version comparison and store-failure fallback are all built and tested against injected values. Nothing publishes a version to compare against, so `UpdateRequirement` can never become `forced` in production.
**User story:** As the platform operator, I want to stop an old build from being used after a breaking API change, so that an incident never strands users on a version that cannot work.
**Acceptance criteria:**
- *Given* the config route, *when* called, *then* it returns a minimum version per platform, publicly and without a session — a locked-out user cannot authenticate to find out they are locked out.
- *Given* a build below the minimum, *when* the app checks, *then* it reports `forced`; at or above, `none`.
- *Given* the field is absent or unparseable, *when* the app checks, *then* the app **runs** — refusing over a formatting mistake in our own version string is a total outage for every user at once.
**In scope:** One field on an existing public config route (`/maintenance/status` is the natural home) and its admin setter.
**Out of scope:** The screens — OPS-1 built them.
**Technical notes:** The store URL is a **separate** dependency. The application ID is **settled** as `com.quanbyit.qlegal` (`WN-163`, corrected in `WN-164`), so the *Play* listing URL is now derivable; the *App Store* one still is not, because it needs the numeric App Store ID, which only exists once the app is created in App Store Connect — access item **A-13**. `storeOpener` still reports failure on both until it is implemented. AC-F-03's drill needs both.
**Definition of done:** Standard + the forced-update drill run against staging on both platforms.
**Dependencies:** None (the route is public).
**Screen reference:** `mock_maintenance.png` — proposed design (the UI already exists)

---

**Title:** [BEN-5] Resumable document upload
**Epic:** `BEN`
**TOR references:** FR-DOC-03; **NFR-OFF-02**
**Problem / context:** `POST /files/for-open-upload` is a single multipart POST with no ranged or chunked variant, so a part-sent upload cannot be continued. NFR-OFF-02 requires in-progress uploads to **resume or offer one-tap retry**; the client delivers retry and says plainly that it restarts, because implying progress was kept would be a lie (`WN-042`).
**User story:** As a user on a slow connection, I want an interrupted upload to carry on from where it stopped, so that a large document does not have to start again.
**Acceptance criteria:**
- *Given* an interrupted upload, *when* it resumes, *then* only the missing bytes are sent.
- *Given* a resumed upload, *when* it completes, *then* the assembled file is byte-identical to a single-shot upload of the same source.
- *Given* an abandoned partial upload, *when* the retention window passes, *then* the fragments are cleaned up.
**In scope:** A chunked or ranged upload route and its completion call.
**Out of scope:** The client's upload manager and progress UI — DOC-1 built them.
**Technical notes:** The server's effective ceiling is `SESSION_RECORDING_MAX_BYTES` (**4 GB**) applied to every route, which the client's own constraint copy already reflects.
**Definition of done:** Standard + an interrupted-and-resumed upload of a file larger than one chunk.
**Dependencies:** BEN-1.
**Screen reference:** `mock_doc_add.png` — proposed design (the UI already exists)

---

**Title:** [BEN-6] Onboarding account creation and session issuance
**Epic:** `BEN`
**TOR references:** FR-ON-05, FR-ON-06; FR-AU-08; INT-02; TOR Sec. 3.5
**Problem / context:** **Onboarding cannot create the account it spends five screens collecting details for, so no user reaches Annex A screen 6.** This was missed by the audit that produced this document — `EmailRegistrar` appears in no other ticket here — and was found from the running app, where submitting an address returns "Something unexpected happened" (`WN-088`).

Searched, not assumed. `POST /email/verification/request` reads `session.user?.id` and returns a zeroed result without one — it verifies a **signed-in** user's address. No `@AllowAnonymous` route anywhere accepts an email. `packages/auth/src/config.ts` registers `authCookieCleanupPlugin`, `bearer` and `openAPI` — **no `emailOTP`, no `magicLink`**, so there is no passwordless sign-up. The only account-creating route in the system is Better Auth's `POST /api/v1/auth/sign-up/email`, which requires `{ email, password, name }`.

**And onboarding collects no credential** — `grep -rn "password\|passcode" apps/mobile/lib/features/onboarding` returns nothing across all twenty screens. That is not a client omission: **AUTH-1 specifies this flow as passwordless** — "this ticket is sequenced before ONB-6 because **email verification issues a session**", and FR-AU-08 forbids credentials on the device. The client is built to the specification. The server half was scoped to the Client's backend team at AUTH-1 ("**Out of scope:** backend token endpoints — coordinate per Sec. 3.5") and has not landed.
**User story:** As a new user, I want giving my email to actually start my account, so that the verification code the next screen asks me for is one I have been sent.
**Acceptance criteria:**
- *Given* an address with no account, *when* submitted anonymously, *then* a pending account is created and the verification OTP is sent — the trigger ONB-5 AC 4 requires.
- *Given* an address that already has an account, *when* submitted, *then* the response is **distinguishable from a failure** and carries Better Auth's own `USER_ALREADY_EXISTS`. ONB-5 AC 3 routes it to sign-in with the address pre-filled, so it must arrive as an outcome, not a 500.
- *Given* a pending account, *when* created, *then* it holds **no password** — a credential the user did not choose is one they cannot recover, and FR-AU-08 forbids one on the device either way.
- *Given* successful verification (ONB-6), *when* the OTP is accepted, *then* the response issues a session token in the **`set-auth-token`** header, satisfying AUTH-1's "email verification issues a session".
- *Given* an **unverified** pending account, *when* it presents its token, *then* it reaches the onboarding routes **and nothing else** — an anonymous caller must not be able to mint a live session for an address they do not own.
- *Given* repeated anonymous calls, *when* they arrive, *then* they are rate-limited per address and per IP. This route creates rows and sends mail on an unauthenticated request; without a limit it is both a spam relay and an enumeration oracle.
- *Given* a pending account never verified, *when* it expires, *then* it is reaped — a half-finished onboarding must not leave a permanent row holding an address hostage.
**In scope:** The anonymous creation route; OTP dispatch on creation; scoped token issuance on verification; rate limiting; expiry of unverified pending accounts.
**Out of scope:** Sign-in (exists), MFA (AUTH-2), recovery (AUTH-3). **Adding a password step to onboarding is out of scope and contradicts AUTH-1** — it is recorded here so it is rejected deliberately rather than proposed again.
**Technical notes:** The enumeration trade-off is **already decided by ONB-5 AC 3** — "routed to sign-in with the address pre-filled … never a bare error" cannot be satisfied without telling an anonymous caller whether an address is registered. Rate-limit it; do not resolve it by making the duplicate response opaque, which would break an approved criterion.

The client contract this must satisfy already exists: `docs/governance/auth-1-client-interface.md`. The mobile side is one provider binding (WIR-25) — `EmailRegistrar`, its sealed outcomes and `DuplicateAccountSignal` are built and tested against a refusing seam.
**Definition of done:** Standard + a mobile build completing Annex A screens 5 → 6 → 7 against the real server, and a rate-limit test.
**Dependencies:** BEN-1 (the token is a bearer token).
**Screen reference:** — (no UI)

---

**Title:** [BEN-7] Google OAuth clients for iOS and Android
**Epic:** `BEN`
**TOR references:** FR-AU-01; FR-VID-03; INT-02
**Problem / context:** `packages/auth/src/config.ts` registers `socialProviders.google` and `apps/web` uses it in five places, so Google sign-in works — on the web. The phone has no `google_sign_in` dependency and makes no social sign-in call. **That is not a missing convenience:** `sessions.service.ts:250` requires a linked Google account before a guest may join a notarial session (`hasGoogleAccount`, else `guest_requires_google`), so a guest on mobile cannot enter their own appointment. A development-only escape hatch (`SESSION_DEV_RELAX_IDENTITY`) is why this has not shown up in testing (`WN-090`).
**User story:** As a guest invited to a signing session, I want to sign in with Google on my phone, so that I can attend the appointment I was invited to.
**Acceptance criteria:**
- *Given* the Client's Google Cloud console, *when* configured, *then* an **iOS** client exists for the app's bundle id and an **Android** client exists for the package name with the SHA-1 of **both** the debug and release signing certificates — a release-only fingerprint fails every internal test build.
- *Given* those client ids, *when* the backend verifies a native id token, *then* it accepts their audiences **alongside** the existing web client id — adding a platform must not sign the web app out.
- *Given* the credentials, *when* set in each deployed environment, *then* `diagnoseGoogleOAuth` reports `null` there; a `partial`, `placeholder` or `malformed-client-id` result is a deployment failure, not a warning.
- *Given* an existing account created by password or by BEN-6's one-time code, *when* the same person signs in with Google, *then* it links to that account rather than creating a second one for the same address.
**In scope:** The three OAuth clients; audience configuration; the account-linking decision.
**Out of scope:** The mobile UI (WIR-26). Apple sign-in — App Store review requires it wherever a third-party social sign-in is offered, which is a **new ticket, not a silent addition to this one**.
**Technical notes:** No browser redirect is needed. Better Auth 1.4.12's `POST /sign-in/social` takes an optional `idToken`, so the native flow is Google Sign-In on device → id token → session, with the bearer token in `set-auth-token` (BEN-1). **The blocker is entirely credentials**, which cannot be created from this repository.
**Definition of done:** Standard + a guest joining a session on both platforms from a Google-linked account.
**Dependencies:** BEN-1.
**Screen reference:** — (no UI)

---

### Epic: `WIR` — Mobile wiring

---

**Title:** [WIR-1] Real notary directory and fees
**Epic:** `WIR`
**TOR references:** FR-REQ-03, FR-REQ-04, FR-REQ-05
**Problem / context:** `GET /appointments/directory` carries `@AllowAnonymous()` and returns certified notaries filtered by city, notarization type, max base fee and session mode — with **specializations, real `baseFee`, available modes, rating and review count**. REQ-1 currently shows a fee "as a floor" with no source and cannot let a user choose a notary. **This is the highest-value unwired route in the backend and it needs nothing from anyone.**
**User story:** As a user, I want to see the notaries who can handle my document and what they charge, so that I am choosing rather than being assigned.
**Acceptance criteria:**
- *Given* the notary step, *when* opened, *then* real notaries are listed with name, city, specializations and **the fee the server states** — never a Developer-invented figure.
- *Given* a chosen notarial act, *when* the list loads, *then* it is filtered by that `notarizationType`, so a user is not offered a notary who does not perform it.
- *Given* no notary matches, *when* the list is empty, *then* the screen says so plainly and offers a way forward (SF-26) — never a blank list.
- *Given* no connectivity, *when* the step is opened, *then* the last-retrieved list shows with a staleness indication, reusing DOC-2's pattern rather than a second one.
- *Given* a fee from the server, *when* displayed, *then* it renders through `PhFormats.currency` — always two decimal places (FR-REQ-05).
**In scope:** `HttpNotaryDirectory`; the notary-selection UI in REQ-1's wizard; the offline cache.
**Out of scope:** Booking itself (WIR-14).
**Technical notes:** Filter by `AppointmentNotarizationTypeEnum` — **not** `ActTypeEnum`, which mixes documents with acts (`WN-045`). The route is public but assume it is rate-limited per IP like `/verify/document`.
**Definition of done:** Standard + a notary list rendered from the live route at all three font scales.
**Dependencies:** REQ-1 (built).
**Screen reference:** `mock_req_act.png` — proposed design

---

**Title:** [WIR-2] Real readiness probe
**Epic:** `WIR`
**TOR references:** NFR-OFF-01; FR-GEN-05
**Problem / context:** `GET /health`, `/health/live` and `/health/ready` all carry `@AllowAnonymous()`. FND-6's `ConnectivityProbe` currently infers reachability from a failed feature request, which cannot tell "the phone has no signal" from "the server is down" — and those two need different copy.
**User story:** As a user, I want to be told which of the two things is wrong, so that I stop looking for signal when the problem is not mine.
**Acceptance criteria:**
- *Given* no network, *when* the probe runs, *then* the app reports **offline** and offers what still works.
- *Given* a network but an unready server, *when* the probe runs, *then* the app reports **the service is unavailable** — never "check your connection", which sends the user looking for a fault that is ours.
- *Given* a probe failure, *when* it occurs, *then* the app **does not** block: a probe that could not run is not evidence of an outage.
- *Given* the probe, *when* it runs, *then* it uses `/health/ready` and not a feature route — a readiness check that costs a database query is one that gets called less often than it should.
**In scope:** `HttpConnectivityProbe`; the two-way distinction in FND-6's copy.
**Out of scope:** The offline banner and retry machinery — FND-6 built them.
**Technical notes:** `ConnectivityMonitor` is a `ChangeNotifier` with a `check()` method, not a stream.
**Definition of done:** Standard + both branches demonstrated with the server up and down.
**Dependencies:** FND-6 (built).
**Screen reference:** `mock_offline.png` — proposed design

---

**Title:** [WIR-3] Scheduled maintenance notice
**Epic:** `WIR`
**TOR references:** FR-GEN-10; NFR-REL-05
**Problem / context:** OPS-1 wired the live kill-switch (`GET /maintenance/status`). `GET /maintenance/notices` (`listForUser`) carries `@AllowAnonymous()` **but returns `[]` when there is no session** — its handler reads `if (!qlegal?.userId) return []`. So it does not reject an anonymous caller; it simply tells them nothing. **This ticket was in Wave FREE until the handler body was read, and moving it is the correction (`WN-069`).** The client has the copy for an advance notice and, until a session exists, still no source for it.
**User story:** As a user, I want to know the app is going down at nine tonight before I start a notarization at ten to nine.
**Acceptance criteria:**
- *Given* a scheduled window, *when* the app opens, *then* a plain-language banner states the window in **Manila time, 12-hour** (NFR-LOC-02).
- *Given* a window that has passed, *when* the app opens, *then* nothing is shown — a stale notice is worse than none.
- *Given* the list cannot be fetched, *when* it fails, *then* the app behaves exactly as before: **no banner, and no error**. A notice nobody could fetch is not an incident.
- *Given* a window that is currently active, *when* the live switch is also on, *then* the **maintenance screen wins** — the user is already stopped and a banner underneath is noise.
**In scope:** `HttpMaintenanceWindows`; the banner; precedence over the live switch.
**Out of scope:** The maintenance screen itself (OPS-1).
**Technical notes:** The audience enum is `all | enp | client`; the mobile app is the **client** audience. The lesson generalises: `@AllowAnonymous()` answers "will this route reject me?", not "will it tell me anything?" — read the handler body before placing a ticket in a no-dependency wave.
**Definition of done:** Standard + a banner rendered from a real scheduled window.
**Dependencies:** **BEN-1**, WIR-6; OPS-1 (built).
**Screen reference:** `mock_maintenance.png` — proposed design

---

**Title:** [WIR-4] Support ticket submission
**Epic:** `WIR`
**TOR references:** FR-SUP-01, FR-SUP-04; SF-27
**Problem / context:** `POST /tickets` (`submit`) carries `@AllowAnonymous()`. Today the only working escalation is the hotline; a user who cannot phone during opening hours has nothing.
**User story:** As a user who cannot ring during office hours, I want to leave a message and know it arrived.
**Acceptance criteria:**
- *Given* a help screen, *when* the user submits a ticket, *then* it is sent with the **SUP-1 help topic of the screen they came from**, so support knows where they were without asking.
- *Given* a submitted ticket, *when* accepted, *then* the returned **ticket `id`** is shown as the reference, selectable and copyable. It is a positive integer, not a formatted string — render it as one rather than inventing a prefix.
- *Given* no connectivity, *when* submission is attempted, *then* the message is kept and one-tap retry offered — never silently lost.
- *Given* the ticket body, *when* composed, *then* it carries **no document title, no name and no email** unless the user typed them. A support form that quietly attaches context is a form that leaks it.
**In scope:** `HttpSupportTickets`; the compose form; the reference display; retry.
**Out of scope:** Live chat (WIR-19).
**Technical notes:** The route is public — treat it as rate-limited and never auto-retry a submission (`NetworkPolicy` already refuses to auto-retry a write).
**Definition of done:** Standard + a ticket submitted from three different screens, each carrying its own help topic.
**Dependencies:** FND-4, SUP-1 (both built).
**Screen reference:** `mock_help.png` — proposed design

---

**Title:** [WIR-5] Notary booking-invite deep link
**Epic:** `WIR`
**TOR references:** FR-REQ-03; FR-NAV-05
**Problem / context:** `GET /appointments/booking-invite/resolve` is anonymous and resolves an **ENP booking-invite token** to that notary's identity — the link a notary shares so clients can book with them. The app has no way to open one. **This is not INV-1's signer invitation** — see the technical notes.
**User story:** As someone a notary sent a booking link to, I want the app to open on that notary, so that I do not have to search for them by name.
**Acceptance criteria:**
- *Given* a valid booking-invite link, *when* opened, *then* the app resolves it and starts a request pre-set to that notary.
- *Given* an invalid, expired or revoked token, *when* resolved, *then* the app says which in plain language and offers the directory instead (SF-26) — never a dead end.
- *Given* a token from the network, *when* resolved, *then* the app treats the response as **untrusted input** and renders no field it did not expect.
- *Given* a signed-out user, *when* the link is opened, *then* the invitation context is **stored** and offered on return — ONB-11's contract, not a second implementation (FR-ON-RES-04). **The storage and resume halves are provable in this wave; the leg *through* sign-in is not, because sign-in needs BEN-1.** Prove the round trip when WIR-6 lands, and say so in the ticket log rather than claiming it here.
**In scope:** `HttpBookingInviteResolver`; the deep-link route in `AppRoutes` **and** `RouteRegistry`; resume across sign-in.
**Out of scope:** INV-1's signer invitation, which has no contract.
**Technical notes:** **Do not wire this to `InvitationClient`.** INV-1 needs the opposite capability — a link a *client* sends a *counterparty* to come and sign. The names are similar and the directions are opposite (`WN-048`). `InvitationClient` keeps refusing until a signer-invitation contract exists.
**Definition of done:** Standard + all four token outcomes demonstrated.
**Dependencies:** REQ-1, ONB-11, NAV-1 (all built).
**Screen reference:** `mock_invite.png` — proposed design

---

**Title:** [WIR-6] Session, sign-in and secure token storage
**Epic:** `WIR`
**TOR references:** FR-AU-01..05; SEC-02, SEC-05; INT-02
**Problem / context:** AUTH-1 built the whole session layer — store, lifecycle, expiry, purge, biometric toggle — against `UnavailableAuthClient`, which refuses. BEN-1 makes the transport exist.
**User story:** As a returning user, I want to sign in once and stay signed in, and to be sure signing out leaves nothing behind on a shared phone.
**Acceptance criteria:**
- *Given* valid credentials, *when* the user signs in, *then* a token is issued and stored **in the encrypted vault under the `auth_` namespace**, never in shared preferences (SEC-02).
- *Given* an expired token, *when* any request is made, *then* it refreshes once and retries; a **second** failure signs the user out rather than looping.
- *Given* sign-out, *when* performed, *then* `SignOutPurge` clears every drawer and the server session is revoked. **A purge step that fails does not abort the others** — the existing contract.
- *Given* a 401 and a 403 `mfa_required`, *when* received, *then* they are **distinguished**: one is sign in again, the other is verify your code (`WN-038`).
- *Given* a device with biometrics, *when* the user enables the toggle, *then* the stored token is gated behind it (FR-AU-06).
**In scope:** `HttpAuthClient`; refresh with rotation; revoke on sign-out.
**Out of scope:** MFA (WIR-7); recovery (already live).
**Technical notes:** `Session` deliberately carries an **opaque `accountReference`** and no email — the design that forced INV-1's email comparison onto the server (`WN-048`). WIR-11 supplies the display identity; do not widen `Session` to carry it.
**Definition of done:** Standard + sign-in, refresh, expiry, revoke and purge each demonstrated against the live server.
**Dependencies:** **BEN-1**; AUTH-1 (built).
**Screen reference:** `mock_signin.png` — proposed design

---

**Title:** [WIR-7] OTP MFA
**Epic:** `WIR`
**TOR references:** FR-AU-03; SF-22; risk `R-02`
**Problem / context:** `GET/POST /email/mfa/{status,request,verify,preference}` are **published and implemented** — AUTH-2's ticket said mobile MFA was a backend gap and it is not (`WN-038`). `EmailVerifiedGuard` is global, so an MFA-enabled user gets `403 MFA required` on most routes until they verify; that 403 reaches every authenticated screen, which is why this comes early.
**User story:** As a user with two-factor turned on, I want to be asked for my code once and then get on with what I was doing.
**Acceptance criteria:**
- *Given* a `403 mfa_required` on **any** authenticated request, *when* received, *then* the app routes to the OTP screen and **resumes the original action** after verification — never dropping the user at Home.
- *Given* a resend, *when* requested, *then* the cooling-off period is honoured and the wait is stated. **`resendAvailableAt` currently equals `expiresAt`, which is 5× SF-22's ceiling** — see the technical notes.
- *Given* a wrong, expired, already-used or rate-limited code, *when* submitted, *then* each is distinguished in plain language.
- *Given* the OTP field, *when* rendered, *then* it accepts paste and autofill — six boxes over **one real field**, which is what makes that work.
**In scope:** `HttpMfaClient`; the 403 interceptor and resume; preference read/write in Settings.
**Out of scope:** Email verification (WIR-8) — a different route family with a different meaning.
**Technical notes:** Two real gaps found at AUTH-2 and still open. `resendAvailableAt = expiresAt` gives a 5-minute wait where SF-22 permits one minute — the same bug as `WN-029`. And the four verify failures are distinguishable **only by English prose**, so a machine-readable code is needed; raise both in writing (DES-04) rather than parsing the text.
**Definition of done:** Standard + both branches: a user with MFA succeeds, a user without it is never prompted.
**Dependencies:** **BEN-1**, WIR-6; AUTH-2 (built).
**Screen reference:** `mock_otp.png` — proposed design

---

**Title:** [WIR-8] Email verification
**Epic:** `WIR`
**TOR references:** FR-ON-05, FR-ON-06; FR-AU-02
**Problem / context:** `GET /email/verification/status`, `POST /email/verification/request` and `POST /email/verification/verify` exist. ONB-6 is built against `EmailVerifier`, which refuses. Verification issues the first session, which is why AUTH-1 precedes ONB-6 in the original build order.
**User story:** As a new user, I want the code to arrive and to be told what to do if it does not.
**Acceptance criteria:**
- *Given* a submitted address, *when* verification is requested, *then* the code is sent and the screen states where to look, **including the spam folder**.
- *Given* a correct code, *when* verified, *then* a session is issued and onboarding continues at the **next** step, not the first.
- *Given* an expired code, *when* submitted, *then* the app says it expired and offers a new one — distinct from "wrong code", which is a different mistake.
- *Given* a resend, *when* requested, *then* the cooling-off is honoured and stated.
- *Given* the user leaves and returns, *when* the screen reopens, *then* `status` decides what to show — never a stale local assumption.
**In scope:** `HttpEmailVerifier`; status-driven screen state.
**Out of scope:** MFA (WIR-7).
**Technical notes:** Test fixtures must use `example.com` / `example.ph` — the SEC-14 gate rejects non-synthetic addresses. And note `WN-036`: the approved copy shows `juan@email.com`, a live third-party mailbox, still awaiting a one-word Client fix.
**Definition of done:** Standard + a real code delivered, verified, expired and resent.
**Dependencies:** **BEN-1**; ONB-6, AUTH-1 (built).
**Screen reference:** `06-verify-email.png` — Annex A (binding)

---

**Title:** [WIR-9] Onboarding progress sync
**Epic:** `WIR`
**TOR references:** FR-ON-RES-01, FR-ON-RES-02, FR-ON-RES-05
**Problem / context:** `GET /onboarding/progress` and `POST /onboarding/step` exist. ONB-11 keeps progress **locally only**, so resume works after a force-close or reinstall on the same phone and not on a second device — which FR-ON-RES-01 requires.
**User story:** As someone who started on my phone and continued on a tablet, I want to carry on where I stopped.
**Acceptance criteria:**
- *Given* a completed step, *when* it completes, *then* the server is told, and **the local record is written first** — a crash between the two must not lose the step the user just finished.
- *Given* sign-in on a second device, *when* onboarding opens, *then* it resumes at the **furthest** step reached anywhere.
- *Given* local and server disagreeing, *when* resolved, *then* the **furthest** step wins. Sending a user back to a step they have already completed is the failure this prevents.
- *Given* no connectivity, *when* a step completes, *then* progress is kept locally and synced later — resume must not need a network.
- *Given* sign-out, *when* purged, *then* local progress is cleared as it is today; the server's copy is unaffected.
**In scope:** `HttpOnboardingProgressSource`; the merge rule; deferred sync.
**Out of scope:** The resume UI — ONB-11 built it.
**Technical notes:** `readInterruptedAction()` had a data-loss race fixed at NAV-1 — it deleted on any null parse, including "nothing there" (`WN-041`). Any new read path must return early on an empty record rather than deleting.
**Definition of done:** Standard + resume proven across a reinstall **and** a second device.
**Dependencies:** **BEN-1**, WIR-6; ONB-11 (built).
**Screen reference:** — (no new screen)

---

**Title:** [WIR-10] Identity verification
**Epic:** `WIR`
**TOR references:** FR-ON-07, FR-ON-08, FR-ON-09; SEC-08; INT-03; risk `R-04`
**Problem / context:** **The server side of KYC already exists** — `POST /onboarding/hyperverge/start` returns the transaction, SDK token, app ID, workflow ID and SDK version, and `POST /onboarding/hyperverge/sdk-callback` receives the result. `R-04` reads as though the whole integration is missing; what is missing is the **native SDK licence and keys**. ONB-8/ONB-9 are built against `IdCaptureSdk`, which refuses and draws no shutter at all.
**User story:** As a user, I want to prove who I am with my ID and my face, and to be told clearly if it did not work.
**Acceptance criteria:**
- *Given* the capture step, *when* started, *then* the app calls `start`, launches the native SDK with the returned parameters, and posts the result to `sdk-callback`.
- *Given* a rejection, *when* returned, *then* the reason is mapped to approved plain-language copy and the user gets **three attempts** before escalation (FR-ON-08).
- *Given* a denied camera permission, *when* encountered, *then* the app explains and offers the OS settings route (SEC-10) — a shutter is never drawn without permission.
- *Given* consent, *when* given, *then* it is recorded **before** capture begins (SEC-08). A capture with no recorded consent must not proceed.
- *Given* the SDK is unavailable, *when* the screen opens, *then* the current refusing behaviour stands — **no web-view fallback**, which changes the accessibility profile the SF-* criteria are tested against.
**In scope:** `HypervergeIdCaptureSdk`; the start/callback round trip; rejection mapping.
**Out of scope:** The SDK's own screens, whose accessibility limits are `R-06`.
**Technical notes:** A web-view fallback is **not** accepted as equivalent without written Client approval. Audit the SDK's screens against SF-30..35 as the **first** task, not the last.
**Definition of done:** Standard + a real capture, a real rejection and the three-attempt escalation.
**Dependencies:** **BEN-1**, WIR-6; the KYC licence and keys (`R-04`); ONB-7, ONB-8, ONB-9 (built).
**Screen reference:** `08-id-verification.png`, `09-liveness-check.png` — Annex A (binding)

---

**Title:** [WIR-11] Profile identity and legal-name change
**Epic:** `WIR`
**TOR references:** FR-SET-06; FR-NAV-04
**Problem / context:** `GET /profile/me`, `PUT /profile/me` and `GET /profile/identity-history` exist. SET-1's profile card shows the verification state and falls back to a neutral heading, because the app has **no name and no email**: `Session` carries an opaque reference by design and `/profile/me` was unreachable (`WN-057`). Home's greeting has the same gap.
**User story:** As a user, I want the app to know who I am, and to warn me before I change my legal name.
**Acceptance criteria:**
- *Given* a signed-in user, *when* Settings opens, *then* the real name and email are shown.
- *Given* the profile cannot be fetched, *when* it fails, *then* the app falls back to the neutral heading — **it never invents a name**. A test asserts *User*, *Guest*, *Unknown* and *null* never reach the screen.
- *Given* a legal-name change, *when* submitted, *then* the warning that re-verification may be required is shown **before** the change, and the outcome is stated after.
- *Given* a first name, *when* Home greets the user, *then* only the first name is used (NAV-1's existing rule).
**In scope:** `HttpProfileClient`; the Settings card; the name edit; Home's greeting.
**Out of scope:** Data-subject rights (WIR-22).
**Technical notes:** **Do not widen `Session`.** Its opaqueness is AUTH-1's deliberate design; the profile is a separate read with its own failure mode, and conflating them would put a name in the token store.
**Definition of done:** Standard + both branches: profile available, and profile unavailable falling back cleanly.
**Dependencies:** **BEN-1**, WIR-6; SET-1, NAV-1 (built).
**Screen reference:** `mock_settings.png` — proposed design

---

**Title:** [WIR-12] Document upload
**Epic:** `WIR`
**TOR references:** FR-DOC-01..04; SEC-05
**Problem / context:** `POST /files/for-open-upload` and `POST /appointments/{id}/meeting-documents` exist. DOC-1 built capture, page management, constraints and the upload manager against `DocumentUploader`, which refuses.
**User story:** As a user, I want to send my document and see that it arrived.
**Acceptance criteria:**
- *Given* a captured or chosen document, *when* uploaded, *then* progress is shown and completion is confirmed.
- *Given* a file above the limit, *when* chosen, *then* it is refused **before** the upload starts, with the limit stated in the units the user sees.
- *Given* a failure, *when* it occurs, *then* one-tap retry is offered and the copy says plainly that it **restarts** — implying progress was kept would be a lie until BEN-5.
- *Given* a temporary camera file, *when* the upload completes, *then* it is deleted from the device (SEC-05).
- *Given* connectivity is lost mid-upload, *when* it returns, *then* retry is offered and no duplicate is created server-side.
**In scope:** `HttpDocumentUploader`; progress; retry; temp-file cleanup.
**Out of scope:** Resume (BEN-5, WIR-24).
**Technical notes:** The server ceiling is **4 GB** (`SESSION_RECORDING_MAX_BYTES`, applied to every route), not the smaller figure a reader might assume. `NetworkPolicy` refuses to auto-retry a write — retry must be the user's tap.
**Definition of done:** Standard + a real upload, an oversize refusal and an interrupted retry.
**Dependencies:** **BEN-1**, WIR-6; DOC-1 (built).
**Screen reference:** `inapp_03-upload.png` — Annex A-2 (binding)

---

**Title:** [WIR-13] Document list, status and detail
**Epic:** `WIR`
**TOR references:** FR-DOC-05, FR-DOC-06, FR-DOC-09; SF-07; NFR-OFF-04
**Problem / context:** `GET /appointments`, `GET /quicksign` and `GET /appointments/{id}` are the real sources. DOC-2's list is cache-only and empty on a fresh install. The mapping already exists in the client: **three server vocabularies** — `virus_scan_status` (5), `QuicksignStatusEnum` (6) and `AppointmentStatusEnum` (7) — collapse to eight plain statuses (`WN-043`).
**User story:** As a user, I want to see everything I have sent and what is happening to each one, in words I understand.
**Acceptance criteria:**
- *Given* the list, *when* loaded, *then* appointments and quicksign projects appear together, each with its plain status.
- *Given* a document still being scanned, *when* shown, *then* it reads "being checked", **is not actionable**, and never looks like an error — **scanning wins over every other state**.
- *Given* an unrecognised server state, *when* received, *then* it falls back to "being checked" with support. A vocabulary gap in the client is not a defect in the user's document.
- *Given* no connectivity, *when* the list opens, *then* the cached list shows, marked stale, with an honest "we don't know when" if the timestamp is missing.
- *Given* a fetched list, *when* it arrives, *then* the cache is replaced and the sign-out purge still clears it (SEC-05).
**In scope:** `HttpDocumentSource`; merging the two sources; cache refresh.
**Out of scope:** The delivered document itself (WIR-20).
**Technical notes:** Map **every** state explicitly. A document can be `pending_signatures` while its file is still scanning, and showing "Ready to sign" would invite a tap on a file that might yet be withdrawn.
**Definition of done:** Standard + all eight plain statuses rendered from real data, and the offline list test.
**Dependencies:** **BEN-1**, WIR-6, WIR-12; DOC-2, DOC-3 (built).
**Screen reference:** `inapp_10-my-documents.png` — Annex A-2 (binding)

---

**Title:** [WIR-14] Request submission and booking quote
**Epic:** `WIR`
**TOR references:** FR-REQ-01, FR-REQ-02, FR-REQ-06, FR-REQ-07
**Problem / context:** `POST /appointments`, `POST /appointments/{id}/booking-quote`, `/accept`, `/decline`, `/cancel` and `GET /appointments/{id}/cancel-preview` exist, along with `GET /appointments/document-type-overview` — which **reads as public and is session-gated**, so it belongs here and not in Wave FREE. REQ-1 built the wizard against `IntentSync`, which refuses.
**User story:** As a user, I want to ask for a notary and be told what it will cost before I commit.
**Acceptance criteria:**
- *Given* a completed wizard, *when* submitted, *then* an appointment is created and its reference is shown.
- *Given* a quote, *when* returned, *then* the fee breakdown is shown **in full** before any payment step, and accepting is a separate, explicit action.
- *Given* a decline or a cancel, *when* chosen, *then* `cancel-preview` states the consequence **first** — a cancellation whose cost is discovered afterwards is the failure SF-24 exists to prevent.
- *Given* a submission that times out, *when* retried, *then* **no duplicate appointment is created** — the request carries an idempotency key.
- *Given* a draft, *when* the app is closed mid-wizard, *then* it survives and resumes (NFR-OFF-03).
**In scope:** `HttpRequestClient`; quote accept and decline; cancel with preview; idempotency.
**Out of scope:** Payment (WIR-15).
**Technical notes:** Use `AppointmentNotarizationTypeEnum` for the act, not `ActTypeEnum` (`WN-045`).
**Definition of done:** Standard + a real appointment created, quoted, accepted and cancelled, and a retried submission proven idempotent.
**Dependencies:** **BEN-1**, WIR-1, WIR-6, WIR-12; REQ-1 (built).
**Screen reference:** `inapp_02-start-notarization.png`, `mock_req_review.png` — Annex A-2 (binding) and proposed

---

**Title:** [WIR-15] Payment
**Epic:** `WIR`
**TOR references:** FR-REQ-05, FR-REQ-08, FR-REQ-09; INT-06
**Problem / context:** `POST /appointments/{id}/booking-quote/payment`, `GET .../brands`, `GET /payments/{id}` and the Visa SRC sub-flow all exist. REQ-2 built five explicit outcomes against `PaymentClient`, which refuses. **Four of the five map from a server status; timeout has none and cannot** (`WN-046`), and `refunded` maps to *success*.
**User story:** As a user, I want to pay and be told plainly whether it worked, and never to wonder whether I have been charged twice.
**Acceptance criteria:**
- *Given* a payment, *when* it succeeds, *then* the outcome is stated and the request moves on.
- *Given* a failure, *when* returned, *then* the reason is plain, **nothing is taken**, and retry is offered.
- *Given* a timeout, *when* it occurs, *then* the app says the outcome is **not yet known** and how to check — it never guesses, in either direction.
- *Given* a retried payment, *when* sent, *then* the user is **not charged twice** — idempotency proven by test, not by hope.
- *Given* a `refunded` status, *when* received, *then* it is treated as a **completed** payment, not a failure.
- *Given* payments are switched off remotely, *when* the screen opens, *then* OPS-1's feature gate degrades it gracefully — already wired.
**In scope:** `HttpPaymentClient`; brand list; status polling; idempotency.
**Out of scope:** The Visa SRC card-enrolment sub-flow unless the Client requires it in scope.
**Technical notes:** `POST .../payment/simulate` exists for staging drills. The timeout outcome has **no server status**; it is a client-side state and must stay one.
**Definition of done:** Standard + all five outcomes demonstrated, and a retried payment proven not to double-charge.
**Dependencies:** **BEN-1**, WIR-14; REQ-2 (built).
**Screen reference:** `mock_req_review.png` — proposed design

---

**Title:** [WIR-16] Pre-join lobby and session token
**Epic:** `WIR`
**TOR references:** FR-VID-01, FR-VID-02, FR-VID-03; INT-04
**Problem / context:** **`POST /sessions/lobby-check` exists**, as do `GET /sessions/location/lobby-status`, `POST /sessions/location/{verify,vpn-check}`, `POST /sessions/presence/capture` and `POST /sessions/join-token` — whose own summary says *"after lobby checks"*, so the backend already models the ordering VID-1 enforces. VID-1 built the lobby against `SessionJoinClient`, which refuses.
**User story:** As a user about to meet my notary, I want to find out my camera does not work **before** the session starts, not during it.
**Acceptance criteria:**
- *Given* the lobby, *when* opened, *then* server-side checks run **before** a join token is requested — the ordering the route summary states.
- *Given* a failed check, *when* reported, *then* it names what to do about it and does not block a user whose equipment is fine (FR-VID-02).
- *Given* a check that could not run, *when* reported, *then* it is **unknown**, never a pass and never a block.
- *Given* all checks pass, *when* the user joins, *then* a join token is issued and the session opens.
- *Given* a location or VPN check failure, *when* returned, *then* it is stated in plain language — a notarial act has a jurisdiction and the user must understand why it matters.
**In scope:** `HttpSessionJoinClient`; the check ordering; token issue.
**Out of scope:** The video itself (`INT-04`, LiveKit).
**Technical notes:** Video still needs LiveKit configuration. The lobby is useful **before** that lands: it turns "unknown" checks into real ones.
**Definition of done:** Standard + every check state demonstrated, and the ordering proven by test.
**Dependencies:** **BEN-1**, WIR-6; VID-1 (built).
**Screen reference:** `inapp_06-notary-ready.png`, `mock_lobby.png` — Annex A-2 (binding) and proposed

---

**Title:** [WIR-17] Live session state, recording and in-session messages
**Epic:** `WIR`
**TOR references:** FR-VID-04..10; SEC-06, SEC-08
**Problem / context:** `PUT /sessions/{id}/status`, `POST /sessions/{id}/recording/{start,stop}`, `POST /sessions/{id}/meeting/{pause,resume}`, `GET/POST /sessions/{id}/messages` and `POST /sessions/presence/capture` all exist. VID-2 built the five controls, the reconnection model and the signature step against seams that refuse.
**User story:** As a user in a notarial session, I want the app to keep up with what is happening and to tell me if I drop out.
**Acceptance criteria:**
- *Given* the session, *when* its status changes, *then* the app reflects it — including the notary ending it.
- *Given* recording starts, *when* it does, *then* the disclosure is shown and **acknowledgement is recorded** before recording proceeds (SEC-08). If it cannot be recorded, the app does not proceed as though it had been.
- *Given* the user disconnects, *when* it happens, *then* up to **three** reconnection attempts run with the elapsed time visible, then a clear failure with a rejoin path.
- *Given* the notary disconnects, *when* it happens, *then* the user is told to wait rather than shown their own failure — a different state with different copy.
- *Given* in-session messages, *when* exchanged, *then* they render and send.
**In scope:** `HttpSessionRuntime`; status; recording; messages; presence.
**Out of scope:** Realtime push of these events (WIR-18); the media itself (`INT-04`).
**Technical notes:** Polling is **not** an acceptable substitute for WIR-18. Polling would show a notary who left two minutes ago, which in a legal proceeding is worse than showing nothing — the reason `SessionEvents` refuses rather than polls.
**Definition of done:** Standard + a real session driven through join, record, disconnect, reconnect and end.
**Dependencies:** **BEN-1**, WIR-16; VID-2 (built).
**Screen reference:** `inapp_07-video-session.png`, `inapp_08-review-sign.png` — Annex A-2 (binding)

---

**Title:** [WIR-18] Realtime events over Socket.IO
**Epic:** `WIR`
**TOR references:** INT-05; FR-VID-05; FR-GEN-10; NFR-REL-05
**Problem / context:** The `/events` gateway exists with `emitToSession`, `emitToDm`, `emitToUser` and an `emitToUserScoped` variant that rejects cross-user emits. **Its handshake resolves the session with the same `getSession` call as the HTTP layer**, so BEN-1 unblocks it too. No Socket.IO client is wired on mobile.
**User story:** As a user in a session, I want the screen to change when something happens, not when I next pull to refresh.
**Acceptance criteria:**
- *Given* a signed-in app, *when* it connects to `/events`, *then* the handshake authenticates with the same token as the HTTP client.
- *Given* a session event, *when* emitted, *then* the UI updates without a poll.
- *Given* the socket drops, *when* it does, *then* it reconnects with backoff, and the app **does not** silently fall back to polling — a stale view in a legal proceeding is worse than an honest disconnected state.
- *Given* a maintenance event, *when* emitted, *then* OPS-1's banner appears without waiting for the next config fetch.
- *Given* the socket cannot connect at all, *when* that happens, *then* the app degrades to the built HTTP behaviour and says the live view is unavailable.
**In scope:** The Socket.IO client; `HttpSessionEvents`; reconnection; the maintenance channel.
**Out of scope:** Push notifications (BEN-2) — a different transport for a different situation.
**Technical notes:** `emitToUserScoped` rejects cross-user emits and records the attempt; the client should never receive another user's event, and a test should assert it does not act on one if it does.
**Definition of done:** Standard + a session event, a DM event and a maintenance event each observed live.
**Dependencies:** **BEN-1**, WIR-17.
**Screen reference:** `mock_session.png` — proposed design

---

**Title:** [WIR-19] In-app support direct messages
**Epic:** `WIR`
**TOR references:** FR-SUP-01, FR-SUP-02, FR-SUP-03; SF-27; INT-09
**Problem / context:** **The platform has its own DM system.** `GET /messages/peers/support` lists ENA and admin contacts, `POST /messages/conversations/open` starts a conversation, `POST /messages` sends, and `POST /messages/conversations/{id}/read` tracks read state. `INT-09` is recorded as "chat vendor unselected"; **this may close it without a vendor at all.**
**User story:** As a user with a problem I cannot solve from the FAQ, I want to message a person and see their reply in the app.
**Acceptance criteria:**
- *Given* the help screen, *when* the user taps chat, *then* a conversation with a support peer opens.
- *Given* a sent message, *when* delivered, *then* it appears in the thread and the reply arrives without a manual refresh (WIR-18) or on next open (before it).
- *Given* an unread reply, *when* one exists, *then* it is surfaced in NOT-1's notification centre — the one place the user already looks.
- *Given* no support peer is available, *when* the list is empty, *then* the hotline is offered instead. **The chat control is never drawn as available when it is not.**
- *Given* the conversation, *when* opened from a screen, *then* the SUP-1 help topic of that screen is included, so support knows where the user was.
**In scope:** `PlatformSupportChatOpener`; the conversation UI; unread surfacing.
**Out of scope:** The marketing chatbot — see the technical notes.
**Technical notes:** **Do not wire `POST /chatbot/chat`.** Its contract says *"scoped to public marketing content"*; a user whose liveness check just failed would get marketing answers, which is worse than the current honest "chat isn't available, here is the hotline". If this ticket succeeds, recommend closing `INT-09` and the associated vendor selection.
**Definition of done:** Standard + a real conversation opened, sent, replied to and marked read.
**Dependencies:** **BEN-1**, WIR-6; FND-4, SUP-1, NOT-1 (built).
**Screen reference:** `mock_help.png` — proposed design

---

**Title:** [WIR-20] Notarized document download and share
**Epic:** `WIR`
**TOR references:** FR-DEL-02, FR-DEL-03, FR-DEL-05; SEC-05; NFR-OFF-04
**Problem / context:** `GET /files/{id}` streams a file object behind `FileObjectTenancyGuard`; the sealed PDF is `quicksignProjects.notarizedFileObjectId`. DEL-1's **verification already works** against the public route; only the file itself is unreachable, so the downloader refuses rather than writing a placeholder — a zero-byte "notarized document" is the one a user would take to a bank.
**User story:** As a user, I want to save my notarized document and send it on.
**Acceptance criteria:**
- *Given* a completed document, *when* downloaded, *then* the sealed PDF is written to app-private storage and readable offline (NFR-OFF-04).
- *Given* a saved copy, *when* the OS share sheet is used, *then* the file is shared.
- *Given* sign-out, *when* performed, *then* the **files are deleted**, not just their records — a purge that clears an index and leaves the PDFs is a purge in name only.
- *Given* the retention limit once Annex E **#14** is answered, *when* it passes, *then* the file is deleted; until then nothing expires on a schedule nobody approved.
- *Given* the document password, *when* handled, *then* it is **never** placed on a shareable surface. It opens the sealed PDF and is not the verification code.
**In scope:** `HttpNotarizedDocumentDownloader`; a real share sheet; retention wiring.
**Out of scope:** Verification (already live).
**Technical notes:** The delivery model deliberately has **no field** that could carry `documentPassword`. Keep it that way — a field that could carry it onto a shareable surface eventually will.
**Definition of done:** Standard + download, offline read, share and sign-out deletion each demonstrated.
**Dependencies:** **BEN-1**, WIR-13; DEL-1 (built).
**Screen reference:** `inapp_09-completed.png` — Annex A-2 (binding)

---

**Title:** [WIR-21] Push registration and delivery
**Epic:** `WIR`
**TOR references:** FR-NOT-01, FR-NOT-03, FR-NOT-06; AC-F-05
**Problem / context:** NOT-1 is fully built — permission policy, quiet hours, categories, notification centre, deep-link resolution for foreground, background and terminated — behind `UnavailablePushRegistrar`, which refuses rather than returning a fake token.
**User story:** As a user, I want my phone to tell me when my notary is ready.
**Acceptance criteria:**
- *Given* sign-in and a granted permission, *when* registration runs, *then* the device is registered and the token stored in the vault.
- *Given* sign-out, *when* the purge runs, *then* the token is retired server-side **and** deleted locally; a server failure does **not** abort the purge or report a failed sign-out.
- *Given* a tapped notification, *when* the app is in the foreground, background or **terminated**, *then* it opens the exact screen — the terminated case parks the target and claims it **once**.
- *Given* a locked device, *when* a notification arrives, *then* the preview shows the app name and a neutral sentence — no document name, party or status.
- *Given* the permission was never asked, *when* the app first launches, *then* **it is not asked** — first launch is not a permitted moment (SEC-10).
**In scope:** A push plugin that does **not** prompt on registration; `FirebasePushRegistrar`; the three-state handlers.
**Out of scope:** Server-side fan-out (BEN-2).
**Technical notes:** **`awesome_notifications` must not be reintroduced.** Merely registering it prompts for iOS authorization, because its constructor syncs the app badge — putting a system dialog over a blank app on first launch (`WN-026`). Whichever plugin is chosen must not prompt as a side effect of initialisation.
**Definition of done:** Standard + AC-F-05's three-state delivery recorded on both platforms.
**Dependencies:** **BEN-2**, WIR-6; NOT-1 (built).
**Screen reference:** `inapp_11-notifications.png` — Annex A-2 (binding)

---

**Title:** [WIR-22] Data-subject rights
**Epic:** `WIR`
**TOR references:** SEC-12; FR-SET-04
**Problem / context:** SET-1 built all four rights with their plain consequence statements and the receipt model against `UnavailableDataRightsClient`, which **throws rather than returning an empty consent list** — an empty list renders as "you have agreed to nothing", which is false.
**User story:** As a user, I want to exercise my privacy rights from the app and get a receipt.
**Acceptance criteria:**
- *Given* the privacy screen, *when* opened, *then* the consents recorded at ONB-7 are listed with their dates and purposes.
- *Given* a copy or deletion request, *when* submitted, *then* the **receipt reference** is shown and is selectable.
- *Given* a withdrawal the server refuses as unlawful, *when* refused, *then* the server's reason is shown — the client does not decide lawfulness.
- *Given* deletion, *when* requested, *then* it is confirmed first with its consequence named; **only erasure is confirmed**, because a dialog in front of all four teaches the user to dismiss the one that matters.
- *Given* a request sent twice, *when* it is, *then* one request is recorded.
**In scope:** `HttpDataRightsClient`; consent list; the four operations.
**Out of scope:** The UI — SET-1 built it.
**Technical notes:** `DataRightReceipt.fromJson` returns **null** for a blank reference, so a receipt without one cannot be displayed. Keep that.
**Definition of done:** Standard + each right demonstrated end to end with its receipt.
**Dependencies:** **BEN-3**, WIR-6; SET-1 (built).
**Screen reference:** `mock_settings.png` — proposed design

---

**Title:** [WIR-23] Forced update
**Epic:** `WIR`
**TOR references:** NFR-REL-02; AC-F-03
**Problem / context:** OPS-1's screen, version comparison and store-failure fallback are built and tested against injected values. BEN-4 supplies the number.
**User story:** As a user on an old build, I want to be told clearly and sent to the store.
**Acceptance criteria:**
- *Given* a build below the minimum, *when* the app opens, *then* the approved screen appears and the app is unusable **except** that help remains reachable (NFR-REL-02).
- *Given* the store link, *when* it cannot be opened, *then* the fallback appears — **after** the attempt, never pre-emptively.
- *Given* the version cannot be parsed, *when* checked, *then* the app runs.
- *Given* the config fetch fails, *when* it does, *then* last-known-good applies and the app is not locked out by our own network error.
**In scope:** Reading the published minimum; the real `storeOpener` once the application ID is fixed.
**Out of scope:** The screen (OPS-1).
**Technical notes:** The application ID is settled as `com.quanbyit.qlegal` (`WN-163`/`WN-164`), which makes the Play listing URL derivable. The App Store URL still needs access item **A-13**: it is keyed by a numeric App Store ID that does not exist until the app is created in App Store Connect, and a guessed one would send a locked-out user to somebody else's app.
**Definition of done:** Standard + the forced-update drill on both platforms against staging.
**Dependencies:** **BEN-4**; A-13 for the store link; OPS-1 (built).
**Screen reference:** `mock_maintenance.png` — proposed design

---

**Title:** [WIR-24] Resumable upload
**Epic:** `WIR`
**TOR references:** FR-DOC-03; **NFR-OFF-02**
**Problem / context:** DOC-1's upload manager, progress and retry are built; only resume is missing, and it is missing because the server has no chunked route (BEN-5).
**User story:** As a user on a slow connection, I want an interrupted upload to carry on rather than start again.
**Acceptance criteria:**
- *Given* an interrupted upload, *when* connectivity returns, *then* it resumes from where it stopped and the copy says so — replacing the current, honest "it restarts".
- *Given* a resumed upload, *when* complete, *then* the file is byte-identical to a single-shot upload.
- *Given* the app is killed mid-upload, *when* reopened, *then* the pending upload is offered for resumption (`BackgroundTransfer`).
- *Given* the server does not support resume, *when* detected, *then* the app falls back to restart-with-retry — **the current behaviour must not regress** if BEN-5 is rolled back.
**In scope:** Chunked upload in `UploadManager`; `BackgroundTransfer`; the copy change.
**Out of scope:** The server route (BEN-5).
**Technical notes:** The fallback matters: a client that only knows how to resume is a client that cannot upload at all if the route is withdrawn.
**Definition of done:** Standard + an interrupted-and-resumed upload, and the fallback proven.
**Dependencies:** **BEN-5**, WIR-12; DOC-1 (built).
**Screen reference:** `mock_doc_add.png` — proposed design

---

**Title:** [WIR-25] Onboarding account creation
**Epic:** `WIR`
**TOR references:** FR-ON-05, FR-ON-06
**Problem / context:** `your_email_route.dart` binds `UnavailableEmailRegistrar`, so Annex A screen 5 refuses every address and no user has ever reached screen 6. The screen, its validation, its duplicate-routing shape and its error surface are built and tested; the seam has nothing to call until BEN-6 lands.
**User story:** As a new user, I want the address I typed to actually start my account, so that onboarding continues instead of stopping at step 5.
**Acceptance criteria:**
- *Given* a new address, *when* submitted, *then* `HttpEmailRegistrar` returns `EmailAccepted` and the flow advances to ONB-6 — with the token persisted through AUTH-1's store, because ONB-6's routes are session-bound.
- *Given* a registered address, *when* submitted, *then* `DuplicateAccountSignal` recognises the server's own `USER_ALREADY_EXISTS` and the screen offers sign-in pre-filled — **`EmailAlreadyRegistered`, never `EmailSubmissionFailed`** (ONB-5 AC 3).
- *Given* an outage, *when* it occurs, *then* the existing failure surface is unchanged — including the reveal fixed in `WN-088`.
- *Given* the refusal test, *when* the seam is replaced, *then* it becomes the wiring test rather than being deleted (sequencing rule 2).
**In scope:** `HttpEmailRegistrar`; the provider binding; session persistence on acceptance.
**Out of scope:** The route itself (BEN-6). ONB-6's verifier, already wired at WIR-8.
**Technical notes:** `UnavailableEmailRegistrar` returns `FailureKind.unknown`, which renders as "Something unexpected happened" — accurate about the symptom, misleading about the cause. It stays that way until BEN-6 lands: the alternative is copy that explains a gap the user cannot act on, and `WN-088` records why the seam keeps refusing rather than being softened.
**Definition of done:** Standard + Annex A screens 5 → 6 → 7 completed against the real server on both platforms.
**Dependencies:** **BEN-6**, WIR-1 (session store); ONB-5, ONB-6 (built).
**Screen reference:** `05-your-email.png` — Annex A — approved screen (binding design reference)

---

**Title:** [WIR-26] Sign in with Google
**Epic:** `WIR`
**TOR references:** FR-AU-01; FR-VID-03
**Problem / context:** With BEN-7's clients in place, the phone still needs the control. Until then the lobby explains the block rather than hiding it: a guest missing a Google link is told so by name, which is the difference between a door and a wall (`WN-090`).
**User story:** As someone whose account is on Google, I want to sign in with it on my phone rather than remembering another way in.
**Acceptance criteria:**
- *Given* the sign-in screen, *when* Google is configured, *then* the control is offered; *when* it is not, *then* **it is not drawn at all** — a button that cannot succeed is the defect `WN-089` removed from this same screen.
- *Given* a tap, *when* the native sheet returns an id token, *then* it is exchanged at `POST /auth/sign-in/social` and the session is persisted through AUTH-1's store like any other.
- *Given* a cancelled sheet, *when* the user backs out, *then* nothing is reported as an error — cancelling is a choice, not a fault.
- *Given* a guest who signs in with Google, *when* they return to the lobby, *then* `guest_requires_google` no longer refuses them.
**In scope:** The dependency; per-platform configuration; the control; token exchange; session persistence.
**Out of scope:** The OAuth clients (BEN-7).
**Technical notes:** The lobby copy added for `guestNeedsGoogle` becomes reachable-but-rare once this lands; it stays, because a user can still arrive with an unlinked account.
**Definition of done:** Standard + a guest joining a session on both platforms.
**Dependencies:** **BEN-7**, WIR-1 (session store).
**Screen reference:** `mock_signin.png` — proposed design, pending DSG-1 approval

---

## 4. Coverage check

| Check | Result |
|---|---|
| Tickets defined | **33** (7 `BEN`, 26 `WIR`) |
| Tickets in the numbered build sequence | 33 of 33, no gaps, no duplicates |
| Tickets needing **nothing** from anyone | 5 (WIR-1..WIR-5) |
| Tickets unblocked by **BEN-1 alone** | 15 |
| Refusing seams replaced when all 33 land | 18 |
| Backend routes newly used | 60+ of the 437 published |
| Tickets blocking **every** user's first run | 1 (BEN-6 → WIR-25) |

## 5. What these tickets deliberately do **not** do

* **They do not delete a refusing seam without a tested replacement.** Each refusal test becomes
  the wiring test for the same capability.
* **They do not build a client-side substitute for a backend gap** (TOR Sec. 3.5). A `BEN`
  ticket that slips holds its `WIR` ticket; the `WIR` ticket does not grow a workaround.
* **They do not resolve an open item by assuming an answer.** SGN-1 stays blocked on Annex E
  **#24** — the quicksign module is the notarial signing pipeline and does not settle whether
  intent (b) is a distinct e-signature service. Building on it would be assuming the answer
  `FR-SGN-01` forbids.
* **They do not change any approved screen.** Every one of these tickets fills a screen that
  already exists and is already signed off against its annex. **BEN-6 names the pressure to
  break this rule and rejects it**: adding a password step to onboarding would make screen 5
  work today and would contradict AUTH-1, which specifies the flow as passwordless.

**One correction to this document.** BEN-6 and WIR-25 were added after it was first written.
The original audit walked the backend outward and matched routes to seams, so it never asked
the question that had no route to find: *what creates the account?* Onboarding — the one flow
every user takes, and the only one whose absence stops all the others — was the gap it missed.
Found from the running app, not from the source (`WN-088`).
