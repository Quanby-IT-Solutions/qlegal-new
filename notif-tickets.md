# NotarioPH Mobile — Notifications QA & Correctness Tickets

**Scope:** everything the mobile app does with notifications — the Notifications tab (Annex A-2 screen 11), the Notification preferences screen (Settings → Notifications), the permission flow, the delivery rules (categories, quiet hours, lock-screen redaction), push registration, and the OS-level plumbing on both platforms.

**Branch audited:** `notario-mobile` @ `03ea8a865` · **Date:** 2026-10-01
**Baseline test state:** `flutter test test/features/notifications test/features/settings/notarioph_notification_preferences_redesign_test.dart` → **83 tests, all passing**. Nothing below is a regression against the existing suite; every ticket is a gap the suite does not assert.

**Requirements traced:** FR-NOT-01..06 (Module G), FR-SET-03/07, SEC-10, SF-03/05/07, NFR-LOC-01/02, INT-08, R-24.

---

## 0. How to use this document

1. Tickets are ordered into waves (§3). Do not start a wave while an earlier wave's blocking ticket is open.
2. Each ticket states **Evidence** (`file:line`), **Why it matters**, **Change**, **Acceptance criteria**, and **Tests**. Acceptance criteria are the definition of done — a ticket without a new or changed test is not done.
3. Tickets marked **DECISION** need a product answer before code. State the question, stop, do not assume.
4. Branch discipline: `notario-mobile` takes **logic/domain** pulls from `mobile`/`dev` and keeps its own presentation and l10n. Where a ticket touches presentation, fix it here; do not pull a screen wholesale.
5. ARB edits (`lib/core/l10n/arb/app_en.arb`, `app_en_XA.arb`) must be done as a **JSON round-trip** (load → mutate → dump), never with a regex/sed — a regex deletion corrupts the file far from the edit. Regenerate with `flutter gen-l10n` and keep `app_en_XA.arb` in parity (the catalogue test enforces it).

---

## 1. What exists today — the map

| Layer | File | Role |
|---|---|---|
| Centre screen | `apps/mobile/lib/features/notifications/presentation/screens/notification_centre_screen.dart` | Annex A-2 screen 11: header, All/Unread chips, Today/Earlier sections, rows, pre-prompt slot, push-unavailable slot |
| Centre wiring | `.../screens/notification_centre_route.dart` | Providers: store, permission, gateway, presenter, delivery, message alerts, tap router, registration, inbox, pre-prompt policy |
| Preferences screen | `apps/mobile/lib/features/settings/presentation/screens/notification_preferences_screen.dart` | 5 category switches + quiet hours + time-critical override |
| Preferences wiring | `apps/mobile/lib/features/settings/presentation/screens/settings_route.dart:85-124, 311-346` | `NotificationPreferencesController` — writes to the vault **before** updating state |
| Delivery rules | `.../notifications/data/push_gateway.dart` | `PushGateway.receive` → record always kept, banner conditional; `PushDecision` + `PushSuppression` |
| Presenter | `.../notifications/data/device_notification_presenter.dart` | `flutter_local_notifications`; one Android channel per category; taps stream; launch tap |
| Permission | `.../notifications/data/notification_permission.dart`, `device_notification_permission.dart` | `permission_handler`; `notDetermined` recorded, not inferred; `NotificationPermissionPolicy` |
| Pre-prompt | `.../notifications/presentation/widgets/notification_pre_prompt.dart` | The only route to the OS dialog |
| Domain | `.../notifications/domain/notification_category.dart`, `app_notification.dart`, `push_payload.dart` | 5 categories, `QuietHours` (Manila wall-clock), `NotificationPreferences`, inbox merge/read rules, lock-screen redaction |
| Storage | `.../notifications/data/notification_store.dart` | Encrypted `notifications_` drawer: inbox, preferences, device token, pre-prompt answer; cleared by the sign-out purge |
| Realtime | `.../notifications/data/message_alerts.dart` | Socket.IO `dm:conversation-updated` → local banner (this is the **only** live producer today) |
| Registration | `.../notifications/data/push_registrar.dart`, `http_push_devices.dart` | `HttpPushRegistrar` (server half real) + `UnavailablePushTokenSource` (token half missing) |

### Verified working (do not "fix" these)

- Preference writes persist before state changes (FR-SET-07) — `settings_route.dart:98-101`.
- Preferences store the categories switched **off**, so a category added later arrives **on** — `notification_category.dart`.
- Quiet hours are evaluated in Manila wall-clock and handle the midnight wrap — `QuietHours.contains`.
- A suppressed notification still lands in the centre; only the banner is withheld — `push_gateway.dart`, `notification_presenter.dart`.
- Lock-screen previews are redacted at the single decision point; no code path returns the unredacted preview for a locked device (FR-NOT-06).
- The OS dialog is unreachable except through the pre-prompt, and first launch is not a `PermissionMoment` (SEC-10, WN-026). iOS init flags are all `false` and a test asserts it.
- `markAllRead` is idempotent; a re-delivered message does not become unread again.
- Sign-out retires the device server-side and clears the whole `notifications_` drawer, even when the server call fails — `auth_provider.dart:140`, `notification_store.clear()`.
- Taps are parked and claimed once, for foreground / background / terminated (FR-NOT-03, AC-F-05).

---

## 2. Findings → tickets

| ID | Finding | Severity | Area |
|---|---|---|---|
| **NTF-1** | No push transport at all: token source refuses, no inbound push handler exists | **Blocker** (DECISION) | Push / INT-08 |
| **NTF-2** | Device never registers after sign-in; token rotation has no handler | **High** | Push lifecycle |
| **NTF-3** | Switching a category on in Settings can never ask for permission (`preferenceEnabled` moment unused) | **High** | Permission |
| **NTF-4** | A denied OS permission is invisible and unrecoverable in-app; `openSettings()` has no caller | **High** | Permission |
| **NTF-5** | Support replies are categorised `account` in the inbox and `message` in the banner | **High** | Correctness |
| **NTF-6** | Quiet hours are not editable; the range sentence shows even when quiet hours are off, above its own switch | **High** | Preferences UX |
| **NTF-7** | The Unread filter's empty state shows the "nothing has ever arrived" copy | **Medium** | Centre UX |
| **NTF-8** | Pull-to-refresh replaces the list with a full-screen spinner and completes before the data arrives | **Medium** | Centre UX |
| **NTF-9** | `QRefreshable` contract violated: `SingleChildScrollView` under it (iOS overscroll jitter) | **Medium** | Centre UX |
| **NTF-10** | No unread badge on the Notifications tab | **Medium** | Shell |
| **NTF-11** | A banner is never dismissed when the message is read in-app (`dismiss` has no caller) | **Medium** | Delivery |
| **NTF-12** | `supportReplyLine` is a mutable static that can be null → inbox cards with an empty title | **Medium** | Correctness |
| **NTF-13** | Dead ARB key `notSupportReplyTitle` (en + en_XA) | **Low** | l10n |
| **NTF-14** | No route from the Notifications tab to notification settings | **Low** | Navigation |
| **NTF-15** | Android: stale `awesome_notifications` manifest permissions/comments; app-vs-OS channel drift unreadable | **Medium** | Platform |
| **NTF-16** | Preferences copy: the screen description reuses the pre-prompt body; the override switch's label is a sentence | **Low** | Copy |
| **NTF-17** | No retention or clearing of the stored inbox | **Low** (DECISION) | Storage |
| **NTF-18** | Named test gaps across the above | **High** | QA |
| **NTF-19** | Manual device verification pass (Android 13+ / iOS) | **High** | QA |

---

## 3. Waves

**Wave A — truth about delivery (do first):** NTF-1 (decision) → NTF-2, NTF-3, NTF-4, NTF-5.
**Wave B — the two screens:** NTF-6, NTF-7, NTF-8, NTF-9, NTF-10, NTF-14, NTF-16.
**Wave C — hygiene:** NTF-11, NTF-12, NTF-13, NTF-15, NTF-17.
**Wave D — proof:** NTF-18, then NTF-19 as the acceptance pass.

Rationale: NTF-1's answer decides whether NTF-2's registration can be tested end-to-end at all, and whether the "we can't send you messages yet" notice (NTF-4) is temporary copy or permanent.

---

## NTF-1 — No push transport exists; decide INT-08 before anything claims push works

**Severity:** Blocker · **DECISION required** · **Area:** Push / INT-08 / R-24

**Determination (2026-10-01):** [`docs/integrations/ntf-1-push-determination.md`](docs/integrations/ntf-1-push-determination.md). Push stays in scope and switches on when DEV-02's credentials arrive; until then the shipped channel is in-app only.

### Evidence
- `notification_centre_route.dart:56` — `source: const UnavailablePushTokenSource()`. `UnavailablePushTokenSource.token()` throws (`http_push_devices.dart`), so `PushRegistration.register()` can only ever end in `AsyncValue.error`.
- `pubspec.yaml` has no `firebase_messaging` / APNs dependency; `FCM_*` / `APNS_*` are unset.
- `PushPayload.parse` — which exists precisely to read an inbound data-only push — has **zero call sites in `lib/`**. There is no FCM/APNs message handler, foreground or background.
- The only live producer of a notification today is `MessageAlerts` over Socket.IO, which reaches a **running** app only.

### Why it matters
Every category switch and quiet-hours rule on the preferences screen governs a transport that does not exist outside the socket channel. A closed app receives nothing: no "your notary is ready", no "your document is ready". The preferences screen therefore currently promises more than the app can do, and QA can "pass" the screen while the feature is absent.

### Change
No speculative code. Produce a one-page determination and record it in `docs/TICKETS.md` under NOT-1:
1. Is remote push in scope for this release, or is the socket channel the shipped mechanism?
2. If in scope: FCM + APNs credentials owner and date; data-only payload contract (`id`, `category`, `title`, `body`, `sentAt`, `route`) confirmed with the backend — a `notification` block from the server defeats FR-NOT-06 because the app never sees the text it must redact;
3. Which backend events emit to which category.

**Until that is answered, nothing may replace `UnavailablePushTokenSource` with anything that returns a value.** A no-op registrar makes every caller believe the device is registered (R-24).

### Acceptance criteria
- A written determination exists, linked from this file and `docs/TICKETS.md`.
- If push is out of scope for the release: NTF-4's "unavailable" notice becomes the permanent, correct state and its copy is reviewed as such; the preferences screen says plainly what is and is not delivered.
- If push is in scope: follow-up tickets exist for (a) the token source, (b) the foreground/background/terminated message handlers calling `PushDelivery.deliver`, (c) `PushPayload.parse` wired to real payloads with a test for a malformed/hostile payload.

### Tests
`NOT1-T01` already asserts the registrar refuses rather than pretending — keep it. Add, when the transport lands, a test that an inbound data payload reaches `PushGateway.receive` exactly once and that a payload with an unknown `category` is dropped rather than delivered uncategorised.

---

## NTF-2 — The device never registers after sign-in, and a rotated token is never re-sent

**Severity:** High · **Area:** Push lifecycle · **FR-NOT-01**

### Evidence
- `PushRegistration.register()` has exactly **one** caller: `notification_centre_route.dart:435`, inside `NotificationPrePromptState.allow()` — i.e. only when the user says yes to our pre-prompt *and* the OS then grants.
- Nothing calls `register()` on sign-in. So: a user who granted permission on a previous install/session, a user who signs in on a second device, and any user whose pre-prompt moment never fires are all permanently unregistered.
- `PushRegistrar.refresh(token)` has **no caller anywhere** (`grep` across `lib/`), although `HttpPushRegistrar.refresh` is implemented and upserts on `(user, device)`.
- `deregister()` is correctly wired into the sign-out purge (`auth_provider.dart:140`) — registration is the asymmetric half.

### Why it matters
FR-NOT-01 is the *token lifecycle*: obtain, associate with the user, refresh on rotation, retire on sign-out. Three of the four are either missing or unreachable. The symptom in production is the worst kind: "I never got the notification", months later, from a user, with the app reporting nothing wrong.

### Change
1. Register on session start, not only from the pre-prompt: listen to `hasValidSessionProvider` (the same seam `main.dart:169` uses for `MessageAlerts`) and call `register()` when a session begins **and** authorization is `granted`. Keep the pre-prompt path — it is the first-grant case.
2. Make registration idempotent and quiet: it must not surface an error to the user and must not block sign-in. A failed registration is a logged diagnostic plus `AsyncValue.error` state, as now.
3. Add a token-rotation hook that calls `refresh(token)` and persists the new token (`NotificationStore.saveToken`). Until NTF-1 lands there is no plugin to emit rotation — add the seam and a test against a fake source, not a dead `TODO`.

### Acceptance criteria
- Signing in with `granted` authorization registers exactly once per session start, and re-signing in does not accumulate device rows (the server upserts on `deviceId`; the test asserts one POST per session).
- Signing in with `denied` / `notDetermined` / `unknown` authorization does **not** register and does not log an error as though something failed.
- A rotated token results in one `refresh` call and the new token in the vault.
- Sign-out still retires and clears (existing `BEN2-T03` stays green).

### Tests
New `test/features/notifications/registration_lifecycle_test.dart`:
- `NTF2-T01` a session start with granted permission registers once;
- `NTF2-T02` a session start without permission registers never;
- `NTF2-T03` two session starts send two independent registrations with the same `deviceId`;
- `NTF2-T04` rotation calls `refresh` and persists the token;
- `NTF2-T05` a failing registration leaves the user signed in and the app usable.

---

## NTF-3 — Switching a category on in Settings can never ask for permission

**Severity:** High · **Area:** Permission · **FR-NOT-02, FR-SET-03, SEC-10**

### Evidence
- `PermissionMoment.preferenceEnabled` is declared, documented ("The user switched a category on in Settings (SET-1)") and carries its own rationale category — and has **no call site**: `grep "PermissionMoment\." lib` returns only `notificationCentreOpened`, twice, both in `notification_centre_route.dart:501,504`.
- `PermissionMoment.onboardingComplete` and `PermissionMoment.requestSubmitted` are likewise unused. The pre-prompt therefore appears in exactly one place in the app.
- `NotificationPreferencesScreen` takes no permission state at all — its constructor is preferences + four callbacks.

### Why it matters
This is the most natural place a user asks for notifications: they open Settings → Notifications and switch "Your notary session" on. Today the switch flips, the preference persists, and **nothing is delivered**, because the OS was never asked. The user has done the one thing that should work and has no way to learn why it did not. FR-NOT-02's contextual ask exists to catch exactly this moment.

### Change
1. Pass the permission policy into `NotificationPreferencesScreen` (read `notificationPrePromptStateProvider` in `NotificationPreferencesRoute`).
2. When the user switches **any** category on while authorization is `notDetermined` and the pre-prompt has not been declined, show `NotificationPrePrompt(moment: PermissionMoment.preferenceEnabled)` inline, directly beneath the group. Keep the preference change — the switch is their intent; the prompt is about the OS.
3. Decide and document whether a decline here also sets `hasDeclinedPrePrompt` (recommended: yes, same as the centre — SEC-10 forbids nagging), and surface NTF-4's blocked notice when the answer is `denied`.
4. Wire `onboardingComplete` and `requestSubmitted` or delete them. A declared moment with no call site is a rule nobody enforces. Recommendation: wire `requestSubmitted` (a booked appointment is the strongest reason this app has to ask) and leave `onboardingComplete` only if ONB-10 wants it; do not leave either dangling.

### Acceptance criteria
- Switching a category on with `notDetermined` shows the pre-prompt on the preferences screen, with both answers, and reaching the OS dialog is still only possible through "Yes, tell me".
- Switching a category on with `granted` shows nothing extra.
- Switching a category **off** never prompts.
- Every `PermissionMoment` value has at least one call site, asserted by a test, or no longer exists.

### Tests
- `NTF3-T01` the preferences screen shows the pre-prompt when a category is switched on and permission is not determined;
- `NTF3-T02` it does not when already granted;
- `NTF3-T03` switching off never prompts;
- `NTF3-T04` (guard) every `PermissionMoment` is reachable from some screen — a reflection-free list asserted against the widget tree of the screens that own them;
- `NTF3-T05` the OS dialog is still unreachable without an explicit yes (extend `NOT1-T02`).

---

## NTF-4 — A denied OS permission is invisible, and there is no way back from it

**Severity:** High · **Area:** Permission · **FR-NOT-02, SF-05**

### Evidence
- `notification_centre_screen.dart` shows the "We can't send you messages yet" slot only when `isPushUnavailable` is true, and the route sets that from `authorization == NotificationAuthorization.unknown` (`notification_centre_route.dart:510-511`). `denied` shows **nothing**.
- `NotificationPermission.openSettings()` is implemented (`device_notification_permission.dart:80`) and has **no caller** — the camera and media-device equivalents are wired (`identity_route.dart:330`, `session_lobby_route.dart:661`), notifications are not.
- The presenter logs "the OS will drop this" to the debug console only (`device_notification_presenter.dart`), which no user sees.

### Why it matters
On both platforms a denied notification permission is unrecoverable in-app — the one prompt is spent. The only route back is the system settings screen, and the app never offers it. A user who tapped "Don't allow" once gets silence forever, on both screens, with no explanation. This is also the state QA will most often be in after testing the decline path, which makes every later notification check unreliable.

### Change
1. New state slot, shown on **both** the Notifications tab and the preferences screen, when `authorization == denied`: a short explanation plus a primary action that calls `openSettings()`.
2. Keep `unknown` distinct from `denied` — "we can't send these yet" (ours) versus "notifications are turned off for NotarioPH" (theirs). Two different sentences, two different actions.
3. New ARB keys (en + en_XA via JSON round-trip): `notBlockedTitle`, `notBlockedBody`, `notOpenSystemSettings`.
4. On the preferences screen, place it above the category group: the switches are inert while the OS is refusing, and the user must learn that before they start flipping them.

### Acceptance criteria
- `denied` renders the blocked notice with a working "Open settings" control on both screens; `granted` renders neither notice; `unknown` renders the existing unavailable notice only.
- The control calls `NotificationPermission.openSettings()` exactly once per tap and tolerates a `false` return without an error dialog.
- Copy passes the 310% text-scale guard rail and pseudo-localisation.

### Tests
- `NTF4-T01` denied → blocked notice + settings control (both screens);
- `NTF4-T02` granted → no notice;
- `NTF4-T03` unknown → the existing INT-08 notice, not the blocked one;
- `NTF4-T04` tapping the control invokes `openSettings` once;
- `NTF4-T05` 100/150/200/310% and pseudo-locale layout.

---

## NTF-5 — A support reply is two different categories at once

**Severity:** High · **Area:** Correctness · **FR-NOT-05**

### Evidence
- The inbox card for an unread support conversation is built with `category: NotificationCategory.account` — `apps/mobile/lib/features/help/data/support_messages.dart:428` ("`account` rather than a new category…").
- The banner for the same event is built with `category: NotificationCategory.message` — `notification_centre_route.dart:139`, inside `messageAlerts`'s `buildPayload`.
- `NotificationCategory.message` was added later, with its own doc explaining why a message is *not* an account notice.

### Why it matters
The user's switches do not do what the screen says:
- Switching **Messages** off silences the banner but leaves a card that the list renders with the *account* label and the profile icon.
- Switching **Your account** off silences nothing about messages (the derived card is merged regardless of preference, which is correct for the record) and does not stop the banner.
- Quiet hours and the time-critical override are evaluated against whichever of the two categories happens to be in play, so the same event can behave inconsistently.

FR-NOT-05's switches "only mean anything if they separate what a user would" — this is the one place they demonstrably do not.

### Change
1. Choose one category for a support/notary direct message. Recommended: `NotificationCategory.message`, which is what the copy and the icon already imply.
2. Change `supportReplyNotification` to that category and update its comment (it predates the `message` category).
3. Check the row icon and the screen-reader announcement follow (`_iconFor` already maps `message` → `QIcons.chat`).
4. Migration: stored cards on devices carry `category: "account"`. They are **derived** cards for unread conversations, so they are re-created from `unread()` on the next load — confirm no stored row needs rewriting, and if `WN-263`-era stored rows exist, make sure `withoutWhere`/`merge` do not leave a duplicate with the old category.

### Acceptance criteria
- One category governs both the banner and the card for the same event; a test asserts the two construction sites agree.
- With Messages off: no banner; the card still appears in the centre (the record is kept) with the message icon and label.
- With Your account off: support replies are unaffected.
- No duplicate card for one conversation across the change.

### Tests
- `NTF5-T01` the banner payload and the inbox card for one conversation carry the same category;
- `NTF5-T02` Messages off suppresses the banner and keeps the card;
- `NTF5-T03` Your account off leaves support replies alone;
- `NTF5-T04` one conversation yields exactly one card after the category change (no stale duplicate).

---

## NTF-6 — Quiet hours cannot be set, and the screen describes a window that is not in force

**Severity:** High · **Area:** Preferences UX · **FR-NOT-05, FR-SET-03**

### Evidence
- `notification_preferences_screen.dart:125` — the only value the screen can ever produce is `QuietHours.nightly` (21:00–07:00) or `null`. There is no time picker anywhere in `lib/` (`grep showTimePicker` → no hits), and `QuietHours(fromMinute:, toMinute:)` is only ever constructed from the constant.
- `notification_preferences_screen.dart:107-112` renders `notQuietHoursRange(from, to)` using `quiet ?? QuietHours.nightly` — so with quiet hours **off**, the screen still states "No messages between 9:00 PM and 7:00 AM."
- That sentence is rendered **above** the switch that enables it, with `AppSpacing.xl` between them, so the explanation and its control are visually separated and the sentence reads as a statement of fact.
- The domain is complete and tested: `QuietHours` handles arbitrary windows, the midnight wrap, Manila time and 12-hour formatting. Only the UI is missing.

### Why it matters
The user is told a rule is in force when it is not; and a user who wants quiet from 10pm to 6am cannot have it, though the model supports it. This is the screen's headline feature and it is a constant.

### Change
1. Render the range sentence **only** when quiet hours are on, and move it directly beneath its switch (drop the `xl` gap to `sm`). When off, either say nothing or state the proposal explicitly ("We'll suggest 9:00 PM to 7:00 AM") — do not state it as current behaviour.
2. Add editable times, shown only when quiet hours are on: two rows ("From" / "To") opening a time picker, writing back through the existing `onQuietHoursChanged`. Keep the 9pm–7am proposal as the default on first enable — a senior user should not have to set two times to find out what the feature does.
3. Guard the degenerate case: `QuietHours.isEmpty` (from == to) silences nothing, which is already the domain rule — the UI must not let the user save a window they think silences everything. Either reject from == to with inline guidance or document the behaviour on screen.
4. Keep the tap targets and the stacked (>1.3 text scale) layout working — the existing redesign test asserts 100/150/200/310%.

### Acceptance criteria
- With quiet hours off: no range sentence stated as current behaviour; no time rows.
- With quiet hours on: the sentence sits under the switch and matches the stored window exactly, formatted in 12-hour Manila time (NFR-LOC-02).
- Changing either time persists immediately and survives a restart (FR-SET-07), and a window crossing midnight is accepted.
- `from == to` cannot be saved silently as "silence everything".
- The 310% guard rail still passes.

### Tests
- `NTF6-T01` off → no range sentence; on → sentence matches the stored window;
- `NTF6-T02` editing "From" persists and re-reads after a rebuild;
- `NTF6-T03` a 22:00–06:00 window suppresses a 23:30 document banner and still records it;
- `NTF6-T04` `from == to` is refused or explained;
- `NTF6-T05` layout at 100/150/200/310% with the time rows visible.

---

## NTF-7 — The Unread filter's empty state tells the user nothing has ever arrived

**Severity:** Medium · **Area:** Centre UX

### Evidence
`notification_centre_screen.dart:225-229` — the empty slot is driven by `visibleInbox.isEmpty`, which is the **filtered** inbox, but the copy is `notEmptyTitle` / `notEmptyBody`: "Nothing to catch up on" / "When your notary is ready or your document arrives, we'll tell you here."

### Why it matters
A user with ten read notifications who taps **Unread** is told the app has never notified them — while the All chip beside it would show ten rows. It reads as data loss.

### Change
Distinguish the two empty states. Keep `notEmptyTitle`/`notEmptyBody` for a genuinely empty inbox (`widget.inbox.isEmpty`); add `notNoUnreadTitle` / `notNoUnreadBody` ("You're all caught up" / "Everything here has been read. Tap All to see them.") for the filtered case, with the All chip still on screen. New ARB keys in en + en_XA.

### Acceptance criteria
- Empty inbox → existing copy, no chips (chips are already hidden when the inbox is empty).
- Non-empty inbox, Unread selected, nothing unread → the caught-up copy, chips still visible, All returns the list.

### Tests
- `NTF7-T01` all-read + Unread filter → caught-up copy, not the never-arrived copy;
- `NTF7-T02` empty inbox → the never-arrived copy;
- `NTF7-T03` switching back to All restores every row.

---

## NTF-8 — Pull-to-refresh blanks the screen and lies about being finished

**Severity:** Medium · **Area:** Centre UX

### Evidence
- `notification_centre_route.dart:493` — `onRefresh: () async => ref.invalidate(notificationCentreProvider)`. `invalidate` returns immediately, so the refresh indicator completes before the inbox has been re-read.
- Invalidation puts the provider back to `loading`, and `inbox.when(loading: …)` replaces the **entire screen** with a centred `CircularProgressIndicator` (`notification_centre_route.dart:481`), losing the list, the chips and the scroll position.
- Contrast `WN-161`'s note in `app_router.dart:926`: re-running the notification inbox's spinner on every tab switch was already reported once as "the page changing before its content caught up".

### Why it matters
A pull-to-refresh that blanks the list is indistinguishable from an error, and the gesture reports success before the work is done — so a user who pulls twice in a row sees two blanks and no confirmation either refresh landed.

### Change
1. Await the refetch: `onRefresh: () => ref.refresh(notificationCentreProvider.future)` (or `invalidate` followed by awaiting `.future`), so the indicator stays up until data is in.
2. Keep the previous list on screen during a refresh — render from the last data while `isRefreshing`/`isReloading`, falling back to the spinner only on the very first load.
3. Same treatment for the error path's Retry (`notification_centre_route.dart:484-487`).

### Acceptance criteria
- Pulling to refresh keeps the rows and the chips visible and the indicator stays until the inbox has been re-read.
- First load still shows a spinner.
- An error during refresh keeps the existing list and surfaces the failure without discarding it.

### Tests
- `NTF8-T01` refresh keeps rows on screen and awaits the fetch (fake store with a delayed read);
- `NTF8-T02` first load shows the spinner;
- `NTF8-T03` a failing refresh does not blank a populated list.

---

## NTF-9 — `QRefreshable` is given a `SingleChildScrollView`, which its own contract forbids

**Severity:** Medium · **Area:** Centre UX (iOS)

### Evidence
- `q_refreshable.dart` doc: "**[child] must be a sliver-based scrollable — `ListView`, `CustomScrollView` — never a `SingleChildScrollView`**", with the measured iOS jitter (offset stepping -205.3 → -22.7 → -47.7 every ~80ms) and the note that it was "Fixed for the four screens that had it (`WN-183` follow-up)" — naming "a notification centre" among them.
- `notification_centre_screen.dart:96-98` — `QRefreshable(child: SingleChildScrollView(…))`.
- `messages_screen.dart:57-61` and `offers_screen.dart:68-72` carry the ListView form with the explanatory comment; `home_dashboard.dart:77-79` and `document_list_screen.dart:122-124` are in the same unconverted state as the notification centre.
- This branch keeps its own presentation (it takes logic-only pulls), so the sliver conversion plausibly never reached these three screens here.

### Why it matters
Pull-to-refresh on the Notifications tab jitters on iOS, which is the tab a notification tap lands on. It is also the screen where the gesture matters most once NTF-8 makes it do something.

### Change
Convert to `ListView` with one child, following the pattern already in `messages_screen.dart`: `physics: AlwaysScrollableScrollPhysics`, `padding: AppLayout.pagePadding`, `scrollCacheExtent: QRefreshable.unboundedCacheExtent`, `addSemanticIndexes: false`, child `QReadableWidth(Column(...))`. Do **not** restructure the page into list items — the point is sliver behaviour, not itemisation.
Note the same fix is owed to `home_dashboard.dart` and `document_list_screen.dart`; raise them as siblings rather than widening this ticket.

### Acceptance criteria
- The centre's scrollable is sliver-based; the semantics tree still contains every control at 310% text scale (that is what `unboundedCacheExtent` and `addSemanticIndexes: false` protect);
- No visual change at 100%: same padding, same readable width, same order.

### Tests
- `NTF9-T01` the centre's refreshable child is not a `SingleChildScrollView` (widget-type assertion, as the `q_refreshable` tests do);
- `NTF9-T02` a control below the fold is still findable by semantics at 310%;
- existing `NOT1-T08` layout tests stay green.

---

## NTF-10 — The Notifications tab carries no unread badge

**Severity:** Medium · **Area:** Shell · **FR-NOT-04**

### Evidence
`app_shell.dart:43-48` builds the Notifications destination with an icon pair and a label, no count; `QNavDestination`/`QNavBar` have no badge parameter (`grep badge` → no hits). `NotificationInbox.unreadCount` exists (`app_notification.dart:116`) and is used only to decide whether to draw "Mark all as read".

### Why it matters
With no push transport reaching a closed app (NTF-1), the in-app badge is the main way a user learns something is waiting. Without it the centre has to be opened speculatively.

### Change
1. Add an optional count/dot to `QNavDestination` + `QNavBar` (`NavigationDestination.icon` wrapped in a `Badge`), with a spoken label ("Notifications, 3 unread") — a numeral alone is not a second channel (SF-07).
2. Feed it from `notificationCentreProvider`'s `unreadCount`, watched in `QAppShell`. Watch carefully: the shell rebuilds on every tab change, and the inbox provider does network work in `_supportReplies()` — read the count from state without forcing a refetch.
3. Cap the display at 9+ and keep it absent (not "0") at zero.

### Acceptance criteria
- A badge appears with the unread count, updates after "Mark all as read" without a reopen, and disappears at zero.
- The screen reader announces the count.
- Adding the badge does not trigger an extra inbox fetch per tab switch (assert the fake store's read count).

### Tests
- `NTF10-T01` badge count follows the inbox;
- `NTF10-T02` mark-all-read clears it;
- `NTF10-T03` the semantics label includes the count;
- `NTF10-T04` tab switching does not multiply store reads.

---

## NTF-11 — Reading a message in-app leaves its banner on the lock screen

**Severity:** Medium · **Area:** Delivery

### Evidence
`NotificationPresenter.dismiss(payloadId)` is declared and implemented (`device_notification_presenter.dart` → `_plugin.cancel`) and has **no caller** (`grep "\.dismiss(" lib` → none). Its own doc states the intent: "a message read elsewhere should not still be waiting on the lock screen."

### Why it matters
The user opens the conversation in the app, reads it, locks the phone — and the banner is still there saying "You have a new message. Open NotarioPH to read it." It is also the mirror of a defect already fixed in the inbox (a re-delivery must not become unread again).

### Change
Call `dismiss(supportConversationNotificationId(conversationId))` when a conversation is opened/marked read — the Messages screen already reaches the notification layer at `messages_route.dart:147-148` for `forgetConversation`, so the seam exists. Do the same for any other category whose subject is consumed in-app (a document opened from its notification).

### Acceptance criteria
- Opening a conversation cancels the OS notification for that conversation id exactly once, and does nothing when none is showing.
- The notification id used for cancel is the same one used to show (`payload.id.hashCode` path) — assert it, since the plugin keys on the hash.

### Tests
- `NTF11-T01` opening a conversation calls `dismiss` with the conversation's notification id;
- `NTF11-T02` a conversation with no banner showing is a no-op, not an error.

---

## NTF-12 — `supportReplyLine` is a mutable static that may be null when the inbox is built

**Severity:** Medium · **Area:** Correctness

### Evidence
- `notification_centre_route.dart:352` — `static String Function(String? peer, int unreadCount)? supportReplyLine;`, assigned in `NotificationCentreRoute.build` (`:465`).
- `_supportReplies()` (`:334`) falls back to `title: ''` when it is null.
- `notificationCentreProvider` is `keepAlive` and can be built **before** the centre's widget ever mounts: `messages_route.dart:147` reads `notificationCentreProvider.notifier` (for `forgetConversation`), which constructs the provider and runs `build()` → `_supportReplies()`.

### Why it matters
A user who reaches Messages via a deep link from a cold start, then opens the Notifications tab, can see cards with an **empty title** — a row with a body and a timestamp and no subject. It is also a latent-order bug of the kind that reappears on any new reader of the provider.

### Change
Remove the mutable static. Options, in order of preference:
1. Resolve the line inside the provider via the locale-aware synchronous lookup already used by `messageAlerts` (`lookupAppL10n(ref.watch(localeControllerProvider))`) — the same pattern, for the same reason (no `BuildContext` available), and a language change then rebuilds the inbox copy too;
2. Failing that, keep the injection but give the fallback real copy — `notSupportReplyTitle` ("Support replied") already exists and is unused (see NTF-13).

### Acceptance criteria
- A card built with no screen ever mounted has a non-empty, localised title.
- Changing the app language changes the card's title without a restart.
- No mutable static remains on `NotificationCentre`.

### Tests
- `NTF12-T01` building the inbox provider without mounting the centre yields a titled card;
- `NTF12-T02` the title follows the active locale;
- `NTF12-T03` pseudo-locale renders it (catalogue parity).

---

## NTF-13 — Dead ARB key `notSupportReplyTitle`

**Severity:** Low · **Area:** l10n

### Evidence
`app_en.arb:3180-3181` and `app_en_XA.arb:736` define `notSupportReplyTitle` ("Support replied"); it has no reference in `lib/` outside the generated catalogue.

### Change
Either use it as NTF-12's fallback (preferred — it is the right words) or remove it from both ARBs. **JSON round-trip only** (load → delete key and its `@` metadata → dump) and regenerate; a regex deletion corrupts the file far from the edit.

### Acceptance criteria
- Either the key is referenced in `lib/`, or it is absent from both ARBs and the generated catalogue, with `app_en.arb`/`app_en_XA.arb` still in key parity and the catalogue test green.

### Tests
Existing `test/core/l10n/catalogue_test.dart` parity check; add an unused-key assertion for the `not*` namespace if the suite has a convention for it.

---

## NTF-14 — No way to reach notification settings from the Notifications tab

**Severity:** Low · **Area:** Navigation

### Evidence
The centre's only navigation affordances are the header avatar (→ `/settings`, `notification_centre_route.dart:516`) and the rows. Notification preferences live at `/settings/notifications` (`route_registry.dart:370-374`), reachable only via Settings → Notifications (`settings_screen.dart:186-190`).

### Why it matters
The user is looking at notifications and wants to change what they receive; the app sends them to Settings and asks them to find the row. It is also where NTF-4's blocked notice most needs an onward action.

### Change
Add a settings affordance to the centre header (icon button beside the avatar, labelled for screen readers), pushing `AppRoutes.settingsNotifications`. Keep the bell out, as the existing comment requires (this *is* the bell's destination).

### Acceptance criteria
- A labelled control on the centre opens notification preferences and Back returns to the tab;
- The header still draws exactly one NotarioPH mark (the `WN`-era fix for two stacked lockups must not regress);
- Tap target ≥ the `QTapTarget` minimum at 100% and at 310%.

### Tests
- `NTF14-T01` the control exists, is labelled, and pushes `/settings/notifications`;
- `NTF14-T02` one lockup only;
- `NTF14-T03` 310% layout.

---

## NTF-15 — Android platform hygiene: stale manifest permissions, and app-vs-OS channel drift

**Severity:** Medium · **Area:** Platform

### Evidence
- `apps/mobile/android/app/src/main/AndroidManifest.xml:3-6, 37-41` — comments still attribute permissions to **Awesome Notifications**, which was removed (`WN-026`); `SCHEDULE_EXACT_ALARM` and `RECEIVE_BOOT_COMPLETED` are declared although the app schedules no notification (`flutter_local_notifications` is used only for immediate `show`). `VIBRATE` is declared with a stale comment.
- `device_notification_presenter.dart` creates one channel per category (`qlegal.<category>`, `importance: high`) on first `show`. Nothing ever reads channel state, so a user who silences `qlegal.document` in Android settings sees "Your documents" still switched **on** in the app, and the app reports delivery it cannot perform.
- iOS: `AppDelegate.swift:27` sets the `UNUserNotificationCenter` delegate before launch completes (correct, `WN-156`) — no change needed.

### Why it matters
`SCHEDULE_EXACT_ALARM` draws a Play Console declaration requirement and reviewer attention for a capability the app does not use; the stale comments point a future reader at a removed plugin. The channel drift means the preferences screen can contradict the OS without either side knowing.

### Change
1. Remove `SCHEDULE_EXACT_ALARM` and `RECEIVE_BOOT_COMPLETED` unless a scheduled/boot-persisted notification is actually planned; keep `POST_NOTIFICATIONS`; re-attribute every remaining comment to the real owner (`flutter_local_notifications`, VID/INT tickets).
2. Create the channels explicitly and up-front (at first permitted presenter use, not lazily per category) so they exist in Android settings before the first notification, with the localised category names.
3. Read per-channel enablement where the platform allows it and reflect it on the preferences screen — at minimum show NTF-4's blocked notice when notifications are off app-wide. Decide and record whether a per-channel disable should flip the app switch (recommended: do not write the user's preference from OS state; show it instead).

### Acceptance criteria
- The manifest declares only permissions the app uses, each with a comment naming the real reason; a release build installs with no extra Play declaration.
- Android settings list all five categories with their localised names after first use.
- An app-wide OS disable is visible on both screens (NTF-4).

### Tests
- `NTF15-T01` the channel ids and names are exactly the five categories, with localised names (presenter-level test with a fake plugin);
- `NTF15-T02` a manifest assertion listing the permitted permissions (string test over the manifest, as the HRD-1 cleartext check does);
- manual: Android 13 and Android 14 install + settings inspection (NTF-19).

---

## NTF-16 — Preferences copy: the screen borrows the pre-prompt's words, and a switch is labelled with a sentence

**Severity:** Low · **Area:** Copy / l10n

### Evidence
- `notification_preferences_screen.dart:98` uses `l10n.notPrePromptBody` as the screen's description — copy written for a consent prompt ("We'll send you a message when your notary is ready… Nothing else, no offers, no reminders you didn't ask for.") doing duty as settings guidance.
- `:141` uses `notQuietHoursOverride` — "We'll still tell you when your notary is ready — that one can't wait." — as a **switch title**. It is a sentence, not a label, and at 310% it stacks above its own switch.

### Change
Add dedicated keys (en + en_XA, JSON round-trip): `setNotificationsIntro` for the screen description, and a short `notQuietHoursOverrideLabel` ("Let urgent session alerts through") with the current sentence demoted to the switch's subtitle (`CompactSettingsSwitch` already supports `subtitle` and folds it into the semantic label).

### Acceptance criteria
- The pre-prompt's body is used only by the pre-prompt.
- The override switch has a short label and a supporting sentence; the screen-reader announcement is "label. sentence" with the toggled state.
- 310% layout and pseudo-locale both pass.

### Tests
- `NTF16-T01` the override row exposes a short label plus subtitle in one semantics node with `toggled`;
- `NTF16-T02` `notPrePromptBody` appears only in the pre-prompt widget's tree;
- existing redesign tests stay green.

---

## NTF-17 — The stored inbox has no retention and no way to clear it — DECISION

**Severity:** Low · **DECISION required** · **Area:** Storage / SEC-05

### Evidence
`NotificationStore.saveInbox` writes the whole list; `NotificationInbox.merge` only de-duplicates by id. There is no cap, no age-based pruning, and the only removal paths are `withoutWhere` (a deleted conversation) and the sign-out purge. The centre offers no per-row dismiss and no "clear all".

### Why it matters
The drawer is encrypted but unbounded, and its contents name documents, properties and counterparties. A long-lived install accumulates every notification it ever received, re-serialising the full list on every read-state change.

### Change (after the decision)
Answer: (a) retention period or row cap, (b) whether the user may delete a notification or clear the list, (c) whether anything must be retained for audit. Then implement pruning in `readInbox`/`saveInbox` (oldest-first beyond the cap, read rows first), and the UI affordance if agreed.

### Acceptance criteria
- A decision recorded here and in `docs/TICKETS.md`;
- If a cap is agreed: a stored inbox larger than the cap is pruned on read, newest and unread retained, and the pruning is asserted;
- If user deletion is agreed: a row can be removed, the removal persists, and the badge count follows.

---

## NTF-18 — Close the test gaps named above

**Severity:** High · **Area:** QA

The existing 83 tests cover the domain rules thoroughly (quiet hours, merge/read semantics, redaction, policy, parse resilience, layout at 100–310%) and the screens' structure. They do **not** cover: registration lifecycle beyond "the registrar refuses" (NTF-2), the preferences screen's permission behaviour (NTF-3), any denied-permission UI (NTF-4), category agreement across construction sites (NTF-5), quiet-hours editing (NTF-6), the filtered empty state (NTF-7), refresh behaviour (NTF-8, NTF-9), the badge (NTF-10), banner dismissal (NTF-11), or inbox-title resolution without a mounted screen (NTF-12).

**Deliverable:** the `NTF*-T*` tests enumerated in each ticket above, grouped as:
- `test/features/notifications/registration_lifecycle_test.dart` (NTF-2)
- `test/features/notifications/permission_states_test.dart` (NTF-3, NTF-4)
- `test/features/notifications/category_agreement_test.dart` (NTF-5, NTF-12)
- `test/features/notifications/centre_states_test.dart` (NTF-7, NTF-8, NTF-9, NTF-10, NTF-11)
- `test/features/settings/notification_preferences_behaviour_test.dart` (NTF-3, NTF-6, NTF-16)

**Acceptance criteria:** every ticket above is covered by at least one named test; the full suite (`flutter test`) and `flutter analyze` are clean.

---

## NTF-19 — Manual device verification pass (the acceptance gate)

**Severity:** High · **Area:** QA · Run **after** Waves A–C, on a real Android 13+ handset and a real iPhone. Widget tests cannot see any of this.

### Permission matrix (fresh install each row)
| # | State | Expected |
|---|---|---|
| 1 | Fresh install, first launch | **No** system notification dialog at any point before a `PermissionMoment` (SEC-10/WN-026 — this is the regression that shipped once) |
| 2 | Open Notifications tab, not determined | Pre-prompt card with both answers; no OS dialog yet |
| 3 | Tap "Not now" | No OS dialog; the pre-prompt does not return on the next visit |
| 4 | Tap "Yes, tell me" → allow at the OS dialog | Pre-prompt gone; device registration attempted (check logs / server) |
| 5 | Tap "Yes, tell me" → deny at the OS dialog | Blocked notice + working "Open settings" on both screens (NTF-4) |
| 6 | Turn notifications off in OS settings, return | Blocked notice appears without a restart |
| 7 | Settings → Notifications, switch a category on while not determined | Pre-prompt appears there (NTF-3) |

### Delivery and preferences
8. All categories on, no quiet hours → send a support message from the web app: banner appears, lock screen shows **only** "NotarioPH / You have a new message…" — never the message text (FR-NOT-06). Verify on the lock screen, not just unlocked.
9. Switch **Messages** off → send again: no banner, card still in the centre with the message icon and label (NTF-5).
10. Quiet hours on, device clock inside the window → send: no banner, card recorded. Override on + a session-category event → banner still arrives.
11. Quiet hours spanning midnight, device timezone set to **not** Manila → the window follows Manila wall-clock, not the handset.
12. Change each quiet-hours time, force-quit, relaunch → values persist (NTF-6, FR-SET-07).
13. Switch the app language → a notification raised afterwards is in the new language.

### Taps and navigation (AC-F-05)
14. Foreground tap → lands on the conversation, not the help menu.
15. Background tap → same, with no duplicated back stack.
16. Terminated (force-quit) tap → app launches and lands on the target, not Home.
17. Tap while signed out → link is parked, sign-in completes, then the target opens.
18. Tap a card for a conversation deleted server-side → the card is removed, no 404 loop.

### Screen checks
19. Notifications tab: pull to refresh — no blanking, indicator waits for data, no iOS jitter (NTF-8, NTF-9).
20. All/Unread chips; mark all as read (control disappears when nothing is unread); caught-up copy under Unread (NTF-7).
21. Badge on the tab appears, counts, and clears (NTF-10).
22. Text scale 100 / 150 / 200 / 310% on both screens; nothing clipped, every control reachable, scroll only vertically.
23. Dark mode and light mode on both screens.
24. TalkBack / VoiceOver: each row announces read state, title, body and time once (not twice); each switch announces label + state; the settings control and badge are labelled.
25. Airplane mode: the centre shows stored notifications and a sensible error/retry rather than a blank; preferences still load and save.
26. Sign out on a shared handset → centre is empty for the next account, no previous notifications, no banner for the previous user (FR-AU-05, SEC-05).

**Acceptance criteria:** every row above passes on both platforms, with screenshots for rows 5, 8, 19, 22 and 24 attached to the QA record. Any failure becomes a ticket referencing the row number.

---

## 4. Open questions for the product owner

1. **NTF-1:** Is remote push (FCM/APNs) in this release, or is the socket channel the shipped mechanism? Everything about expectation-setting copy depends on the answer.
2. **NTF-5:** Confirm a support/notary direct message is governed by **Messages**, not **Your account**.
3. **NTF-6:** Are user-editable quiet-hours times required, or is the 9pm–7am proposal sufficient for this release? (If sufficient, the screen must still stop stating the window while it is off.)
4. **NTF-3:** Should `onboardingComplete` and `requestSubmitted` ask for permission, or is the Notifications tab the only place the app asks?
5. **NTF-17:** Notification retention: period or cap, and may the user delete?
6. **NTF-15:** Does a per-channel disable in Android settings flip the matching app switch, or only display as blocked?

---

## 5. Traceability

| Requirement | Covered by | Gap tickets |
|---|---|---|
| FR-NOT-01 token lifecycle | `PushRegistrar`, `NotificationStore`, sign-out purge | NTF-1, NTF-2 |
| FR-NOT-02 contextual permission | `NotificationPermissionPolicy`, `NotificationPrePrompt` | NTF-3, NTF-4 |
| FR-NOT-03 tap → destination | `PendingDeepLink`, `NotificationTapRouter`, `destinationOf` | NTF-11 (dismiss), NTF-19 rows 14-18 |
| FR-NOT-04 notification centre | `NotificationInbox`, centre screen | NTF-7, NTF-8, NTF-9, NTF-10, NTF-12, NTF-17 |
| FR-NOT-05 preferences & quiet hours | `NotificationPreferences`, `QuietHours`, `PushGateway` | NTF-5, NTF-6, NTF-15, NTF-16 |
| FR-NOT-06 lock-screen redaction | `PushPayload.lockScreen`, `PushGateway.receive` | verified; NTF-19 row 8 |
| FR-SET-03 / FR-SET-07 | `NotificationPreferencesController` | NTF-3, NTF-6 |
| SEC-10 never on first launch | `PermissionMoment`, `darwinSettings` | verified; NTF-19 row 1 |
