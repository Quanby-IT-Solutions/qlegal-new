# CON-1: the shape of a phone consultation booking

**Status:** decided · **Written:** 2026-10-06 · **Owner:** Miguel Isorena (mobile) · **Ticket:** CON-1 (Linear PAL-52)
**Refs:** FR-REQ-01, FR-REQ-03, `request_client.dart` (create body), `notary_directory.dart`, web `consultation-booking.ts`

## Decision

**The phone keeps the open-pool shape for now. Directed booking is a follow-up, not part of
this release.**

1. **Pool (current, kept).** The client sends a consultation request; it is visible to
   certified ENPs, one claims it, sends a quote, and the client pays after accepting it. The
   create body sends `proposedSlots: []` and no `enpId` unless a booking invitation named one
   (`request_client.dart`).
2. **Directed booking (web's shape: pick a lawyer, pick a time) is deferred** to a follow-up
   ticket. It is roughly 4 to 6 days of mobile work and it is blocked on a server question
   nobody on mobile can answer (below).
3. **The screens say it is a pool.** The review step now reads: *"Confirm the details below.
   We'll send your request to available lawyers, and one of them will send you a quote."*
   Nothing on the request screens implies the client chose a lawyer. Test `CON1-T01` asserts
   the copy; `CON1-T02` asserts a pool request names no lawyer and no time.

## Why not directed booking now

- **The server does not reconcile a booked slot with the consultation's length.** Web books
  one slot from `GET /appointments/enp-open-slots` (typically 30 minutes) and sends a
  90-minute `durationMinutes` beside it, and nothing in the create path checks one against
  the other. A phone slot picker built on that would promise the client a time the lawyer's
  calendar does not actually hold. That is a product question for the backend owner first.
- The pool already works end to end on the phone, and every other CON ticket (quote, payment,
  session) is written against it.

The cost of deferring, named so it is not lost: a client recommended a specific lawyer cannot
reach that lawyer from the app, and a client who needs a particular time cannot say so until
the lawyer quotes.

## Follow-up

A follow-up ticket for directed booking is drafted beside the Quanby CON tickets for Miguel
to file in Linear. It carries: the directory call with `listing: "lawyers"` and the card
fields from `NotaryDirectoryEntrySchema`; a slot picker over `enp-open-slots`; the create body
`enpId` + `proposedSlots: [slot]`; and, first, the server's answer on slot length versus
consultation length.

CON-17 (consultation notifications) should be written against the pool: the events are
"a lawyer took your request", "your quote is ready", and the session ones, not "your lawyer
confirmed your booking".
