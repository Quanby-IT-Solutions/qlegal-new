# SDD ledger — plan: docs/superpowers/plans/2026-10-15-document-review-confirmations.md

## Pre-flight interface inventory

| Interface | Current source | Consumers | Planned compatibility |
| --- | --- | --- | --- |
| Review file document type/signing metadata | `DocumentReviewRequestFileSchema`, `documentReviewRequestFiles` | backend projections, client upload, ENP quote dialog | Keep existing client proposal fields readable; add nullable reviewer-confirmation metadata |
| Quote line item | `BookingQuoteLineItemSchema` | ENP/secretary quote submit, appointment creation | Add reviewer decision fields as optional for legacy requests and required by new quote validation |
| Review schedule | `proposedSlots`, `quoteProposedSlots` | upload flow, quote dialog, appointment creation | Preserve client proposal and distinguish accepted client slot from reviewer counterproposal |
| IEN QuickSign plotting | document-review service + existing QuickSign UI | ENP and secretary workflows | Reuse existing eligibility and ownership checks; add secretary authorization only |

## Design rulings

- The client-submitted values remain immutable proposal data. Reviewer-authoritative values are separate fields and are only written during quote submission.
- Confirmation flags are persisted with reviewer metadata so a changed selection cannot be mistaken for a previously confirmed value.
- Existing nullable confirmation columns remain nullable for legacy rows; the quote boundary enforces confirmation for newly submitted quotes.
- No database command, migration application, seed, or app server will run on this branch until an approved branch/database mapping is provided.

## Task progress

- [x] Task 1 — contracts and persistence fields (contract tests, schema fields, reviewed migration SQL; migration not applied)
- [x] Task 2 — preserve and expose client proposals
- [x] Task 3 — backend enforcement
- [x] Task 4 — ENP quote confirmation workflow
- [x] Task 5 — secretary parity
- [x] Task 6 — IEN secretary plotting (existing confirmed/in-session secretary path verified)
- [x] Task 7 — client authoritative confirmation display
- [ ] Task 8 — integration verification (targeted checks pass; full backend typecheck remains blocked by unrelated existing errors)

