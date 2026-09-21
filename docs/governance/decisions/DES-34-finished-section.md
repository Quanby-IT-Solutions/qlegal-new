# DES-34 — The document list's second section is "Finished", not "Completed"

**Status:** Proposed · **Decided:** 2026-09-01 · **Owner:** DOC-2 · **TOR:** FR-DOC-05, FR-DOC-06, SF-07

## Decision

The second section of the document list is headed **"Finished"**. Annex A-2 screen 10 says
**"Completed"**, so this is a deliberate deviation from approved copy and is recorded here for the
Client's decision.

## Context

Annex A-2 screen 10 names two sections, "In Progress" and "Completed", and the application divides
documents between them on one question: is this document still moving?

That question has three answers the annex does not distinguish — **notarised**, **expired** and
**cancelled** — and all three land in the second section. A cancelled document therefore appeared under
a heading reading "Completed".

Observed on a device: a request the client had declined was listed as *Completed · Cancelled*. The row
itself was accurate; the heading above it was not.

For a notarisation product this is not a wording preference. "Completed" is what a user checks to
confirm their document went through, and a legal instrument that was cancelled did not. A heading that
says otherwise is wrong in the direction that costs the user something — they may believe a deed is
notarised when it is not.

## Alternatives considered

**Leave the heading as approved.** Rejected: the annex's word is correct for the case the annex drew,
and the application put two further cases underneath it. Honouring the letter of the design while
misstating the document's status is not honouring the design.

**Add a third section for cancelled and expired.** Rejected for now: it changes the approved *shape* of
the screen rather than one word, adds a section that is empty for almost every user, and lengthens a
list built for FR-DOC-09's search. Worth revisiting if cancellations turn out to be common.

**Move cancelled documents into "In Progress".** Rejected outright: they are not in progress, and the
section exists to tell the user what still needs them.

## Consequences

* One word changes; the two-section structure Annex A-2 approved is unchanged.
* "Finished" covers all three end states truthfully — notarised, expired and cancelled are each
  finished, and none of them is claimed to be complete.
* The status line inside each row still carries the specific outcome, so nothing is lost: SF-07's rule
  that meaning never rides on one channel is unaffected.
* **This needs the Client's confirmation.** If Annex A-2's wording is contractual rather than
  descriptive, the alternative is a third section, and that is a larger change to an approved screen.
