# NotarioPH Mobile — Multiple documents in one notarisation

**Reported from a device:** *"i uploaded two documents and enp already plotted now i tried to sign now it says please check the details you entered? i think we are not supporting multiple documents on our mobile app."*

The diagnosis is in §1. The reporter was right: the mobile session had room for exactly one document, and the message they saw was the app's copy for a 400 shown on a screen with nothing to enter.

**Branch audited:** `notario-mobile` @ `fc0ec5cb7` · **Date:** 2026-10-08
**Baseline test state:** `flutter test` → **3457 passing**, 1 pre-existing failure (`wn242_tablet_width_test`, unrelated — `enp_quote_document_type.dart`). Nothing below is a regression against the existing suite; every open ticket is a gap the suite does not assert.

**Requirements traced:** FR-DOC-01..05, FR-VID-02, FR-SIG-\*, DEL-1, NPR-1/NPR-3, BEN-3, CON-9, SF-07/13/30, NFR-LOC-01, FND-6, FR-GEN-05.

---

## 0. How to use this document

1. Tickets are ordered into waves (§4). Do not start a wave while an earlier wave's blocking ticket is open.
2. Each ticket states **Evidence** (`file:line`), **Why it matters**, **Change**, **Acceptance criteria** and **Tests**. Acceptance criteria are the definition of done — a ticket without a new or changed test is not done.
3. Tickets marked **DECISION** need a product answer before code. State the question, stop, do not assume.
4. Branch discipline: `notario-mobile` takes **logic/domain** pulls from `mobile`/`dev` and keeps its own presentation and l10n. Where a ticket touches presentation, fix it here; do not pull a screen wholesale.
5. ARB edits (`lib/core/l10n/arb/app_en.arb`, `app_en_XA.arb`) must be a **JSON round-trip** (load → mutate → dump), never a regex or `sed` — a regex deletion corrupts the file far from the edit. Regenerate with `flutter gen-l10n`, then `node scripts/mobile/pseudo-localise.mjs`; the catalogue test enforces parity.
6. `MUL-1` and `MUL-4` are **already landed on this branch** — they are recorded here so the rest of the work has the full picture, not as work to repeat.

---

## 1. What actually happened

Three separate faults lined up. Only the third is the one the reporter could see.

### 1.1 The session could reach one document, and it was the wrong one

`GET /appointments/{id}/attachments` returns **every** document linked to the appointment. The backend orders them newest first:

```ts
// apps/backend/src/modules/v1/appointments/appointments.service.ts:2586
.orderBy(desc(appointmentDocuments.createdAt))
```

Mobile read row `[0]` and threw the rest away:

```dart
// apps/mobile/lib/features/session/data/ien_signing_client.dart (before WN-294)
static String? firstFileObjectId(Object? rows) {
  for (final Object? row in rows) {
    final Object? id = row['fileObjectId'];
    if (id is String && id.isNotEmpty) return id;   // ← the newest upload, always
  }
}
```

So the one document a phone could reach was **whichever was uploaded last**. Everything downstream was keyed on that single id — the roster, the attestation, the signing link, `mark-signed`, the sealed PDF, the password — so the other document was not merely hard to find, it was unreachable. There was no control anywhere in the client UI to change it.

Note the asymmetry: the **ENP** has had a document switcher since `enp_session_documents_panel.dart` (`onSelectDocument`). Only the signer could not choose.

### 1.2 The server refused, correctly, on its first precondition

`initiateMeetingSigning` checks plotting before it checks anything about the signer:

```ts
// apps/backend/src/modules/v1/sessions/meeting-signers.service.ts:1941
const qs = await this.prepareMeetingDocumentForLiveSigning(apt.enpUserId, documentId, apt.id)
this.assertMeetingDocumentPlotCompleted(qs)   // → BAD_REQUEST
```

```ts
// meeting-signers.service.ts:3737
if (!qs?.plotCompletedAt) {
  throw new ORPCError("BAD_REQUEST", {
    message: "Signature fields have not been plotted yet. Use Plot Signature Fields first before signing.",
  })
}
```

The QuickSign project — and therefore `plotCompletedAt` — is **per document**, keyed `(appointmentId, documentFileObjectId)` (`loadQuicksignProjectForDocument`, `meeting-signers.service.ts:3749`). The ENP plots the document they opened; the phone pointed at the other one. Every other precondition that can fail is a 400 too: `requireMeetingDoconchainProjectUuid` ("DocOnChain project is required"), and the catch-all at `meeting-signers.service.ts:2050` — `"Could not open signing: ${msg}"`.

**The backend is not the gap.** It is multi-document aware throughout, including the notarial book: `myPending` is emptied until `hasUserCompletedAllDocumentSignatures` **and** `isAllDocumentSigningComplete(..., { requireEveryDocumentRequested: true })` both hold (`meeting-enb-signing.service.ts:1327-1351`). The book opens once, after every document is signed. That is the correct model and mobile can rely on it.

### 1.3 And the app said the wrong thing about it

A 400 with no field marks renders as `shellErrorValidationBodyUnmarked` — **"Please check the details you entered."** — on a screen with no fields. The hazard was already written down and not acted on:

```dart
// apps/mobile/lib/core/shell/network_policy.dart:139
// a refusal like "Could not open signing: <vendor fault>" became "Please check the details
// you entered", and the sentence naming the actual fault was discarded at the boundary
```

The real sentence reaches `adb logcat` on a debug build only (`[qlegal.net] …`), which is no use to a client mid-notarisation.

### 1.4 Where the second document probably came from

Worth knowing, because it decides whether `MUL-2` is a defect or a feature. The booking wizard sends **one appointment document per uploaded file object**, and a multi-page camera capture produces one file object *per page*:

```dart
// apps/mobile/lib/features/request/presentation/screens/request_wizard_route.dart:431
bookingDocumentIds: added.fileObjectIds,   // one entry per captured page
```

```dart
// apps/mobile/lib/features/request/data/request_client.dart:1082
'documents': <Map<String, Object?>>[
  for (final String id in draft.bookingDocumentIds)
    <String, Object?>{'fileObjectId': id, if (title.isNotEmpty) 'displayName': title},
],
```

No server-side combine step exists in this path. So a two-page photographed document books **two appointment documents with the same display name**, each attracting its own QuickSign project, its own plot, its own signature round and its own `feePhp`. See `MUL-2`.

---

## 2. What exists today — the map

| Layer | File | Role |
|---|---|---|
| Attachment read | `apps/mobile/lib/features/session/data/ien_signing_client.dart` | `HttpIenSigningReader.read` → `AppointmentSigning`; `documentsIn` / `firstFileObjectId` |
| Per-document roster | same file, `MeetingDocumentSigners` | signers, `plotCompletedAt`, `notarizedPdfReady`, `documentPassword` |
| Per-document journey | `.../session/domain/signing_journey.dart` | `SigningJourney.from` — pure; one document's stage |
| **Document queue** | `.../session/domain/signing_queue.dart` | **new (`WN-294`)** — all documents + which one to offer |
| Refusal copy | `.../session/domain/signing_refusal.dart` | **new (`WN-294`)** — which approved string a refused signing call gets |
| Session wiring | `.../session/presentation/screens/notarial_session_route.dart` | `_documents`, `_rosters`, `_attestations`, `_syncSelection`, `_selectDocument`, `_documentRows` |
| Document list UI | `.../session/presentation/widgets/session_document_queue.dart` | **new (`WN-294`)** — the dock card, one row per document |
| ENP switcher | `.../session/presentation/widgets/enp_session_documents_panel.dart` | the ENP's own document picker (predates this work) |
| Requests list | `.../documents/presentation/screens/document_list_route.dart` | one row per appointment; opens `firstFileObjectId` only |
| Delivery | `.../delivery/presentation/screens/certified_copy_route.dart` | per `(appointmentId, documentFileId)` records |
| Booking | `.../request/presentation/screens/request_wizard_route.dart`, `.../request/data/request_client.dart` | one document per request; one `documents[]` row per file object |

### Verified working — do not "fix" these

- The backend is multi-document throughout. Every signing route is `(meetingId, documentId)`-scoped and resolves its QuickSign project per document.
- The notarial book entry is correctly appointment-wide and gated on *all* documents being signed by *everyone*. One book signature covering several entries is intended, and `SigningJourney.coversMultipleBookEntries` already says so.
- `mark-signed`, `signers`, `sign-link`, `notarized-pdf` and the attestation routes are all per document and need no change.
- `assertDocumentOnAppointment` answers **404**, not 400 — a document id that is not on the appointment is not the cause of the reported message.

---

## 3. Findings → tickets

| ID | Finding | Severity | Area |
|---|---|---|---|
| **MUL-1** | Session could reach only one document — the newest upload | **Blocker** | Signing · **landed** |
| **MUL-2** | A multi-page camera capture books one appointment document *per page* | **Blocker** (DECISION) | Booking / fees |
| **MUL-3** | The booking wizard offers one document per request; a client needing two must book twice | **High** (DECISION) | Booking |
| **MUL-4** | Every signing 400 rendered as "Please check the details you entered" | **High** | Copy · **landed** |
| **MUL-5** | The Requests list shows one row per appointment and can open only Document 1 | **High** | Requests / delivery |
| **MUL-6** | Delivery hands over one sealed PDF for a multi-document act | **High** | DEL-1 |
| **MUL-7** | Per-document fees are never totalled where the client can see them | **Medium** | Payment |
| **MUL-8** | Every socket event now re-reads 2 routes per document, serially | **Medium** | Performance |
| **MUL-9** | No end-to-end test of a two-document session | **Medium** | Test coverage |
| **MUL-10** | The ENP's in-session panel and the signer's queue are two unrelated lists | **Low** | Consistency |

---

**Title:** [MUL-1] A session carrying several documents can sign all of them

**Epic:** `signing`
**Also touches:** `session` `l10n`
**Severity:** Blocker
**Status:** **LANDED on `notario-mobile`** — recorded for the audit trail, not to be re-done.

**Evidence**
- `apps/mobile/lib/features/session/data/ien_signing_client.dart` — `firstFileObjectId` returned row `[0]` of `/attachments`.
- `apps/backend/src/modules/v1/appointments/appointments.service.ts:2586` — `.orderBy(desc(appointmentDocuments.createdAt))`.
- `apps/mobile/lib/features/session/presentation/screens/notarial_session_route.dart` — a single `_documentFileId` keyed the roster, the attestation, the signing link, `mark-signed`, the sealed-PDF fetch and the password.

**Why it matters**
A client who attaches two documents can sign one of them, and which one is an accident of upload order. When the reachable one is the document the notary has not plotted yet, the server refuses and the session is simply stuck with the notary watching.

**Change (as implemented)**
1. `SigningDocument` + `AppointmentSigning.documents` — the full list, **oldest first** (the route orders newest-first; "Document 1" must be the one the client attached first). `documentsIn` de-duplicates: `/attachments` keys rows on `appointment:file:index`, so one file can appear twice.
2. `SessionSigningQueue` (`signing_queue.dart`) — pure. One `SigningJourney` per document, plus `current`: the document the server will actually accept. Rank order is `signDocument`/`acknowledge` → `unknown` → `awaitingPlot`/`waitingForTurn` → `signBookEntry` → finished. An unplotted document yields to a ready one; an unread roster still outranks a known block (`WN-210`).
3. The route holds `_rosters` and `_attestations` per document and refreshes all of them. `_syncSelection` moves the selection forward when the held document is finished or gone, and never away from a document that still has something outstanding — so a signer who deliberately opened another one keeps it.
4. `SessionDocumentQueueCard` in the dock, above the signing control, **only when there is more than one document**: position, name, per-document state, the current row ringed and filled (two channels, SF-07), other rows tappable. `SessionDocumentRow` asserts the current row carries no `onOpen` — a tap that does nothing is the promise `WN-089` forbids.

**Acceptance criteria**
- [x] A two-document appointment lists both, numbered in upload order.
- [x] Signing is offered for a document whose fields are plotted, in preference to one whose are not.
- [x] Finishing one document moves the session to the next without the signer hunting for it.
- [x] A one-document appointment is visually unchanged — no list, no numbering, no "1 of 1".
- [x] The ENP's own panel selection is not overridden by the queue.

**Tests**
`apps/mobile/test/features/session/wn294_multiple_documents_test.dart` — 18 tests (WN294-T01..T04).

---

**Title:** [MUL-2] Decide whether a multi-page capture is one document or many

**Epic:** `booking`
**Also touches:** `documents` `payment` `backend`
**Severity:** Blocker — **DECISION**

**Evidence**
- `apps/mobile/lib/features/request/presentation/screens/request_wizard_route.dart:431` — `bookingDocumentIds: added.fileObjectIds` (one entry per captured page).
- `apps/mobile/lib/features/request/data/request_client.dart:1082-1088` — one `documents[]` row per id, all sharing one `displayName`.
- `apps/mobile/lib/features/documents/data/document_intake.dart:27` — `fileObjectIds` is a list because a capture session has pages.
- No combine step in this path.

**Why it matters**
A client photographing a two-page deed books **two notarisations**. Each gets its own QuickSign project, its own plot, its own signature round and its own `feePhp` on `appointmentDocuments` — so the client is quoted twice for one instrument, the ENP plots twice, and every party signs twice. This is the most likely origin of the reported two-document appointment, and it is a billing and record-keeping fault, not only a UI one.

**The question (answer before coding)**
Is a multi-page capture **one document** (pages combined into a single PDF before booking) or **many** (what ships today)?

Our recommendation: **one document.** A photographed deed is one instrument; the ENP plots one set of fields on it; the register entry is one act. If that is the answer, the combine belongs on the server — the client must not assemble a PDF it will later be asked to attest to.

**Change (if "one document")**
1. Backend: a route that assembles ordered page file objects into one PDF file object, returning its id (or extend the existing upload so a page set resolves to one stored document). Must preserve order and record the source pages.
2. Mobile: `_finish` sends the page set, receives one id, and `IntakeCompleted.fileObjectIds` becomes a single id — or keeps the list and the wizard sends only the assembled id.
3. Migration/report: identify existing appointments whose `appointmentDocuments` share a `displayName` and a creation second; they are probably split captures. Do not auto-merge signed ones.

**Change (if "many")**
1. The wizard must say so before submission: "This will book 3 documents, each notarised separately" with the fee implication, and name them distinctly (`Deed of Sale — page 1 of 3` is **not** acceptable as a document name on a notarial register).
2. The review step must list all of them.

**Acceptance criteria**
- [ ] The decision is recorded as a deviation record under `docs/governance/decisions/`.
- [ ] A three-page capture produces the agreed number of `appointmentDocuments`, asserted by a test against the submitted body.
- [ ] The fee the client is shown before submitting matches the number of documents booked.

**Tests**
- `request_client` submit-body test: N pages → expected `documents[]` length.
- Wizard widget test: the count and fee implication are on screen before Send.

---

**Title:** [MUL-3] Let a client attach several documents to one request

**Epic:** `booking`
**Also touches:** `documents` `l10n`
**Severity:** High — **DECISION**

**Evidence**
- `apps/mobile/lib/features/request/presentation/screens/request_wizard_route.dart:428` — *"Replaced, not appended. Adding a second document from this step means 'use this one instead' — the screen offers one document."*
- The backend accepts `documents[]` of any length, and the ENP can add more in-session.

**Why it matters**
The reporter had two documents on one appointment, so the need is real. Today the only ways to get there are an unintended split capture (`MUL-2`) or the ENP adding one. A client with a deed and an affidavit for the same appointment must either book twice — two fees, two sessions, two register entries — or ask the notary to do it for them.

**The question**
Should one appointment carry several *distinct* client-chosen documents? If yes: is there a cap, and is the fee per document or per session? (The backend already holds `feePhp` per `appointmentDocuments` row, so per document is the cheaper answer to implement.)

**Change (if yes)**
1. The document step becomes a list: add, rename, remove, reorder, with each document's own type where the client is asked for one.
2. `RequestDraft.bookingDocumentIds` stays a list; `documentId`/`documentTitle` (singular, used for step completion and the review line) need a defined meaning for N documents — probably "the first", with the review step listing all.
3. The review step lists every document with its fee, and a total.
4. Upload limits: `uploadLimitMb` is currently one choice for the request. Decide whether it applies per document or to the set.

**Acceptance criteria**
- [ ] Two distinct documents can be attached, named independently, and both arrive in `documents[]`.
- [ ] The review step shows both, and the fee the client sees is the agreed one.
- [ ] Removing a document before submission removes it from the body.
- [ ] The step's completion rule is defined for zero, one and N documents.

**Tests**
- Draft tests for add/remove/reorder.
- Submit-body test: two documents, two rows, correct names.
- Review-step widget test listing both.

---

**Title:** [MUL-4] A refused signing call stops telling the user to check their typing

**Epic:** `signing`
**Also touches:** `shell` `l10n`
**Severity:** High
**Status:** **LANDED on `notario-mobile`**

**Evidence**
- `apps/mobile/lib/core/shell/failure_copy.dart:120-125` — an unmarked 400 → `shellErrorValidationBodyUnmarked`, "Please check the details you entered."
- `apps/mobile/lib/core/shell/network_policy.dart:139` — the hazard, written down before this was reported.
- `apps/backend/src/modules/v1/sessions/meeting-signers.service.ts:2050, 3006, 3737` — three distinct 400s, none carrying a field.

**Why it matters**
It is the sentence the reporter saw, and it is a false accusation: there is nothing on that screen to check. It also sends the user looking in the wrong place while the notary is waiting on the call.

**Change (as implemented)**
`signingRefusalCopy(l10n, failure)` in `.../session/domain/signing_refusal.dart` — a 400 with **no field marks** gets `vidSignRefusedUnknown` ("We couldn't open your signing link just yet. Your notary is still here — ask them, and they can start it from their side."), which is true of all three refusals. A 400 that *does* name a field keeps the shell's copy, and every other kind is left to the shell untouched. Extracted as a function rather than left inline: it is a decision, and getting it wrong is invisible until somebody is mid-notarisation.

**Still owed (follow-up, not this ticket)**
The backend should carry a **stable code** on these refusals — `plot_incomplete`, `provider_unavailable` — so the app can say "your notary is still placing the signature fields" instead of a generic sentence. FR-GEN-05 forbids showing the server's prose; it does not forbid a code. The same debt is already noted at `notarial_session_route.dart` for the turn refusal.

**Acceptance criteria**
- [x] An unmarked 400 from `initiate-signing` does not produce the validation copy.
- [x] A marked 400 still does.
- [x] Conflict, forbidden, not-found, offline and server failures are unchanged.

**Tests**
`wn294_multiple_documents_test.dart` — WN294-T04, 3 tests.

---

**Title:** [MUL-5] The Requests list opens the right document, not the first one

**Epic:** `documents`
**Also touches:** `delivery` `l10n`
**Severity:** High

**Evidence**
- `apps/mobile/lib/features/documents/presentation/screens/document_list_route.dart:388-430` — reads `AppointmentSigning.documentFileId` (now "Document 1"), fetches that document's roster, and opens either its sealed PDF or the original.
- One row per appointment, with one status and one date.

**Why it matters**
After `MUL-1` a signer can sign both documents in-session, and then the Requests tab still shows one row that opens one of them. A client who signed two instruments can retrieve one. For a notarisation product that is the deliverable missing, not a UI nicety.

**Change**
1. Decide the row model: one row per appointment that expands to its documents, or one row per document. Recommendation: **one row per appointment**, with a document count, expanding to the documents — the appointment is the thing the client booked and remembers, and a flat per-document list would double every row for the common split-capture case until `MUL-2` lands.
2. Reuse `HttpIenSigningReader.documentsIn` rather than adding a second attachment read.
3. Per document: its own status, its own sealed-PDF fetch, its own password. `MeetingDocumentSigners.documentPassword` is already per document.
4. The row's single status becomes a summary ("2 documents · 1 notarised").

**Acceptance criteria**
- [ ] A two-document appointment offers both documents for viewing and download.
- [ ] Each opens the sealed copy when `notarizedPdfReady`, and the original while it is not (`WN-243`).
- [ ] Each sealed document's own password is copied to the clipboard when it is opened (`WN-244`).
- [ ] A one-document appointment is unchanged.

**Tests**
- Route test: two documents → two openable entries, correct ids.
- A sealed and an unsealed document on the same appointment, each opening the right file.

---

**Title:** [MUL-6] Delivery hands over every sealed document in the act

**Epic:** `delivery`
**Also touches:** `documents`
**Severity:** High

**Evidence**
- `apps/mobile/lib/features/delivery/presentation/screens/certified_copy_route.dart:124-130` — per `(appointmentId, documentFileId)`, so the record model is already per document.
- `apps/mobile/lib/features/session/presentation/screens/notarial_session_route.dart` — the in-session completion screen fetches and offers exactly one sealed PDF, the selected document's.
- `apps/mobile/lib/features/delivery/domain/certified_copy.dart:395` — `{appointmentId}:{documentFileId}` is the server's own key.

**Why it matters**
DEL-1 is the client's copy of the instrument. With two documents notarised, the session's completion screen offers one and the client has no route to the other from there.

**Change**
1. The completion screen lists every document whose seal exists, each with view / download / password.
2. `_maybePrefetchNotarizedDocument` prefetches per document, not for the selection.
3. Keep the one-document layout for the one-document case.

**Acceptance criteria**
- [ ] Both sealed documents are reachable from the completion screen.
- [ ] A document still sealing shows as preparing without blocking the one that is ready.
- [ ] A refusal on one document's fetch does not hide the other (`WN-232` gate applies per document).

**Tests**
- Completion-screen test with one sealed and one unsealed document.
- A 403 on one fetch leaves the other offered.

---

**Title:** [MUL-7] The client sees what several documents cost, before and after

**Epic:** `payment`
**Also touches:** `booking` `documents`
**Severity:** Medium
**Depends on:** `MUL-2`, `MUL-3`

**Evidence**
- `apps/backend/src/modules/v1/appointments/appointments.service.ts:2634` — `feePhp` is per `appointmentDocuments` row and already returned by `/attachments`.
- No mobile surface sums it.

**Why it matters**
A split capture or a two-document booking multiplies the fee, and today the client finds out from the quote. The number is already on the wire.

**Change**
Total the per-document fees on the review step, on the quote screen and on the appointment detail, with the per-document breakdown available. Name each document beside its fee.

**Acceptance criteria**
- [ ] The total shown equals the sum of the per-document fees the server returned.
- [ ] A document with no fee yet is shown as pending, not as zero.

**Tests**
Fee-total unit tests including a null fee; review-step widget test.

---

**Title:** [MUL-8] One socket event does not cost two requests per document

**Epic:** `session`
**Severity:** Medium

**Evidence**
- `apps/mobile/lib/features/session/presentation/screens/notarial_session_route.dart` — `_refreshSigning` loops over `_documents`, issuing `signers` + attestation per document, serially, and runs on every `signingChanged` event and after every outcome.

**Why it matters**
Introduced by `MUL-1` with eyes open: the queue cannot decide which document to offer without knowing where the signer stands on all of them. For two or three documents over a session it is a handful of requests. It is still 2N round trips per event on a phone on mobile data, and `awaitProviderSync: true` makes each one reconcile with the signing provider.

**Change (pick one, measure first)**
1. **Best:** ask the backend for a per-appointment roster summary — one call returning every document's signer state and `plotCompletedAt`. The data is one query server-side.
2. Refresh the **selected** document on every event and the others on a longer interval or when the socket names a different document (`signingChanged` may carry a document id — check).
3. Keep serial, but skip documents whose journey is terminal (`complete`, `declined`, `notAssigned`) — they cannot change.

Option 3 is a safe stop-gap and small.

**Acceptance criteria**
- [ ] A `signingChanged` burst does not produce 2N requests per event.
- [ ] A document whose state changes is still picked up within one refresh.
- [ ] `awaitProviderSync` is still used exactly once, after a signing view closes.

**Tests**
Counting fake client: N events → bounded request count; a terminal document is not re-read.

---

**Title:** [MUL-9] A two-document session is covered end to end

**Epic:** `test-coverage`
**Severity:** Medium

**Evidence**
`wn294_multiple_documents_test.dart` covers the reader, the queue and the card. Nothing drives the route through signing two documents in sequence.

**Why it matters**
The selection logic lives in the route (`_syncSelection`, `_selectDocument`, `_documentRows`) and is only exercised through its pure parts. The transition that matters — document 1 signed, the session moves to document 2, the book opens after both — is asserted nowhere.

**Change**
A route-level test with a fake signing client: two documents, both plotted; sign document 1; assert the selection advances, the card marks it signed, the signing control is offered for document 2; sign it; assert the book entry is offered once and names both entries.

**Acceptance criteria**
- [ ] The advance after signing is asserted, not inferred.
- [ ] The book entry is offered once for two documents, not twice.
- [ ] A document whose roster read fails does not blank the other's state.

**Tests**
`test/features/session/mul9_two_document_session_test.dart`.

---

**Title:** [MUL-10] The ENP's document panel and the signer's queue agree

**Epic:** `session`
**Severity:** Low

**Evidence**
- `apps/mobile/lib/features/session/presentation/widgets/enp_session_documents_panel.dart` — the ENP's own list, reading `EnpSessionDocuments` and its own roster shape (`roster['plotCompletedAt']`).
- `.../widgets/session_document_queue.dart` — the signer's list, from `SessionSigningQueue`.

**Why it matters**
Two lists of the same documents, built from two reads, with two notions of state, in one screen. `_manageDocuments` already has to drop `_rosters`/`_attestations` entries to stop the queue drawing a state the ENP's panel has moved past — a seam that will rot.

**Change**
Have the ENP panel's selection flow through `_selectDocument`, and its rows read `SessionSigningQueue` where the state is the same question. Keep the ENP-only actions (plot link, fee, delete) where they are.

**Acceptance criteria**
- [ ] One source of per-document signer state in the session.
- [ ] The ENP's selection still survives a refresh.
- [ ] No behaviour change for the client.

**Tests**
ENP panel test: selecting a document moves the queue's current entry; a refresh does not move it back.

---

## 4. Waves

**Wave 1 — decide (blocks real work)**
- `MUL-2` (DECISION): is a multi-page capture one document or many?
- `MUL-3` (DECISION): may a client attach several distinct documents?

Both are product answers. `MUL-2` especially: if the answer is "one document", a good deal of `MUL-5`/`MUL-7` shrinks, because the common two-document appointment stops existing.

**Wave 2 — the client gets their documents** (independent of Wave 1)
- `MUL-5` Requests list opens every document.
- `MUL-6` Delivery hands over every sealed document.

**Wave 3 — the consequences of Wave 1**
- `MUL-2` or `MUL-3` implementation.
- `MUL-7` fees.

**Wave 4 — tidy and harden**
- `MUL-8` request cost.
- `MUL-9` end-to-end coverage.
- `MUL-10` one list.

**Already landed:** `MUL-1`, `MUL-4`.

---

## 5. One thing to ask the backend team

Every signing refusal is a `BAD_REQUEST` with prose. FR-GEN-05 forbids showing a provider's sentence to a user, so the app can only answer with approved copy — and with no stable code on the refusal, every one of the three gets the same sentence. A code per precondition (`plot_incomplete`, `provider_unavailable`, `enp_profile_incomplete`) would let the app say *"your notary is still placing the signature fields — they'll tell you when it's ready"*, which is both true and actionable. It is a one-field change on the server and removes a class of dead ends on the phone.
