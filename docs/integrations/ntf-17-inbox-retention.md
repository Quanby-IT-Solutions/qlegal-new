# NTF-17: notification inbox retention

**Status:** decided (working decision, open to review) · **Written:** 2026-10-02 · **Ticket:** NTF-17 (Linear PAL-45)
**Refs:** FR-NOT-04, SEC-05, `NotificationInbox.pruned`, `NotificationStore`

The notification centre's inbox is stored on the device, in the encrypted `notifications_`
drawer. Before this ticket it had no cap and no age limit: an install kept every
notification it ever received, and the whole list was re-written on every read-state change.
Its rows name documents, properties and counterparties. NTF-17 asked three questions.

## Decision

**(a) Retention: at most 100 entries; read entries kept 90 days; unread entries never pruned.**

- A read entry older than 90 days is dropped.
- Past 100 entries, the oldest read entries are dropped first.
- An unread entry is never dropped. The user has not seen it, so it is not the app's to
  throw away. A phone holding more than 100 unread entries keeps them all; in practice the
  count stays small because opening the centre and "Mark all as read" both clear it.
- Applied on every read and every write of the stored inbox (`NotificationStore.readInbox`
  and `saveInbox`), so an install that stored more before the rule existed is trimmed the
  first time it is opened.

The numbers are a working choice, not derived from a requirement: 100 is several months of
the notification volume the app produces, and 90 days covers a notarial act from request to
delivered document with room to spare. Both are constants on `NotificationInbox`
(`retainedLimit`, `readRetention`).

**(b) User deletion: not in this release.** No swipe-to-delete and no "clear all".

- A swipe is a hidden gesture, which SF-05 steers this app away from for its audience.
- A visible delete or "Clear read" control needs a design pass and its own ticket.
- (a) already bounds what is stored, which was the security concern.

**Alternative, if review wants deletion now:** a "Clear read notifications" text button
under the list, removing read rows only, with no confirmation (nothing unseen is lost).
The badge would be unaffected, since it counts unread rows.

**(c) Audit: nothing on the device needs keeping.** Every inbox entry is derived from a
server event (a socket message, a support reply, later a push). The server holds the record
of the notarial act and its audit trail; the device copy is a convenience view. Pruning it
loses nothing authoritative. The sign-out purge already clears the whole drawer.

## What changed in code

- `NotificationInbox.pruned(now)` applies the rule; `retainedLimit` and `readRetention`
  hold the numbers.
- `NotificationStore` takes an injectable clock and prunes in `readInbox` and `saveInbox`.
- Tests: `test/features/notifications/inbox_retention_test.dart`.
