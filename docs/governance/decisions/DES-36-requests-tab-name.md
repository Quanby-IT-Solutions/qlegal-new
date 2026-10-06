# DES-36 — The second navigation destination is "Requests", not "Documents"

**Status:** Proposed · **Decided:** 2026-10-06 · **Owner:** DOC-2 · **TOR:** FR-NAV-02, FR-DOC-05, CON-15

## Decision

The second tab is labelled **"Requests"** and its screen is headed **"My requests"**. Annex A-2 says
**"Documents"** and "My documents", so this is a deliberate deviation from approved copy and is
recorded here for the Client's decision.

## Context

Annex A-2 drew this destination for one product: a document is uploaded, a notary acts on it, and the
sealed instrument comes back. "Documents" named that exactly.

The screen now also holds **consultations** (CON-15). A consultation is a booked conversation with a
lawyer, and `CreateDocumentReviewRequestSchema` allows one with no file attached at all — the client is
buying the lawyer's time, and there may be nothing to read yet. For the client this row is the only
handle on that booking there is; no client appointment screen exists.

So the tab reads "Documents", and behind it sits a list that can contain no documents. Observed on a
device: the heading "My documents" above two consultations, one of them a 30-minute call about a lease
with no file attached.

`WN-286` split the screen into two tabs — Notarizations and Consultations — which fixes the list. It
does not fix the label above it or the destination that leads there.

## Alternatives considered

**Keep "Documents".** Rejected: it is the majority of the content and would be the safe choice, but the
screen states it as a fact in two places (the tab, the heading) and the fact is false for one of the two
products the business sells.

**"Activity".** Rejected: true for both products and perfectly plain, but it sits one tab away from
**Notifications** and means nearly the same thing to a reader. Two neighbouring destinations that both
sound like "recent events" is a worse problem than the one being fixed.

**"Matters".** Rejected: it is what the profession calls this and it is precisely correct, and it is
jargon. SF-15 grades user copy to Grade 6.5 and the product's voice elsewhere is "Where you are" and
"We couldn't check this"; a client should not have to learn a lawyer's word to find their own documents.

**"Bookings".** Rejected: false for a document sitting in the open pool waiting for a quote.

**"Transactions" / "Orders".** Rejected: both true and both familiar, and both make a notarial act sound
like a purchase. The output here is a legal instrument.

**"Records".** Rejected: the notarial register is a real and different thing (the ENB), and naming the
client's list after it invites a confusion with consequences.

## Consequences

* "Requests" is the product's own word: the subtitle already said "notarization requests", the open pool
  is document review requests, and the wizard sends one. Nothing new has to be taught.
* It is true for both products from the moment they are created. A finished notarisation is no longer a
  request in the strictest sense — the same tension every "My orders" screen lives with — and the
  **Finished** section already states the outcome in words.
* One label and one heading change. The destination, its icon, its order in the bar and the screen's
  structure are unchanged.
* Copy that said "documents" where it now covers both products changes with it: the search hint, the
  count under the list, and the spoken count on each filter chip.
* **This needs the Client's confirmation.** If Annex A-2's wording is contractual rather than
  descriptive, the alternative is to keep "Documents" and accept that the tab names one of the two
  products sold behind it.
