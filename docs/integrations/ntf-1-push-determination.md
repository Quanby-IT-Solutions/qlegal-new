# NTF-1: push delivery determination (INT-08)

**Status:** decided (working decision, open to review) · **Written:** 2026-10-01 · **Ticket:** NTF-1 (Linear PAL-28)
**Audited at:** `notario-mobile` @ `03ea8a865`
**Refs:** FR-NOT-01..06, INT-08, DEV-02, A-10, R-03, R-24, `WN-051`, `WN-081`, [`not-1-push-contract.md`](not-1-push-contract.md)

This page answers the three questions NTF-1 asks. The decision is in §4. Until DEV-02's
credentials exist, **nothing may replace `UnavailablePushTokenSource` with anything that
returns a value** (R-24: a fake token makes every caller believe the device is registered).

## 1. Is remote push in scope for this release?

**What the record says:** yes, contractually. FR-NOT-01 reads "The app MUST register the
device for push notifications" (`docs/governance/D-20-rtm.md:175`), and NOT-1's definition of
done is the AC-F-05 three-state delivery test on both platforms (`docs/TICKETS.md`, NOT-1).
The credentials are a Client dependency: INT-08 / A-10, tracked as **DEV-02**, owner
"Client, Technical Focal Person (infrastructure)", status "Open, now due" since 2026-08-28
(`docs/governance/open-items.md:68`). No date has been given.

**What the code says:** push cannot work on any build today.

| Layer | State | Where |
|---|---|---|
| Phone token source | Refuses, on purpose | `notification_centre_route.dart:56` (`UnavailablePushTokenSource`) |
| Phone FCM/APNs plugin | Absent | `apps/mobile/pubspec.yaml`: no `firebase_messaging`, no APNs plugin |
| Phone inbound handler | Absent | `PushPayload.parse` has zero call sites in `lib/` |
| iOS capability | Absent | no `Runner.entitlements` (no `aps-environment`); `UIBackgroundModes` is `audio` only |
| Server device registry | **Works** | `POST /push/devices`, `/push/devices/retire`, table `push_device_tokens` (BEN-2, `WN-081`) |
| Server sender | Absent | no `firebase-admin` / APNs dependency in `apps/backend/package.json`, no `FCM_*` / `APNS_*` config |
| Credentials | Absent | DEV-02 |

**So the in-or-out question is not a free choice today:** without DEV-02 no build can deliver
a remote push, whatever is decided. The decision in §4 therefore keeps push in scope and
makes its arrival conditional on the credentials, rather than descoping it.

## 2. If push is in scope: what it needs, and from whom

1. **Firebase project** with Android and iOS apps registered for the shipped package /
   bundle id. Note the id itself is unsettled: `com.quanbyit.qlegal` in code, `ph.qlegal.app`
   on the Play listing, and NotarioPH currently shares `com.quanbyit.qlegal`. Settle the id
   before registering, because the registration is per id.
2. **APNs key** from a **paid Apple Developer Program team**. A free personal team (what this
   machine's device builds use) cannot enable the Push Notifications capability.
3. **A sender on the backend** that honours the data-only contract in
   `not-1-push-contract.md` §2.2. No `notification` block: the OS would render the server's
   text on the lock screen before the app can redact it (FR-NOT-06).
4. **Contract drift to fix first:** the server's `PushCategoryEnum` has four categories
   (`packages/contracts/src/modules/v1/push/push.schema.ts:14`: session, document,
   invitation, account); the app has five (`message` was added by `WN-150`). A server push
   for a message would fail the server's own schema.

Owner of 1 to 3: the Client (DEV-02), with Quanby's infrastructure lead. Owner of 4: whoever
builds the sender.

## 3. Which backend events should emit to which category

The app delivers a notification only for `dm:conversation-updated`
(`message_alerts.dart:85`). **The other four categories have no producer at all, not even
in the foreground**, so four of the five switches on the preferences screen govern nothing
today. Proposed mapping from the Socket.IO events the server already emits (`emitToUser`
across `apps/backend/src`), for the backend to confirm:

| Category | Candidate server event | Notes |
|---|---|---|
| `session` | `session:signer-notarization-ready` | Emitted to the signer whose turn it is (`session-signer-queue.service.ts:191`). The one "your notary is ready now" event; the only one allowed past quiet hours |
| `document` | `document-review:updated`, `appointments:meeting-document-added` | Needs a status filter: only "ready" / "needs another copy" outcomes, not every update |
| `invitation` | none | No event exists for "someone asked you to sign" (INV-1) |
| `account` | none | No sign-in or security notice event exists |
| `message` | `dm:conversation-updated` | Live today, socket only |

Events that should **not** notify (they refresh data on screen): every `*:payment-updated`,
`tokens:balance-updated`, `wallet:topup-updated`, `dm:read`, `session:meeting-paused` /
`-resumed`, `session:signer-queue-updated`. Notary-side events (`appointments:pending`,
`document-review:open`, `enterprise-intake:assigned`, `commission-hearing:*`) belong to the
ENP portal, not this app.

## 4. Decision

**Decided 2026-10-01: push stays in scope (FR-NOT-01) and switches on when DEV-02's
credentials arrive. Until then the shipped channel is in-app only, over the socket.**

What that means for the NTF set:

* **NTF-4:** the "we can't send you messages yet" notice is correct **until push is set up**,
  so its copy says that, not "never".
* **Preferences screen:** says plainly that alerts arrive only while the app is open until
  push is set up.
* **NTF-2:** the registration lifecycle (register after sign-in, re-send a rotated token,
  retire on sign-out) is built and tested against a fake `PushTokenSource`; the shipped
  source keeps refusing. When credentials land, only the token source changes.
* **Follow-ups when DEV-02 lands** (NTF-1 AC3): (a) a real token source, (b) foreground /
  background / terminated handlers calling `PushDelivery.deliver`, (c) `PushPayload.parse`
  wired to real payloads with a malformed / hostile payload test, plus §2's items 1 to 4.
* **§3's in-app producers** for `session` and `document` are worth building regardless,
  because they work over the socket without push.

**Alternative considered:** descope push from the release outright. Rejected: FR-NOT-01 is a
MUST, descoping is the Client's call, and it changes nothing that can be built today.

**Still needed from outside the team:** the DEV-02 credential date (FCM + APNs, paid Apple
team) and a settled app id.
