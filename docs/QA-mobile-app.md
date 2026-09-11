# QLegal Mobile — QA Tickets (Verification Hand-off)

Primary verification guide for the Flutter app at `apps/mobile`. Vertical slices as QA tickets, features as epics, walking skeleton first. Every story's actor is the **route gate / verification state / feature flag** its acceptance criteria enforce (`RouteGate.open`, `verified` vs browse-only, ops feature flags). These tickets re-validate the completed implementation against the original developer hand-off. Stack: Flutter/Dart · Riverpod · go_router · Dio (bearer token + TLS pinning) · LiveKit + socket.io (video session) · HyperVerge KYC (`hyperkyc_flutter`) · DocuSign (embedded document signing) · Better Auth backend.

**Build-config note:** Many integrations are gated behind build-time `--dart-define-from-file` (`lib/core/config/app_config.dart`). On a plain `flutter run`, Google Sign-In, KYC, payments, MFA transport, and video may render honest "unavailable" states by design. **QA must test both configured and unconfigured builds.** Platform gaps (Android vs iOS) are called out per ticket — several require physical devices (iOS Simulator has no camera/mic/screen-share).

---

## 1. Epic map

| Epic key | Label | Source | Note | 
|---|---|---|---|
| `QA-foundation` | Foundation & Shell QA | `main.dart`, `lib/core/` | Bootstrap, session restore, network shell/offline, ops gating. Prerequisite for all other QA. |
| `QA-auth` | Authentication QA | `lib/features/auth/`, `lib/core/auth/` | Login (email + Google), MFA/OTP, session expiry, recovery. |
| `QA-onboarding` | Identity Onboarding (KYC) QA | `lib/features/onboarding/` | 10-step Annex A flow: email verify, ID capture, liveness, resume. |
| `QA-home` | Home & Verification Gating QA | `lib/features/home/` | Dashboard hero, browse-only gating for unverified users. |
| `QA-documents` | Documents QA | `lib/features/documents/` | Add-source, multi-page capture, resumable upload, list/search, preview. |
| `QA-request` | Request & Booking QA | `lib/features/request/` | 4-step wizard, fee/quote accept-decline, booking invite. |
| `QA-session` | Notarial Session QA | `lib/features/session/` | Lobby readiness, live video, reconnect, chat, two-signature signing. |
| `QA-delivery` | Delivery QA | `lib/features/delivery/` | Completion, notarized document (verification code, download/share, offline). |
| `QA-payment` | Payment QA | `lib/features/payment/` | Hand-off + 5 outcomes, double-charge guards. |
| `QA-invitation` | Invitation QA | `lib/features/invitation/` | Signer invite landing, 6 outcomes. |
| `QA-notifications` | Notifications QA | `lib/features/notifications/` | Inbox, contextual permission pre-prompt, deep links. |
| `QA-settings` | Settings QA | `lib/features/settings/` | Text size, appearance, language, privacy/data rights, sign out. |
| `QA-help` | Help & Support QA | `lib/features/help/` | Help topics, support chat, support ticket. |
| `QA-platform` | Platform & Security QA | `lib/core/security/`, native manifests | Screen-capture, screen-share, biometric, TLS pinning, deep-link gap, a11y, localization. |

---

## 2. Build order (QA execution order)

**Foundation (spine first)**
1. `QA-FND-1` — App bootstrap: session restore → routed shell → offline handling
2. `QA-FND-2` — Ops gating: forced-update, maintenance, feature-flag degrade

**Release 1 — get in and get verified**
3. `QA-AUTH-1` — Login (email/password + Google) + session-expiry handling
4. `QA-AUTH-2` — MFA/OTP challenge + account recovery
5. `QA-ONB-1` — Identity onboarding: email verify → ID capture → liveness → success
6. `QA-ONB-2` — Resume + explore (browse-only) intent
7. `QA-HOME-1` — Dashboard + verification-required gating

**Release 2 — the core notarization journey**
8. `QA-DOC-1` — Add & capture a document, resumable upload
9. `QA-DOC-2` — Document list: search, filter, preview, offline staleness
10. `QA-REQ-1` — Notarization request wizard + fee review
11. `QA-REQ-2` — Booking quote (accept/decline) + booking invite
12. `QA-PAY-1` — Payment hand-off + outcomes + double-charge guards
13. `QA-SESS-1` — Session lobby readiness & join
14. `QA-SESS-2` — Live session: video controls, reconnect, chat
15. `QA-SESS-3` — Two-signature signing (document + notarial book entry)
16. `QA-DEL-1` — Completion + notarized document (verify code, download/share, offline)

**Release 3 — supporting surfaces**
17. `QA-INV-1` — Signer invitation landing (all outcomes)
18. `QA-NOTIF-1` — Notification centre + contextual permission pre-prompt
19. `QA-SET-1` — Settings, privacy/data rights, sign out
20. `QA-HELP-1` — Help, support chat, support ticket

**Release 4 — cross-cutting platform pass**
21. `QA-PLAT-1` — Screen-capture & screen-share protection (Android vs iOS)
22. `QA-PLAT-2` — Security: TLS pinning, biometric policy, deep-link registration
23. `QA-PLAT-3` — Accessibility & localization (200% scale, screen reader, EN only shipped, Asia/Manila, PHP)

---

## 3. Full tickets

### Epic: `QA-foundation`

---

**Title:** [QA-FND-1] App bootstrap — session restore, routed shell, offline handling
**Epic:** `QA-foundation`
**Problem / context:** `main.dart` restores a session from Keychain/Keystore before the first frame so returning users "just open the app." Re-verify bootstrap, the routed shell, and the connectivity shell (`lib/core/shell/`) remain intact after all later tickets.
**User story:** As a QA engineer, I want to confirm that a returning user is restored into the app, a signed-out user lands on onboarding, and network loss is handled gracefully so that the foundation is solid.
**Acceptance criteria:**
- *Given* a stored valid session, *when* the app cold-starts, *then* the user is routed into the authenticated shell without a login prompt.
- *Given* no stored session, *when* the app starts, *then* the user lands on the onboarding welcome route (`RouteGate.open`).
- *Given* connectivity is lost, *when* the user navigates, *then* the offline banner shows and requests surface typed `QFailure` copy (not raw errors), via `ShellInterceptor`.
- *Given* a request exceeds the 10s connect/receive timeout, *when* it hangs, *then* a timeout warning is shown, not an indefinite spinner.
**In scope:** `main.dart` bootstrap order (session restore, crash reporter, TLS adapter), `app_router.dart` initial route decision, connectivity monitor + offline banner + timeout warning (`lib/core/shell/`), `failure_mapper.dart`.
**Out of scope:** Login form itself (`QA-AUTH-1`); ops gating (`QA-FND-2`).
**Technical notes:** Confirm session restore completes before first frame (no login flash for returning users). Toggle airplane mode mid-navigation and capture the offline banner + failure copy. Verify DNS-probe connectivity monitor, not just OS reachability.
**Definition of done:** All acceptance criteria pass · restore-before-first-frame verified · offline evidence (screenshots) attached · no regressions.
**Dependencies:** none.

---

**Title:** [QA-FND-2] Ops gating — forced update, maintenance, feature-flag degrade
**Epic:** `QA-foundation`
**Problem / context:** `lib/features/ops/` can replace the whole app (forced-update, maintenance) or degrade individual gated screens (notarize/sessions/payments flags). Re-verify each gate blocks correctly while help stays reachable.
**User story:** As a QA engineer, I want to confirm that operational gates take over the app or degrade features correctly so that users are never stranded on a broken screen during an outage.
**Acceptance criteria:**
- *Given* the client is below minimum version, *when* the app starts, *then* the forced-update screen replaces the app and help remains reachable.
- *Given* the server reports maintenance, *when* the app loads, *then* the maintenance screen shows with the support hotline.
- *Given* a feature flag (notarize / sessions / payments) is disabled, *when* the user opens that screen, *then* it degrades to a "paused — here's what still works" state plus help, rather than crashing.
- *Given* all flags on and a supported version, *when* the app loads, *then* no gate is shown.
**In scope:** `forced_update_screen.dart`, `maintenance_screen.dart`, `feature_gate.dart`, `operational_gate.dart`, `maintenance_notice_banner.dart`.
**Out of scope:** The gated features themselves (their own tickets).
**Technical notes:** Drive each flag from server/config. Confirm forced-update and maintenance replace the entire app (not just a banner). Capture each gated screen's degraded state.
**Definition of done:** All acceptance criteria pass · each gate captured · help reachable under forced-update proven · evidence attached.
**Dependencies:** QA-FND-1.

---

### Epic: `QA-auth`

---

**Title:** [QA-AUTH-1] Login (email/password + Google) and session-expiry handling
**Epic:** `QA-auth`
**Problem / context:** `lib/features/auth/` + `lib/core/auth/`. Login by email+password or Google (`exchangeGoogleIdToken`); session carried as bearer token; `SessionExpiryInterceptor` maps 401 → sign-out. Re-verify credential validation, error copy, and mid-task expiry return-path.
**User story:** As a QA engineer, I want to confirm that valid credentials sign in, invalid ones show the right error, and an expired session returns the user to where they were so that access remains correct and recoverable.
**Acceptance criteria:**
- *Given* valid email/password (password ≥ 8 chars), *when* submitted, *then* a bearer session is established and the user is routed onward.
- *Given* a 7-char password or malformed email, *when* submitted, *then* client-side validation blocks submit with an inline (persistent) error banner, not a transient snackbar.
- *Given* wrong credentials (401 on sign-in), *when* submitted, *then* copy reads "wrong credentials" (not "session expired"); a 429 shows throttle copy.
- *Given* Google Sign-In is unconfigured, *when* the login screen loads, *then* the Google button renders an honest unavailable state (no crash).
- *Given* a session expires mid-task (any request 401), *when* the interceptor fires, *then* the user is signed out and the return path is recorded so they resume after re-auth.
**In scope:** `login_screen.dart`, `http_auth_client.dart`, `google_identity.dart`, `session_controller.dart`, `SessionExpiryInterceptor`, `app_router.dart` `_recordReturnPath`.
**Out of scope:** MFA/OTP (`QA-AUTH-2`); recovery (`QA-AUTH-2`).
**Technical notes:** Distinguish sign-in 401 (wrong creds) from mid-session 401 (expiry) — different copy. Verify show/hide password toggle. Test unconfigured Google build. Capture return-path resume after forced expiry.
**Definition of done:** All acceptance criteria pass · error-copy distinction proven · return-path resume captured · evidence attached.
**Dependencies:** QA-FND-1.

---

**Title:** [QA-AUTH-2] MFA/OTP challenge and account recovery
**Epic:** `QA-auth`
**Problem / context:** An MFA challenge (`MfaChallengeInterceptor`) can arrive on ANY request, not only login. Recovery offers reset-by-email and sign-in-by-emailed-code. Re-verify the OTP challenge and recovery paths.
**User story:** As a QA engineer, I want to confirm the OTP challenge validates and throttles correctly and that recovery paths work so that MFA and lockout recovery remain reliable.
**Acceptance criteria:**
- *Given* a protected action triggers MFA, *when* the challenge arrives on any request, *then* the OTP screen is presented and the original action resumes on success.
- *Given* the OTP field, *when* fewer than 6 digits are entered, *then* submit is blocked client-side.
- *Given* a resend, *when* requested, *then* the countdown is driven by the server `resendAvailableAt` (5 min), and resend is disabled during the countdown.
- *Given* MFA transport is unconfigured, *when* the challenge would arrive, *then* an honest unavailable state is shown.
- *Given* the recovery chooser, *when* the user picks reset-by-email or sign-in code, *then* the corresponding flow completes.
**In scope:** `otp_screen.dart`, `http_mfa_client.dart`, `mfa_challenge.dart`, `recovery_screen.dart`, `recovery_email_screen.dart`, `sign_in_code_route.dart`, `recovery_client.dart`.
**Out of scope:** Password change UI in settings.
**Technical notes:** Confirm resend uses server timestamp (5 min), not a hardcoded 60s. Trigger MFA from a non-login request to prove interceptor scope. Test unconfigured MFA build.
**Definition of done:** All acceptance criteria pass · server-driven resend proven · any-request MFA proven · evidence attached.
**Dependencies:** QA-AUTH-1.

---

### Epic: `QA-onboarding`

---

**Title:** [QA-ONB-1] Identity onboarding — email verify → ID capture → liveness → success
**Epic:** `QA-onboarding`
**Problem / context:** 10-step Annex A flow using the HyperVerge KYC SDK for ID capture and liveness. Re-verify the happy path end to end, including camera permission handling and the verified vs pending-review outcomes.
**User story:** As a QA engineer, I want to confirm a new user can complete identity verification from name through liveness so that the KYC gate produces a verified (or pending-review) account correctly.
**Acceptance criteria:**
- *Given* the onboarding flow, *when* the user proceeds welcome → how-it-works → choose-option → name → email → verify-email (OTP), *then* each step advances and email OTP verifies.
- *Given* the identity intro, *when* the user reaches ID capture, *then* the camera pre-permission screen is shown BEFORE the OS prompt.
- *Given* camera permission denied, *when* the user returns, *then* the denied-recovery screen offers "open Settings" + a human fallback (iOS OS prompt is one-shot).
- *Given* granted permission, *when* the user captures ID front/back and completes liveness via the KYC SDK, *then* the flow reaches success with outcome `verified` OR `pendingReview`.
- *Given* the KYC provider is unconfigured, *when* ID capture is reached, *then* an honest unavailable state renders instead of a broken viewfinder.
**In scope:** `welcome_screen.dart` through `success_screen.dart`, `camera_permission_screens.dart`, `id_capture_screen.dart`, `id_review_screen.dart`, `liveness_screen.dart`, `id_capture_sdk.dart`, `otp_email_verifier.dart`.
**Out of scope:** Resume/explore intent (`QA-ONB-2`).
**Technical notes:** Test on a real device (KYC needs camera). Verify pre-permission precedes the OS prompt (SEC pattern). Capture both `verified` and `pendingReview` success variants. Test unconfigured KYC build.
**Definition of done:** All acceptance criteria pass · pre-permission ordering proven · both success outcomes captured · evidence attached.
**Dependencies:** QA-AUTH-1.

---

**Title:** [QA-ONB-2] Resume onboarding + explore (browse-only) intent
**Epic:** `QA-onboarding`
**Problem / context:** Onboarding is resumable by step across relaunch (`onboardingResumeController`, `onboarding_progress_store.dart`), and the "explore" intent defers identity verification (browse-only account). Re-verify resume and the deferred-verification path.
**User story:** As a QA engineer, I want to confirm onboarding resumes at the correct step after a relaunch and that "explore" produces a browse-only user so that partial progress and casual entry both work.
**Acceptance criteria:**
- *Given* onboarding was interrupted at step N, *when* the app relaunches, *then* it resumes at step N (progress persisted).
- *Given* the choose-option screen, *when* the user picks "explore," *then* identity verification is deferred and a browse-only session is created.
- *Given* a browse-only user, *when* they later choose to notarize, *then* they are routed into identity verification before proceeding.
**In scope:** `resume_provider.dart`, `intent_provider.dart`, `onboarding_progress_store.dart`, `choose_option_screen.dart`.
**Out of scope:** The home gating sheet (`QA-HOME-1`).
**Technical notes:** Kill the app mid-onboarding and relaunch to prove step resume. Note Android `allowBackup=false` — verify device-transfer does NOT carry prior onboarding state (covered further in `QA-PLAT-2`).
**Definition of done:** All acceptance criteria pass · step resume proven · browse-only deferral proven · evidence attached.
**Dependencies:** QA-ONB-1.

---

### Epic: `QA-home`

---

**Title:** [QA-HOME-1] Home dashboard + verification-required gating
**Epic:** `QA-home`
**Problem / context:** `home_dashboard.dart` (Annex A-2 screen 1) is the primary "Start notarization" entry with recent documents; `verification_required_sheet.dart` gates unverified users. Re-verify the dashboard renders and the gate blocks unverified notarization.
**User story:** As a QA engineer, I want to confirm the dashboard surfaces the primary action and recent documents, and that an unverified user is prompted to verify before notarizing so that the gate holds.
**Acceptance criteria:**
- *Given* a verified user, *when* the dashboard loads, *then* the "Start notarization" hero, recent documents, and settings entry render.
- *Given* an unverified (browse-only) user, *when* they tap "Start notarization," *then* the verification-required sheet is shown instead of the request wizard.
- *Given* recent documents are stale offline, *when* the dashboard loads offline, *then* a stale indicator with relative time is shown (not an error).
**In scope:** `home_dashboard.dart`, `verification_required_sheet.dart`.
**Out of scope:** The request wizard itself (`QA-REQ-1`); document list (`QA-DOC-2`).
**Technical notes:** Test both verified and browse-only accounts. Capture the gating sheet. Verify offline stale copy uses relative time ("just now / N minutes ago").
**Definition of done:** All acceptance criteria pass · gate captured for unverified user · evidence attached.
**Dependencies:** QA-ONB-1, QA-ONB-2.

---

### Epic: `QA-documents`

---

**Title:** [QA-DOC-1] Add & capture a document with resumable upload
**Epic:** `QA-documents`
**Problem / context:** `add_document_screen.dart` picks a source (photos / device file / cloud); `capture_pages_screen.dart` does multi-page camera capture; upload is resumable/chunked with a progress card. Re-verify capture, limits, and resumable upload.
**User story:** As a QA engineer, I want to confirm a document can be added from any source, multi-page captured with edits, and uploaded resumably so that document intake is reliable on flaky networks.
**Acceptance criteria:**
- *Given* the add-document screen, *when* the user picks a source, *then* stated file/size limits are shown before the picker opens.
- *Given* multi-page capture, *when* the user captures pages, *then* they can retake, reorder, and remove pages before submit.
- *Given* an upload in progress, *when* the network drops and returns, *then* the upload resumes (chunked) rather than restarting, with progress reflected in the upload card.
- *Given* a `.docx` file, *when* uploaded, *then* it is accepted and converted server-side.
- *Given* camera permission denied, *when* capture is attempted, *then* the denied-recovery path is offered.
**In scope:** `add_document_screen.dart`, `capture_pages_screen.dart`, `document_picker.dart`, `document_uploader.dart`, `resumable_uploader.dart`, `upload_manager.dart`, `upload_progress_card.dart`.
**Out of scope:** List/search/preview (`QA-DOC-2`).
**Technical notes:** Interrupt an upload mid-flight (toggle network) and prove resume, not restart. Verify limits appear before the picker. Test on a real device for camera capture.
**Definition of done:** All acceptance criteria pass · resumable (not restarting) upload proven · evidence attached.
**Dependencies:** QA-HOME-1.

---

**Title:** [QA-DOC-2] Document list — search, filter, preview, offline staleness
**Epic:** `QA-documents`
**Problem / context:** `document_list_screen.dart` is the Documents tab with search + status filter chips and an offline cache (`document_list_cache.dart`). Re-verify listing, filtering, preview, and offline behavior.
**User story:** As a QA engineer, I want to confirm documents list, filter, and preview correctly and remain readable offline so that users can find and review documents anywhere.
**Acceptance criteria:**
- *Given* documents exist, *when* the list loads, *then* they render with status; search and status-filter chips narrow the list.
- *Given* a document, *when* opened, *then* `document_preview_screen.dart` renders it.
- *Given* the list is served from cache offline, *when* loaded, *then* a stale indicator with relative time shows and pull-to-refresh remains available (even on short lists).
- *Given* no documents, *when* the list loads, *then* an empty state shows without error.
**In scope:** `document_list_screen.dart`, `document_preview_screen.dart`, `document_list_cache.dart`, `http_document_source.dart`.
**Out of scope:** Capture/upload (`QA-DOC-1`).
**Technical notes:** Confirm pull-to-refresh is always reachable. Capture stale indicator offline and empty state. (Note: document preview is NOT screen-capture-protected in the current build — only identity capture and the notarial session are; see `QA-PLAT-1`.)
**Definition of done:** All acceptance criteria pass · offline staleness proven · evidence attached.
**Dependencies:** QA-DOC-1.

---

### Epic: `QA-request`

---

**Title:** [QA-REQ-1] Notarization request wizard + fee review
**Epic:** `QA-request`
**Problem / context:** `request_wizard_screen.dart` is a 4-step wizard (document → notarial act → mode → review) with a persisted draft. Re-verify step gating, the "Other" act dialog, fee breakdown, and double-submit guard.
**User story:** As a QA engineer, I want to confirm the wizard advances only when required fields are set, shows the correct fee, and cannot be double-submitted so that appointment creation is correct.
**Acceptance criteria:**
- *Given* step 1, *when* document + instrument type are not both set, *then* advancing is blocked; "Other" instrument opens a dialog for a custom value.
- *Given* the review step, *when* the draft is complete, *then* the fee breakdown (`fee_breakdown.dart`) is shown and "Send" is enabled; incomplete drafts keep it disabled.
- *Given* the user navigates Back at any step, *when* they return, *then* no entered data is lost (draft persisted on every change).
- *Given* submit, *when* `POST /document-review-requests` (the open pool) is in flight, *then* the button is disabled to prevent double-submit, and re-submits reconcile via idempotency key (`_findExisting`).
**In scope:** `request_wizard_screen.dart`, `request_draft.dart`, `notarial_act.dart`, `fee_breakdown.dart`, draft store (`lib/core/shell/`).
**Out of scope:** Quote/invite (`QA-REQ-2`); payment (`QA-PAY-1`).
**Technical notes:** Back-and-forward through all steps to prove draft persistence. Verify double-submit guard by tapping Send twice quickly. Confirm fee currency renders as PHP (Asia/Manila locale).
**Definition of done:** All acceptance criteria pass · draft persistence + double-submit guard proven · evidence attached.
**Dependencies:** QA-HOME-1.

---

**Title:** [QA-REQ-2] Booking quote (accept/decline) + booking invite
**Epic:** `QA-request`
**Problem / context:** `booking_quote_screen.dart` shows a notary's quote to accept/decline; `booking_invite_screen.dart` handles a notary's booking link (`/book/:token`, `RouteGate.open`). Re-verify quote handling and the invite landing.
**User story:** As a QA engineer, I want to confirm a quote can be accepted or declined and that a booking-invite link lands correctly so that the booking hand-off works.
**Acceptance criteria:**
- *Given* a quote, *when* the user accepts, *then* the flow proceeds toward payment; *when* declined, *then* the request is closed/returned appropriately.
- *Given* a `/book/:token` link, *when* opened, *then* the booking-invite screen renders the notary's booking context (open gate — no auth wall to view).
- *Given* an invalid or expired booking token, *when* opened, *then* a clear error state is shown, not a crash.
**In scope:** `booking_quote_screen.dart`, `booking_invite_screen.dart`, request domain models.
**Out of scope:** Payment execution (`QA-PAY-1`); signer invitation (`QA-INV-1`).
**Technical notes:** See `QA-PLAT-2` for the deep-link registration gap — confirm how `/book/:token` is actually expected to open the app (no App Links/universal links registered).
**Definition of done:** All acceptance criteria pass · accept and decline paths captured · invalid-token state captured · evidence attached.
**Dependencies:** QA-REQ-1.

---

### Epic: `QA-payment`

---

**Title:** [QA-PAY-1] Payment hand-off, outcomes, and double-charge guards
**Epic:** `QA-payment`
**Problem / context:** `payment_screen.dart` hands off to a gateway and resolves 5 outcomes (succeeded / failed / cancelled / timedOut / pending), with guards against double charges. Re-verify each outcome and the guards.
**User story:** As a QA engineer, I want to confirm the payment hand-off resolves every outcome correctly and never allows a double charge so that billing is safe.
**Acceptance criteria:**
- *Given* the policy acknowledgment checkbox is unchecked, *when* the user attempts hand-off, *then* it is blocked until acknowledged.
- *Given* a successful payment, *when* it returns, *then* the submit button is disabled (`canSubmit` false) and the flow proceeds.
- *Given* a pending outcome, *when* returned, *then* no retry is offered (prevents double charge); *given* a timeout, *then* "Check again" is a GET (status poll, not a re-charge).
- *Given* failed or cancelled, *when* returned, *then* the user can safely retry.
- *Given* the payment gateway is unconfigured, *when* the screen loads, *then* an honest unavailable state renders.
**In scope:** `payment_screen.dart`, payment domain/data layer.
**Out of scope:** Fee calculation (`QA-REQ-1`).
**Technical notes:** Exercise all 5 outcomes (mock or sandbox). Prove pending = no retry and timeout "Check again" is a GET. Verify the checkbox blocks hand-off. Test unconfigured gateway build.
**Definition of done:** All 5 outcomes captured · double-charge guards proven · evidence attached.
**Dependencies:** QA-REQ-2.

---

### Epic: `QA-session`

---

**Title:** [QA-SESS-1] Session lobby — readiness checks & join
**Epic:** `QA-session`
**Problem / context:** `session_lobby_screen.dart` runs readiness checks (camera / mic / identity / connection), requires self-view + audio confirmation before join, and warns on low battery. Re-verify readiness gating and join.
**User story:** As a QA engineer, I want to confirm the lobby blocks join until the user is genuinely ready so that live sessions start cleanly.
**Acceptance criteria:**
- *Given* the lobby, *when* readiness checks run, *then* camera, microphone, identity, and connection are each reported; join is blocked until self-view + audio are confirmed.
- *Given* a device without a camera/mic (e.g. iOS Simulator), *when* the lobby loads, *then* it shows audio-only / no-media notices and disabled controls state the reason ("No camera" device vs "Camera off" choice).
- *Given* low battery, *when* the lobby loads, *then* a low-battery warning is shown.
- *Given* the guest lacks a linked Google account where required, *when* join is attempted, *then* the "guest requires linked account" gate is shown.
**In scope:** `session_lobby_screen.dart`, `readiness_check.dart`, join/liveness clients.
**Out of scope:** In-session controls (`QA-SESS-2`); signing (`QA-SESS-3`).
**Technical notes:** Test on a real device AND the iOS Simulator to exercise no-media fallbacks. Verify disabled-reason copy distinguishes device-absent from user-off.
**Definition of done:** All acceptance criteria pass · no-media fallback proven · disabled-reason copy verified · evidence attached.
**Dependencies:** QA-PAY-1.

---

**Title:** [QA-SESS-2] Live session — video controls, reconnect, chat
**Epic:** `QA-session`
**Problem / context:** `notarial_session_screen.dart` runs live LiveKit video with controls, reconnect states, and a chat panel with unread badge. Re-verify controls, reconnect handling, and chat.
**User story:** As a QA engineer, I want to confirm the live session handles controls, disconnects, and chat robustly so that the notarial act is not derailed by network hiccups.
**Acceptance criteria:**
- *Given* an active session, *when* the user toggles camera/mic or swaps to screen-share, *then* controls respond and reflect state (screen-share control drawn on Android only).
- *Given* the user's connection drops, *when* reconnecting, *then* a reconnecting state with attempt counter is shown; distinct states cover notary-not-joined vs notary-dropped vs reconnect-failed (→ rejoin).
- *Given* poor connection, *when* video degrades, *then* an audio-only fallback engages.
- *Given* the user taps leave, *when* pressed, *then* a confirmation dialog is required before leaving.
- *Given* chat messages arrive while the panel is closed, *when* received, *then* an unread badge increments.
- *Given* the video provider is unwired, *when* the session would start, *then* an honest unavailable state renders.
**In scope:** `notarial_session_screen.dart`, `session_video.dart`, `session_chat_panel.dart`, socket/runtime clients, `session_state.dart`.
**Out of scope:** Signing overlay (`QA-SESS-3`).
**Technical notes:** Test on real devices (Simulator has no camera/mic). Force disconnects to exercise each reconnect state. Screen-share requires a physical Android device (MediaProjection); iOS has no screen-share (control absent). This IS a screen-capture-protected surface (`QProtectedSurface`); see `QA-PLAT-1`.
**Definition of done:** All acceptance criteria pass · reconnect states captured · Android/iOS screen-share difference noted · evidence attached.
**Dependencies:** QA-SESS-1.

---

**Title:** [QA-SESS-3] Two-signature signing — document + electronic notarial book entry
**Epic:** `QA-session`
**Problem / context:** `signing_journey.dart` models two signatures per act: the **document signature captured by DocuSign** (the signing provider, embedded in-session), then the **Electronic Notarial Book (ENB) entry**. For live IEN/REN the ENB reuses the DocuSign signature (`usesProviderSignature == true`, no separate pad); otherwise `review_and_sign_screen.dart` presents a drawn-signature pad (`bookEntryNeedsDrawnSignature`). DocuSign returns to **one return URL for every ending** (success/decline/timeout) with an `event` query param — arriving at the return URL is NOT itself success (`docusign_return.dart`, `DocusignReturn.parse`). Re-verify turn-taking, DocuSign return handling, and both signatures.
**User story:** As a QA engineer, I want to confirm both required signatures are captured in the right order with correct turn-taking and correct DocuSign return handling so that a notarial act is only completed when fully signed.
**Acceptance criteria:**
- *Given* the signing sheet, *when* it is not the user's turn, *then* the sign button is null/absent and a status line shows whose turn it is.
- *Given* the user's turn, *when* the embedded DocuSign view closes, *then* the app parses the DocuSign return `event` — completed vs declined vs timeout are distinguished, and merely returning is NOT treated as signed.
- *Given* the document signature is committed, *when* the flow proceeds, *then* the ENB entry (`enb_book_signing_sheet.dart`) is requested; for live IEN/REN it reuses the DocuSign signature (no pad), else the drawn-signature pad appears (clearable/retryable; "sign later" defers).
- *Given* preconditions unmet (plot-not-complete, attestation not acknowledged), *when* signing is attempted, *then* it is blocked with the reason.
**In scope:** `review_and_sign_screen.dart`, `session_signing_sheet.dart`, `enb_book_signing_sheet.dart`, `signing_attestation_sheet.dart`, `signing_journey.dart`, `enb_signing_client.dart`, `ien_signing_client.dart`, `docusign_return.dart`.
**Out of scope:** Completion/delivery (`QA-DEL-1`).
**Technical notes:** DocuSign is the current signing provider (code is written generically as "signing provider" but only DocuSign supplies a return URL). Verify both signatures required (DocuSign document THEN notarial book). Prove "arriving at the return URL ≠ success" — force a decline/timeout and confirm it is not counted as signed. Confirm button is truly absent (not just disabled) when not the signer's turn. Exercise attestation and plot-complete preconditions. Test both `usesProviderSignature` true (reuse) and false (drawn pad) paths.
**Definition of done:** All acceptance criteria pass · two-signature order proven · DocuSign return-event handling proven · provider-reuse vs drawn-pad paths both covered · evidence attached.
**Dependencies:** QA-SESS-2.

---

### Epic: `QA-delivery`

---

**Title:** [QA-DEL-1] Completion + notarized document (verification code, download/share, offline)
**Epic:** `QA-delivery`
**Problem / context:** `completion_screen.dart` ("You're all set") leads to `notarized_document_screen.dart` showing notarial details, a verification reference, and download/share (each independently available/unavailable). Re-verify delivery and offline readability.
**User story:** As a QA engineer, I want to confirm the notarized document surfaces its details and verification code, downloads/shares correctly, and reads offline so that the deliverable is trustworthy and portable.
**Acceptance criteria:**
- *Given* a completed act, *when* the completion screen shows, *then* it leads to the notarized document with notarial register details.
- *Given* the verification reference, *when* shown, *then* it is selectable + copyable and "check now" verifies it (disabled offline with a reason).
- *Given* the notarized document, *when* opened offline, *then* it remains readable; download and share can each be independently unavailable and state so.
- *Given* download/share is available, *when* used, *then* the document is delivered/shared correctly.
**In scope:** `completion_screen.dart`, `notarized_document_screen.dart`, `http_notarized_downloader.dart`, `document_verifier.dart`.
**Out of scope:** Signing (`QA-SESS-3`).
**Technical notes:** Verify "check now" is disabled offline with reason. Confirm offline readability of the notarized document. (Note: the notarized-document screen is NOT wrapped in `QProtectedSurface` in the current build — screenshots are not blocked here; flag if that is intended, see `QA-PLAT-1`.) Capture verification code copy + verify result.
**Definition of done:** All acceptance criteria pass · offline readability proven · verification code flow captured · evidence attached.
**Dependencies:** QA-SESS-3.

---

### Epic: `QA-invitation`

---

**Title:** [QA-INV-1] Signer invitation landing (all outcomes)
**Epic:** `QA-invitation`
**Problem / context:** `invitation_screen.dart` (`/invitation/:token`, `RouteGate.open`) is the invited-signer landing with 6 `InvitationOutcome` states — `ready`, `invalid`, `expired`, `completed`, `revoked`, `emailMismatch`. Re-verify each outcome renders correctly.
**User story:** As a QA engineer, I want to confirm every invitation outcome is handled with the right state so that invited signers get accurate guidance.
**Acceptance criteria:**
- *Given* a valid invitation token, *when* opened, *then* the signer landing renders and proceeds into the flow.
- *Given* an email-mismatched, expired, revoked, or otherwise invalid token, *when* opened, *then* the corresponding distinct outcome state is shown (not a generic error).
- *Given* the invitation contract is absent (unconfigured), *when* opened, *then* an honest unavailable state renders.
**In scope:** `invitation_screen.dart` and its outcome states.
**Out of scope:** Booking invite (`QA-REQ-2`).
**Technical notes:** Enumerate and capture all 6 outcomes. Note `completed` is reassuring (not an error) and every non-`ready` outcome offers a human fallback (`offersSupport`). See `QA-PLAT-2` for the deep-link registration gap — confirm how `/invitation/:token` is expected to open the app.
**Definition of done:** All 6 outcomes captured · evidence attached.
**Dependencies:** QA-FND-1.

---

### Epic: `QA-notifications`

---

**Title:** [QA-NOTIF-1] Notification centre + contextual permission pre-prompt
**Epic:** `QA-notifications`
**Problem / context:** `notification_centre_screen.dart` is the inbox (today/earlier, mark-all-read); `notification_pre_prompt.dart` requests OS permission contextually — NEVER on first launch (SEC-10). Re-verify inbox behavior and the pre-prompt timing.
**User story:** As a QA engineer, I want to confirm notifications list and mark read correctly and that OS permission is requested contextually so that users are not prompted prematurely.
**Acceptance criteria:**
- *Given* notifications exist, *when* the centre loads, *then* they group into today/earlier and mark-all-read clears unread.
- *Given* a fresh install, *when* the app first launches, *then* the OS notification prompt is NOT shown (SEC-10).
- *Given* a contextual moment, *when* the pre-prompt is shown and the user taps "Not now," *then* the OS prompt is NOT spent (can be requested later).
- *Given* a notification deep-link to a gated screen, *when* tapped, *then* the router redirects through sign-in and resumes the target.
**In scope:** `notification_centre_screen.dart`, `notification_pre_prompt.dart`, push registrar/gateway, device-permission client.
**Out of scope:** Notification content generation (backend).
**Technical notes:** Test on a fresh install / clean simulator to prove no first-launch prompt. Confirm "Not now" does not consume the one-shot OS prompt.
**Definition of done:** All acceptance criteria pass · no-first-launch-prompt proven · evidence attached.
**Dependencies:** QA-FND-1.

---

### Epic: `QA-settings`

---

**Title:** [QA-SET-1] Settings, privacy/data rights, and sign out
**Epic:** `QA-settings`
**Problem / context:** `settings_screen.dart` hosts profile, text size, appearance, language, feedback toggles, notification prefs, privacy, legal, contact, and sign out. Re-verify each control persists and sign-out is confirmed.
**User story:** As a QA engineer, I want to confirm settings persist across relaunch and sign-out is guarded so that user preferences and session control are reliable.
**Acceptance criteria:**
- *Given* settings, *when* the user changes text size (5 steps), appearance (light/dark), or language, *then* the change applies immediately and persists across relaunch (`shared_preferences`).
- *Given* haptic/sound toggles, *when* changed, *then* they take effect and persist.
- *Given* the privacy screen, *when* opened, *then* data-rights options render.
- *Given* sign out, *when* tapped, *then* a confirmation dialog is required; on confirm the session is cleared and the user returns to onboarding.
- *Given* an unverified account, *when* settings load, *then* a "verify identity" entry is offered; version + build are displayed.
**In scope:** `settings_screen.dart`, `appearance_screen.dart`, `language_screen.dart`, `notification_preferences_screen.dart`, `privacy_screen.dart`, storage services.
**Out of scope:** The a11y/localization deep pass (`QA-PLAT-3`).
**Technical notes:** Relaunch after each change to prove persistence. Confirm sign-out dialog. Capture version/build string.
**Definition of done:** All acceptance criteria pass · persistence proven · sign-out guard captured · evidence attached.
**Dependencies:** QA-FND-1.

---

### Epic: `QA-help`

---

**Title:** [QA-HELP-1] Help, support chat, and support ticket
**Epic:** `QA-help`
**Problem / context:** `lib/features/help/` provides help topics, a support chat, and a support-ticket path. Help must stay reachable even under forced-update/maintenance (`QA-FND-2`). Re-verify all three surfaces.
**User story:** As a QA engineer, I want to confirm help content, support chat, and ticket submission all work and remain reachable so that users can always get assistance.
**Acceptance criteria:**
- *Given* the help screen, *when* opened, *then* topics list and a topic opens its detail.
- *Given* support chat, *when* the user sends a message, *then* it is delivered and responses render.
- *Given* the support-ticket screen, *when* the user submits a ticket, *then* it is created and acknowledged.
- *Given* forced-update or maintenance is active, *when* the user seeks help, *then* help remains reachable.
**In scope:** `help_screen.dart`, `help_topic_screen.dart`, `support_chat_screen.dart`, `support_ticket_screen.dart`.
**Out of scope:** Ops gating itself (`QA-FND-2`).
**Technical notes:** Cross-check reachability under the forced-update and maintenance gates. These surfaces remain screenshotable (not screen-capture-protected).
**Definition of done:** All acceptance criteria pass · reachability under gates proven · evidence attached.
**Dependencies:** QA-FND-2.

---

### Epic: `QA-platform`

---

**Title:** [QA-PLAT-1] Screen-capture & screen-share protection (Android vs iOS)
**Epic:** `QA-platform`
**Problem / context:** `QProtectedSurface` (`lib/core/security/q_protected_surface.dart`, backed by `MainActivity.kt`) applies Android `FLAG_SECURE`. In the current build it wraps exactly these surfaces: **onboarding identity capture (ID capture + liveness, `identity_route.dart`)** and the **notarial session + its signing sheets** (`notarial_session_screen.dart`, `review_and_sign_screen.dart`, `enb_book_signing_sheet.dart`, `signing_attestation_sheet.dart`). Notably, `document_preview_screen.dart` and `notarized_document_screen.dart` are **NOT** protected. iOS has **no `FLAG_SECURE` equivalent** (documented gap). Screen-share is Android-only. Re-verify protection per surface and per platform.
**User story:** As a QA engineer, I want to confirm screenshots are blocked on the sensitive Android surfaces and that the iOS gap is documented so that the security posture is accurately known.
**Acceptance criteria:**
- *Given* an Android device on ID capture, liveness, or the notarial session / signing sheets, *when* a screenshot/recording is attempted, *then* it is blocked (`FLAG_SECURE`).
- *Given* an Android device on document preview or the notarized-document screen, *when* screenshotted, *then* capture currently SUCCEEDS (not wrapped in `QProtectedSurface`) — verify and flag whether these should be protected.
- *Given* non-sensitive surfaces (help, welcome), *when* screenshotted on Android, *then* capture succeeds (protection is per-surface).
- *Given* the same surfaces on iOS, *when* screenshotted, *then* deliberate screenshots still succeed (only app-switcher preview is obscured) — verify and record this as a known gap.
- *Given* screen-share, *when* used, *then* it works on a physical Android device (MediaProjection + foreground service) and the control is absent on iOS (no Broadcast Upload Extension).
**In scope:** `screen_capture.dart`, `screen_share_support.dart`, `MainActivity.kt`, native manifests.
**Out of scope:** The feature screens' functional behavior (their own tickets).
**Technical notes:** Test on physical Android AND physical iOS devices. Enumerate the actual `QProtectedSurface` usages in code (5 wrappers) rather than assuming a fixed matrix. Document the iOS screenshot and screen-share gaps explicitly in the report.
**Definition of done:** Per-surface Android blocking proven · iOS gaps documented · screen-share platform difference captured · evidence attached.
**Dependencies:** QA-DOC-2, QA-DEL-1, QA-SESS-2, QA-ONB-1.

---

**Title:** [QA-PLAT-2] Security — TLS pinning, biometric policy, deep-link registration
**Epic:** `QA-platform`
**Problem / context:** `api_client.dart` pins TLS at the adapter level (refuses to start with a single pin — needs a backup); pins currently ship empty (`PinnedCertificates.none()`). `biometric_unlock.dart` is convenience-only and prohibited for identity/liveness/session/signing. Router has `/invitation/:token` and `/book/:token` but native manifests register **no App Links / universal links**. Re-verify each.
**User story:** As a QA engineer, I want to confirm the security wiring behaves as designed and the deep-link gap is understood so that transport, biometric, and link-open expectations are correct.
**Acceptance criteria:**
- *Given* a single TLS pin without a backup, *when* the app configures the adapter, *then* it refuses to start (fail-closed); *given* `none()`, *then* pinning is effectively off in the shipped build (record this).
- *Given* biometric unlock, *when* inspected, *then* it defaults OFF, is convenience-only, and is never used for identity_verification / liveness / notarial_session / document_signing; currently the toggle is absent (`UnavailableBiometricAuthenticator`).
- *Given* an `/invitation/:token` or `/book/:token` URL opened from a browser/email, *when* tapped, *then* confirm the actual open behavior — no App Links `autoVerify` (Android) or Associated Domains (iOS) are registered, so document how these links are expected to reach the app.
- *Given* Android `allowBackup=false` + data-extraction rules, *when* a device transfer is simulated, *then* prior user/onboarding state does NOT carry to the new handset.
**In scope:** `api_client.dart`, `main.dart` TLS adapter, `certificate_pinning.dart`, `biometric_unlock.dart`, `AndroidManifest.xml`, `Info.plist`.
**Out of scope:** Enabling pinning material (release engineering).
**Technical notes:** Confirmed in code: `AndroidManifest.xml` has only the `MAIN`/`LAUNCHER` intent-filter (no `VIEW`/`BROWSABLE`/`autoVerify`); iOS `Info.plist` has only `CFBundleURLSchemes` = the Google OAuth reversed-client-id (no `associated-domains`). Flag the deep-link registration gap prominently. The TLS-pinning rationale is documented in the `main.dart` / `certificate_pinning.dart` code comments (item `DEV-01` / `SEC-01`). Verify device-transfer non-persistence.
**Definition of done:** TLS fail-closed behavior confirmed · biometric prohibitions verified · deep-link gap documented · device-transfer non-persistence proven · evidence attached.
**Dependencies:** QA-FND-1, QA-AUTH-1.

---

**Title:** [QA-PLAT-3] Accessibility & localization
**Epic:** `QA-platform`
**Problem / context:** The app targets pervasive accessibility (screen-reader semantics/live regions, 200% text scale, icon+text never color-alone, large tap targets, reduce-motion) with PH formats (Asia/Manila fixed +08:00, 12-hour AM/PM, PHP currency; `lib/core/l10n/ph_formats.dart`). **Localization: only English (`en`) ships today** — Filipino (`fil`) and Taglish are architecture-only (Annex E open item #10, awaiting Client-supplied content) and are NOT user-selectable (`AppLocale.selectable` excludes `filipino`). A pseudo-locale `en_XA` exists for overflow/expansion testing. Re-verify a11y and the shipped locale.
**User story:** As a QA engineer, I want to confirm the app is usable with assistive tech and correct in the shipped English locale and PH formats so that accessibility and localization commitments hold.
**Acceptance criteria:**
- *Given* a screen reader (TalkBack/VoiceOver), *when* navigating, *then* elements expose semantics and dynamic changes announce via live regions.
- *Given* system text scale at 200%, *when* screens render, *then* layouts adapt without clipping (long-label wrapping handled).
- *Given* status/state indicators, *when* rendered, *then* they never rely on color alone (icon + text); tap targets are adequately large; reduce-motion is respected.
- *Given* the shipped build, *when* the language setting is opened, *then* only English is selectable (Filipino/Taglish deferred, not listed).
- *Given* the `en_XA` pseudo-locale (expanded strings), *when* screens render, *then* no clipping/overflow occurs — the proxy for future Filipino text-expansion.
- *Given* any screen, *when* dates and currency render, *then* dates use Asia/Manila (+08:00) 12-hour AM/PM and currency renders as PHP (`ph_formats.dart`).
**In scope:** `lib/core/a11y/`, `lib/core/text_scale/`, `lib/core/l10n/` (ARB + generated), `ph_formats.dart`.
**Out of scope:** Adding new languages.
**Technical notes:** Run a dedicated screen-reader pass on the core journey (login → onboarding → request → session → delivery). Test 200% scale on the densest screens (settings, request review, session). Verify orientation support (iPhone portrait + both landscapes; iPad adds portrait-upside-down).
**Definition of done:** Screen-reader pass complete · 200% scale verified on dense screens · English-only selectability confirmed · `en_XA` overflow + PH formats verified · evidence attached.
**Dependencies:** QA-AUTH-1, QA-ONB-1, QA-REQ-1, QA-SESS-2, QA-DEL-1.

---

*End of QA tickets. Standard demonstrated: vertical slices as tickets, features as epics, walking skeleton first (bootstrap → auth → onboarding → core notarization journey → supporting surfaces → cross-cutting platform pass), every ticket in Given/When/Then form with the enforcing gate / verification state / feature flag named, honest "unavailable" states for every unconfigured integration re-validated, and Android/iOS platform gaps (screenshot protection, screen-share, deep-link registration, TLS pinning, camera/mic on Simulator) explicitly documented for full regression coverage of the original developer hand-off.*
