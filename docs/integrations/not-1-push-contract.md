# NOT-1 — push notification contract and AC-F-05 delivery evidence

**Status:** submitted to the Client backend team · **Raised:** 2026-08-28
**Refs:** FR-NOT-01..06, SEC-10, INT-08, AC-F-05, R-03, `WN-051`, `WN-052`

This is the contract NOT-1 needs from the backend, and the honest state of AC-F-05's
three-state delivery evidence. It is written as a specification rather than a wish list so
the backend team can implement against it without a second round trip.

## 1. Why this document exists

The gap was re-verified at NOT-1's build window rather than assumed. Across
`apps/backend/src`, `packages/contracts/src` and `packages/db/src/schema.ts`:

* zero occurrences of `fcm`, `apns`, `firebase` or `device_token`
* no device-token table
* no `FCM_*` / `APNS_*` configuration

What *does* exist is `EventsService.emitToUser` — a Socket.IO fan-out to "every tab where
the target user has an authenticated connection", with an `emitToUserScoped` variant that
rejects cross-user emits. That is a real transport for the **in-app, foreground** half of
NOT-1 and none of the push half. The two are blocked for different reasons and should not
be reported as one: push has no infrastructure at all; in-app has a server and no client
(INT-05).

## 2. What the app needs

### 2.1 Device registration

| Operation | When the app calls it | Notes |
|---|---|---|
| register | after sign-in, and after the user grants OS permission | returns nothing the app does not already have; the token is the app's, the association is the server's |
| refresh | when the platform rotates the token | must replace, not accumulate — one row per device |
| deregister | **on sign-out**, before local state is cleared | idempotent; a token already retired is a success, not a 404 |

De-registration is required by FR-NOT-01 and is not a courtesy: on a shared handset a
surviving token means the next person receives the last person's *"Your notarized document
is ready"*. The app already treats the server call as **best-effort** — the local drawer is
cleared either way, because reporting a failed sign-out to someone whose session is in fact
gone is the worst of both answers. That makes server-side retirement the only thing standing
between a stale token and a mis-delivery, so it must be reliable rather than lenient.

### 2.2 Message payloads — **data-only, mandatory**

```jsonc
{
  "data": {
    "id":       "evt_01J...",          // stable; the app de-duplicates on it
    "category": "session|document|invitation|account",
    "title":    "Your notary session is ready",
    "body":     "Your session for 'Authorization Letter' is starting at 2:00 PM",
    "sentAt":   "2026-08-27T06:48:00Z", // ISO-8601, UTC
    "route":    "documents",            // a NAV-1 registry route NAME, never a URL
    "path":     "/request/quote/rq_01J" // optional (CON-17): one record's screen, see below
  }
}
```

Two constraints are load-bearing:

1. **No `notification` block.** FCM and APNs render one themselves, with the sender's text,
   on the lock screen of a phone lying on a table — before the app is consulted. FR-NOT-06
   forbids sensitive document content there, and **the app cannot redact text it never
   sees**. APNs messages must carry `content-available`; FCM messages must be data-only.
2. **`route` is a registry name.** A path arriving over the network is a path an attacker
   chooses. The app looks the name up in NAV-1's published `RouteRegistry`; anything
   unpublished resolves to nothing and the tap opens the notification centre. Tested against
   an external URL, a bare `/documents` and an unknown name.
3. **`path` names one record, and is held to the same registry** (added 2026-10-06, CON-17).
   A route name cannot say *which* appointment: `session_lobby` opens a lobby for no
   appointment and `request_quote` resolves to its own template, `/request/quote/:id`. So a
   payload may also carry `path`, an app path for one record. It is accepted only if it
   starts with `/` and matches a published route, `:param` segments included; anything else
   is dropped and `route` decides. The router still applies every route's gate, and the
   record id inside the path is the server's to authorise when the screen loads it (the
   quote read checks `assertAccessOrOpenPool` and the appointment read `assertAppointmentParticipantAccess`, so a record that is not the caller's is refused). **This amends constraint
   2:** the app still opens only published screens, but which record is now the sender's
   choice, so every screen a `path` can reach must authorise its own read.

`category` must be one of the four the app publishes. A payload that maps to no category is
dropped rather than delivered uncategorised — an uncategorised notification is one the user
has no way to switch off.

### 2.3 Consultation events (CON-17, 2026-10-06)

No new category: a consultation uses the two the app already publishes. Emitters are the
backend as of `60be75ace`; every one is a Socket.IO `emitToUser` today, which reaches a
running app only, because no push sender exists (section 1, PAL-28).

| Moment | Category | `path` | Server emitter today |
|---|---|---|---|
| A lawyer claimed the request | `document` | `/documents` (no record screen for a claimed request) | `document-review:updated` `{status:"pending"}`, `document-review-requests.service.ts` `claim` |
| A quote arrived | `document` | `/request/quote/<requestId>` | `document-review:updated` `{status:"quote_sent"}`, `sendQuote` |
| Booked and paid, which for a consultation is also "joinable now" | `session` | `/session/lobby?appointmentId=<id>` | `appointments:updated` `{status:"confirmed"}`, `finalizeConsultationQuoteAcceptance` and the payment webhook |
| The lawyer opened the room | `session` | `/session/lobby?appointmentId=<id>` | `appointments:updated` `{status:"in_session"}`, `updateStatus` |

**"Joinable now" needs no event of its own for a consultation**: `computeCanStart` lets a
consultation start any time after it is confirmed, so the confirmation is that moment and is
already emitted. (For a notarisation it is not: the window opens a lead time before
`scheduledAt`, and `appointments-can-start.cron.ts` updates `can_start` without emitting.)
All four emitters are purpose-agnostic. The app adds no handling for any of them until a push
arrives (R-24): the work on this side is the tap route, which now lands on the record named
by `path`. The push fan-out is the backend ticket.

### 2.4 Preferences

Category preferences and quiet hours are honoured **on the device** (`NotificationPreferences`),
which is where the user set them and where they work offline. The server does not need to
know them. If the backend later wants server-side filtering, the app's rules are the
specification: switched-off beats everything, then quiet hours, then the one consented
override — only the `session` category is time-critical, because if the server could mark a
message urgent then every message would be urgent.

## 3. AC-F-05 — three-state delivery evidence

The DoD requires a three-state delivery test recorded on both platforms. Here is exactly
what is and is not proven, with nothing rounded up.

| Element | State | Evidence |
|---|---|---|
| All three states modelled | **Proven** | `PushDeliveryState` has exactly `foreground`, `background`, `terminated`; asserted by test |
| Payload → screen resolution | **Proven** | registry lookup; rejects URLs, paths and unknown names |
| Foreground tap → mark read → follow link | **Proven** | widget test drives the row and asserts the followed path |
| Terminated-state hand-off | **Proven** | `PendingDeepLink` parks the target and yields it **once**, so a rebuild cannot re-navigate a user away from where they have since gone |
| Gating of a deep link into a session route while signed out | **Proven** | not re-decided in NOT-1 — the router's redirect owns it (FR-NAV-05) |
| **OS delivery from a killed app, on a real handset, on both platforms** | **BLOCKED** | requires `FCM_*` / `APNS_*` and a sending backend (R-03) |

**NOT-1 is therefore PARTIAL, not complete.** Every acceptance criterion is implemented and
proven at the level this repository can prove; the one DoD item that needs a live transport
is named as blocked rather than quietly marked done. The exact next action is Client-side:
supply the FCM/APNs configuration and stand up a sender that honours §2.2. Wiring it is one
class — `PushRegistrar` — plus a plugin choice.

## 4. Plugin constraint carried forward from ONB-1

`awesome_notifications` was removed at ONB-1 and must not be reintroduced. Merely
registering it prompts for iOS notification authorization, because its constructor syncs the
app badge and setting a badge requires that permission — putting a system dialog over a
blank app on first launch, which SEC-10 and FR-NOT-02 both forbid. See `WN-026`. Whichever
plugin is chosen must not prompt as a side effect of initialisation; the app asks through
`NotificationPrePrompt` at one of four named moments, and first launch is not one of them.
