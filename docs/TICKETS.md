# E-Notarization Platform — Tickets (Checklist Oct 31, 2026)

Source: *checklist oct 31, 2026* → **Change Checklist** tab. Read with **PRD.md** (constraints, Definition of Ready/Done) and **DOMAIN-MODEL.md** (names, lifecycle, guards).
Stack: your current stack. Route, table and component names below are illustrative; map them to the existing ones.
Actors: ENP and client are fixed roles. Gated actions enforce the guards in DOMAIN-MODEL §6.

---

## 1. Epic map

| Epic key | Label | Checklist source | Note |
|---|---|---|---|
| `notarial-book` (NB) | Notarial Book & SC Export | J1, J3, J4, J5, J7, H3, I3 | Critical. One `bookEntryBuilder` owns all book output. |
| `fees-edst` (FE) | Fees, EDST & Waivers | B3, B4, B5 | Owns fee fields and `formatNotarialFee()`. |
| `reasons-remarks` (RR) | Mandatory Reasons & ENP Remarks | E1, F1–F5 | Shared reason capability, born in RR-1 and reused everywhere. |
| `quote-flow` (QF) | Quote / Request Flow | A2, A3 | Uses RR-1's transition service. |
| `session-flow` (SE) | IEN Session, Guidance & Meeting Link | C1–C5, D1 | Owns the status → next-step guidance map. |
| `doc-processing` (DP) | Document Processing & Doc on Chain | D2, D3, M2 | Delays are never errors. |
| `upload-flow` (UP) | Upload Document Flow | G1, G4, G5 | Includes the G4 follow-ups (QUA-236, QUA-239). |
| `multi-doc-mode` (MD) | Multiple Documents & REN/IEN/Hybrid | H2, I2 | Book-side effects live in NB-7 and NB-8. |
| `workspaces` (AT) | Appointments vs Transactions | K1, K2, K3 | Same request entity, two workspaces. |
| `notifications` (NT) | Notification Settings | L1, L2, L3 | All sends go through `notify()`. |

---

## 2. Build order

**Release 1 — compliant book and an unambiguous core flow**
1. **NB-1** — Render the book export in the SC template layout *(book walking skeleton)*
2. **NB-2** — Populate every SC template column for each entry
3. **NB-3** — Print principal address and actual evidence of identity (QUA-245)
4. **NB-4** — Auto-fill purpose of request in the book
5. **NB-5** — Number book entries, pages and certificates sequentially
6. **FE-1** — Exclude the platform fee from the notarial act fee
7. **FE-2** — Show PHP 30 EDST on the notarial certificate
8. **RR-1** — Decline a request with a mandatory reason *(first slice of the shared reason capability)*
9. **RR-2** — Prompt for remarks when a document is not notarized
10. **QF-1** — Let the client deny only after a quote is sent
11. **SE-1** — Require View Details before starting an IEN session
12. **DP-1** — Spike: find Doc on Chain's readiness signal
13. **DP-2** — Show a processing state while a notarized document publishes
14. **SE-2** — Fix the "meeting link not active for the current time window" error

**Release 2 — complete the high-priority workflow**

15. **RR-3** — Approve a request with a mandatory reason
16. **RR-4** — Void a notarized entry with a mandatory reason
17. **RR-5** — Cancel an appointment with a mandatory reason
18. **RR-6** — Enforce mandatory reasons on every terminal action
19. **NB-6** — Show each status with its remarks in the book
20. **UP-1** — Ask single or multiple parties first on upload
21. **UP-2** — Keep spaces in multi-party full names (QUA-236)
22. **UP-3** — Ship the two-step upload for principals (QUA-239)
23. **MD-1** — Resolve and show the mode per participant on hybrid documents
24. **NB-7** — Create one book entry per document in multi-document requests
25. **NB-8** — Print the notarization mode per entry
26. **AT-1** — Show all notarization work in ENP Appointments
27. **AT-2** — Keep Transactions client-only
28. **AT-3** — Route notifications and redirects to the correct module
29. **SE-3** — Show the ENP the next action at every step
30. **SE-4** — Show the client the next action at every step
31. **SE-5** — Reflect ENP actions on the client view in real time
32. **DP-3** — Notify the client when the notarized document is ready

**Release 3 — medium/low priority depth**

33. **FE-3** — Require a waiver reason on zero-fee acts
34. **QF-2** — Cut unnecessary clicks between quote and notary action
35. **UP-4** — Add "Unsigned" as a per-party signing status
36. **MD-2** — Label and classify each document after upload
37. **SE-6** — Tell the client to check QChat for the session link
38. **NT-1** — Let the ENP turn off post-notarization notifications
39. **NT-2** — Let the ENP stop emailing the notarized copy to themselves
40. **NT-3** — Keep new-request and payment notifications always on
41. **SE-7** — Spike: evaluate a single shared ENP/client session page

---

## 3. Checklist traceability (all 52 rows)

| Row | Status in sheet | Ticket(s) |
|---|---|---|
| A1 | Completed | — (QUA-203, done) |
| A2 | In Progress | QF-1 |
| A3 | In Progress | QF-2 |
| B1 | Completed | — |
| B2 | Completed | — (QUA-204, done) |
| B3 | In Progress | FE-2 |
| B4 | In Progress | FE-1 |
| B5 | In Progress | FE-3 |
| C1 | Not Started | SE-1 |
| C2 | Not Started | SE-3, SE-4 |
| C3 | In Progress | SE-5 |
| C4 | Not Started | SE-6 |
| C5 | In Progress | SE-7 (spike) |
| D1 | In Progress | SE-2 |
| D2 | Not Started | DP-2, DP-3 |
| D3 | In Progress | DP-2 |
| E1 | In Progress | RR-2 |
| E2 | Completed | — (QUA-199, done) |
| F1 | Not Started | RR-1 |
| F2 | Not Started | RR-3 |
| F3 | Not Started | RR-4 |
| F4 | Not Started | RR-5 |
| F5 | Not Started | RR-6 |
| G1 | In Progress | UP-1 |
| G2 | Completed | — (QUA-206, done) |
| G3 | Completed | — (QUA-206, done) |
| G4 | In Progress (QA failed) | UP-2, UP-3 |
| G5 | Not Started | UP-4 |
| G6 | Completed | — |
| G7 | Completed | — (QUA-205, done) |
| H1 | Completed | — (QUA-227, done) |
| H2 | Not Started | MD-2 |
| H3 | Not Started | NB-7 |
| I1 | Completed | — |
| I2 | Not Started | MD-1 |
| I3 | Not Started | NB-8 |
| J1 | Not Started (Critical) | NB-1, NB-2 |
| J2 | Completed | — |
| J3 | Completed **but failed live QA** | NB-3 (QUA-245) |
| J4 | In Progress | NB-4 |
| J5 | Not Started | NB-5 |
| J6 | Completed | — |
| J7 | In Progress | NB-6 |
| K1 | Not Started | AT-1 |
| K2 | Not Started | AT-2 |
| K3 | In Progress | AT-3 |
| L1 | Not Started | NT-1 |
| L2 | Not Started | NT-2 |
| L3 | Not Started | NT-3 |
| L4 | Completed | — |
| M1 | Completed | — |
| M2 | Not Started | DP-1 (spike) |

---

## 4. Full tickets

### Epic: `notarial-book`

---

**Title:** [NB-1] Render the book export in the SC template layout
**Epic:** `notarial-book`
**Problem / context:** Checklist J1 (Critical): the book export must match the Supreme Court format. This is the book's walking skeleton. It proves one builder and one template layout end to end on a single completed, single-document entry, before every column is populated (NB-2). PRD › Key constraints.
**User story:** As an ENP, I want my notarial book export laid out exactly like the Supreme Court template so that the book I keep and submit is in the required format.
**Acceptance criteria:**
- *Given* a notarized single-document request, *when* the ENP exports the book as PDF, *then* page size, orientation, header block, column order and column headings match the attached SC template exactly.
- *Given* the export, *when* it is compared side by side with the template, *then* every template column is present in order. Columns not yet sourced (NB-2) show the template's placeholder; none are dropped.
- *Given* an ENP, *when* they export, *then* only entries where `book_entry.enp_id` is theirs are included.
- *Given* a user who is not an ENP, or a request for another ENP's book, *when* the export is called, *then* it returns 403, no file is produced, and the denial is recorded.
- *Given* a layout fix has shipped, *when* the ENP re-downloads an older period, *then* the new layout applies (J6 behaviour preserved).

**In scope:**
- A column-mapping doc committed to the repo: template column → source field → sourced/pending.
- A single `bookEntryBuilder` that produces `BookEntryView` objects.
- The PDF renderer switched to the template layout.
- The `isEnp` guard and ENP filter on the export.

**Out of scope:**
- Populating all columns, and CSV alignment (NB-2)
- Address and identity (NB-3)
- Purpose (NB-4)
- Numbering (NB-5)
- Status remarks (NB-6)
- Per-document entries (NB-7)
- Mode (NB-8)

**Technical notes:**
- **Definition of Ready:** the client's SC template file must be attached to this ticket. It is the acceptance reference.
- The existing export route (e.g. `GET /enp/book/export?format=pdf`) keeps its URL.
- The builder reads `request`, `document`, `party` and `quote`, and outputs view-models. The renderer is a pure function of those view-models, so NB-2 to NB-8 extend the builder only.
- The builder is the sole assembler of book output (DOMAIN-MODEL §5). Guard: `isEnp`.
- **Risky flow — Book entry build & numbering:**
  1. A document reaches a recordable outcome.
  2. In the same transaction: lock `book_sequence(enp_id, series_year)`, assign entry, page and book numbers, and insert `book_entry`.
  3. On export, `bookEntryBuilder` reads entries plus source data, producing view-models and a `missing[]` list per entry.
  4. The template renderer outputs the PDF and CSV.
  5. A re-export repeats steps 3–4 only; numbers never change.
  - **Failure branch:** if source data is missing, render the placeholder and list the entry in the pre-export check, never blank. If the numbering transaction fails, the outcome transaction rolls back too, so there is never an outcome without an entry.
  - *Why risky:* this is a legal record, numbering is concurrency-sensitive, and many epics feed one output.

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated · export checked against the SC template by the product owner.
**Dependencies:** none.

---

**Title:** [NB-2] Populate every SC template column for each entry
**Epic:** `notarial-book`
**Problem / context:** Checklist J1 + J2 (no field blank in one place and filled in another). Uses NB-1's mapping to fill every sourced column identically in PDF and CSV.
**User story:** As an ENP, I want every column of my book filled from the request's data so that no entry is blank or inconsistent between the PDF, the CSV and the screen.
**Acceptance criteria:**
- *Given* a notarized entry, *when* it is exported, *then* every column marked "sourced" in the mapping shows the same value in the PDF, the CSV and the on-screen book.
- *Given* a source value is missing for an entry, *when* the ENP starts an export, *then* a pre-export check lists each affected entry and field. The file shows the template placeholder (e.g. "on file") for that field, never an empty cell.
- *Given* fee columns, *when* they render, *then* they use `formatNotarialFee()` output (e.g. "PHP 0.00 + PHP 30.00 EDST", as in QUA-204).
- *Given* the CSV export, *when* it is opened, *then* column headings and order match the template and the PDF.

**In scope:**
- Wiring all mapped columns in the builder.
- The pre-export check, shown in the export dialog.
- CSV column order and headings aligned to the template.

**Out of scope:**
- Address and identity values (NB-3)
- Purpose auto-fill (NB-4)
- Numbering (NB-5)
- Status remarks (NB-6)
- Per-document split (NB-7)
- Mode (NB-8)
- Fee schema changes (FE-1)

**Technical notes:**
- Extend `bookEntryBuilder` only. Each column has one source rule.
- The builder returns `missing[]` per entry, and the export dialog renders it.
- Unit test per column: builder output = PDF cell = CSV cell.
- Risky flow: *Book entry build & numbering* (see NB-1). Guard: `isEnp` (reused).

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated · mapping doc shows every column "sourced" or deliberately "placeholder".
**Dependencies:** NB-1.

---

**Title:** [NB-3] Print principal address and actual evidence of identity in the book (QUA-245)
**Epic:** `notarial-book`
**Problem / context:** Checklist J3 is marked Completed (QUA-232, BUG-023), but it failed live QA on Nov 1: the book export is missing the principal's address and actual ID. Follow-up QUA-245 is in the Backlog. **Pick up QUA-245; do not create a duplicate.**
**User story:** As an ENP, I want each principal's address and actual competent evidence of identity printed in the book so that every entry meets the required format.
**Acceptance criteria:**
- *Given* a principal whose address and ID were captured, *when* the book is exported, *then* the address and ID type, number and issue details (if captured) print in the template's columns.
- *Given* an ID recorded as "on file" with no details, *when* exported, *then* "Evidence of identity on file" prints identically in the PDF, the CSV and the screen.
- *Given* a multi-party document, *when* exported, *then* each principal's own address and ID print against that principal.
- *Given* the QUA-232 live-QA case, *when* it is replayed on staging, *then* it passes.

**In scope:**
- Mapping `party.address`, `id_type`, `id_number` and `id_issued` into the builder.
- A consistent fallback text.

**Out of scope:**
- New identity capture fields (the existing fields are used).
- Splitting multi-document entries (NB-7).

**Technical notes:**
- Builder only. Link QUA-245 and QUA-232 in the PR, and update J3 in the checklist after live QA.
- Risky flow: *Book entry build & numbering* (NB-1).

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated · QUA-245 passes live QA.
**Dependencies:** NB-2.

---

**Title:** [NB-4] Auto-fill purpose of request in the book
**Epic:** `notarial-book`
**Problem / context:** Checklist J4 (In Progress, 50%): the purpose of the request was blank in the book and should be filled automatically. Finish the remaining work on the existing branch.
**User story:** As an ENP, I want the purpose of each request filled into the book automatically so that I don't retype it and the column is never blank.
**Acceptance criteria:**
- *Given* a request with `request.purpose` set, *when* its entry is built, *then* the purpose column shows that value.
- *Given* no purpose but a document type (`document.doc_type`), *when* the entry is built, *then* the document type is used and the entry appears in the pre-export check as "purpose derived".
- *Given* the ENP edits the purpose in View Details, *when* the book is exported, *then* the edited value prints.
- *Given* neither a purpose nor a document type, *when* the ENP exports, *then* the pre-export check lists the entry and the cell shows the template placeholder.

**In scope:**
- The purpose source rule (purpose → document type → flagged).
- A purpose field in View Details, editable by the ENP.

**Out of scope:**
- The document type/tag UI (MD-2).
- Changing the client upload form.

**Technical notes:**
- `request.purpose`; builder rule in `bookEntryBuilder`.
- The View Details edit is guarded by `isAssignedEnp`.
- Risky flow: *Book entry build & numbering* (NB-1).

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** NB-2.

---

**Title:** [NB-5] Number book entries, pages and certificates sequentially
**Epic:** `notarial-book`
**Problem / context:** Checklist J5: the page count did not match the document count, and the numbering of pages and certificates was inconsistent. Numbers must be sequential, assigned once, and never reused (PRD › Key constraints).
**User story:** As an ENP, I want entry, page and certificate numbers to be sequential and to match between the book and each certificate so that my book is accurate and auditable.
**Acceptance criteria:**
- *Given* two acts by the same ENP completing at the same moment, *when* their entries are created, *then* they receive distinct, consecutive entry numbers with no duplicates and no gaps.
- *Given* N entries, *when* the book is exported, *then* page numbers follow the template's entries-per-page rule and the page count matches.
- *Given* an entry and its certificate, *when* both are viewed, *then* the Doc No., Page No., Book No. and Series printed on the certificate equal the book entry's numbers.
- *Given* any re-export or a void, *when* the book is downloaded again, *then* no existing number changes.
- *Given* a new series year (Asia/Manila), *when* the first entry of the year is created, *then* numbering follows the template's series rule.

**In scope:**
- A `book_sequence` per (enp_id, series_year).
- Number assignment inside the entry-creation transaction.
- The certificate reading numbers from its entry.
- A one-off audit script that reports discrepancies in existing numbers. It does **not** renumber issued certificates without the ENP's sign-off.

**Out of scope:**
- Per-document entries (NB-7 — numbering here is already per entry).
- Status remarks (NB-6).

**Technical notes:**
- Use a row lock (or a DB sequence) on `book_sequence`. Numbers are immutable columns on `book_entry`; `certificate` joins to them.
- Concurrency test with parallel completions.
- Risky flow: *Book entry build & numbering* (NB-1), step 2 and its failure branch.

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated · audit script output reviewed with the product owner.
**Dependencies:** NB-1.

---

**Title:** [NB-6] Show each status with its remarks in the book
**Epic:** `notarial-book` · **Also touches:** `reasons-remarks`
**Problem / context:** Checklist J7 (In Progress): the book must reflect completed, cancelled, void and declined entries, each with the correct remarks. It consumes the reasons recorded by the RR tickets.
**User story:** As an ENP, I want every outcome recorded in my book with its remarks so that the book reflects what actually happened to each document.
**Acceptance criteria:**
- *Given* a notarized document, *when* exported, *then* ENP remarks show "Completed" (E2 behaviour unchanged).
- *Given* a declined, cancelled or void outcome, *when* exported, *then* the entry shows the status label and the reason from `request_action` (RR-1, RR-5, RR-4).
- *Given* a not-notarized document, *when* exported, *then* ENP remarks show the ENP's remarks (RR-2).
- *Given* a notarized entry that is later voided, *when* exported, *then* the same entry keeps its number and position, and shows "Void — reason".
- *Given* a legacy terminal entry with no reason, *when* exported, *then* it shows "Reason not recorded (legacy)" (RR-6), never blank.

**In scope:**
- The status → remarks mapping in the builder (DOMAIN-MODEL §4.4).
- Entry creation for declined, cancelled and not-notarized outcomes.

**Out of scope:**
- Capturing reasons (RR-1 to RR-6).
- Waiver remarks (FE-3).

**Technical notes:**
- The builder reads the latest `request_action` per document/request.
- Entry creation is hooked after commit in `transitionRequest` (RR-1).
- Risky flow: *Book entry build & numbering* (NB-1).

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** NB-2, RR-1, RR-2, RR-4, RR-5, RR-6.

---

**Title:** [NB-7] Create one book entry per document in multi-document requests
**Epic:** `notarial-book` · **Also touches:** `fees-edst`, `multi-doc-mode`
**Problem / context:** Checklist H3: the book must stay accurate when multiple documents are uploaded, with no lumping together. The app already models per-document entries (H1, QUA-227); the book must follow.
**User story:** As an ENP, I want each document in a multi-document request to get its own book entry so that every instrument is recorded separately and correctly.
**Acceptance criteria:**
- *Given* a request with three notarized documents, *when* exported, *then* three entries appear, each with its own number, document title and type, parties and identity.
- *Given* one document notarized and another not notarized in the same request, *when* exported, *then* each entry shows its own status and remarks.
- *Given* per-document fee lines on the quote, *when* exported, *then* each entry shows its own notarial act fee plus PHP 30.00 EDST.
- *Given* a single-document request, *when* exported, *then* the output is unchanged from before this ticket.

**In scope:**
- The builder iterating documents.
- Parties scoped per document.
- Entries keyed by (document_id, act).
- `quote_fee_line` (per-document fee), if quotes are request-level today. FE owns the schema; add it with FE review.

**Out of scope:**
- Mode per entry (NB-8)
- Document tagging (MD-2)
- Quote UI redesign

**Technical notes:**
- One `book_entry` per document. Numbering from NB-5 runs per entry.
- If fee lines are added, `formatNotarialFee()` takes the document's line.
- Risky flow: *Book entry build & numbering* (NB-1).

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** NB-5, NB-6.

---

**Title:** [NB-8] Print the notarization mode per entry
**Epic:** `notarial-book` · **Also touches:** `multi-doc-mode`
**Problem / context:** Checklist I3: the book must reflect the correct mode per document in the ENB export. Per-document and per-signer mode already exists (I1, done).
**User story:** As an ENP, I want each book entry to show the mode used — IEN, REN, or hybrid with each participant's mode — so that the book states how each act was performed.
**Acceptance criteria:**
- *Given* a document where every participant used IEN, *when* exported, *then* the mode column shows IEN. Likewise for REN.
- *Given* a hybrid document, *when* exported, *then* the entry shows "Hybrid" with each participant's mode (e.g. "Hybrid — P1: IEN, P2: REN"), placed as the template prescribes.
- *Given* a mode that changed after upload, *when* exported, *then* the mode printed is the `document.resolved_mode` snapshot taken at session completion.

**In scope:**
- A builder rule reading `document.resolved_mode` and `party.mode`.

**Out of scope:**
- Resolving and validating modes (MD-1).

**Technical notes:**
- Read-only over MD-1's snapshot.
- Risky flow: *Book entry build & numbering* (NB-1).

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** NB-7, MD-1.

### Epic: `fees-edst`

---

**Title:** [FE-1] Exclude the platform fee from the notarial act fee in the book
**Epic:** `fees-edst` · **Also touches:** `notarial-book`
**Problem / context:** Checklist B4 (In Progress): do not include the platform fee in the notarial act fee. The book captures the notarial act fee only (PRD › Key constraints).
**User story:** As an ENP, I want the book and certificate to show only the notarial act fee so that my official record is not inflated by platform charges.
**Acceptance criteria:**
- *Given* a quote with a PHP 500 notarial fee and a PHP 50 platform fee, *when* the entry is exported, *then* the fee column shows "PHP 500.00 + PHP 30.00 EDST", with no platform fee.
- *Given* the same quote, *when* the client views their receipt or credits consumption, *then* the platform fee still appears there.
- *Given* a legacy entry with a stored fee breakdown, *when* exported, *then* the notarial fee is taken from the breakdown. *Given* no breakdown exists, *then* the entry is listed in the pre-export check.
- *Given* the certificate for the same act, *when* rendered, *then* it also excludes the platform fee.

**In scope:**
- Distinct `quote.notarial_fee` and `quote.platform_fee` used by `formatNotarialFee()`.
- Handling of legacy entries.

**Out of scope:**
- EDST on the certificate (FE-2)
- Waiver remarks (FE-3)
- Client-side pricing changes

**Technical notes:**
- FE owns the fee fields and the formatter (DOMAIN-MODEL §5). NB renders only through the formatter.
- Risky flow: *Book entry build & numbering* (NB-1), for the failure branch on missing data.

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** NB-2.

---

**Title:** [FE-2] Show PHP 30 EDST on the notarial certificate
**Epic:** `fees-edst`
**Problem / context:** Checklist B3 (In Progress): the PHP 30 EDST must appear on the notarial certificate. The book already prints it (B2, QUA-204); the certificate must match.
**User story:** As an ENP, I want the certificate to show the notarial fee and the PHP 30.00 EDST so that it matches the book exactly.
**Acceptance criteria:**
- *Given* a PHP 500 notarial fee, *when* the certificate is generated, *then* it shows "PHP 500.00 + PHP 30.00 EDST".
- *Given* a waived fee, *when* the certificate is generated, *then* it shows "PHP 0.00 + PHP 30.00 EDST".
- *Given* a certificate and its book entry, *when* compared, *then* the fee text is identical because both use `formatNotarialFee()`.
- *Given* a previously issued certificate, *when* re-downloaded after release, *then* it shows the corrected fee text.

**In scope:**
- The certificate template uses the shared formatter.

**Out of scope:**
- Waiver reasons (FE-3)
- Certificate numbering (NB-5)

**Technical notes:**
- Reuse QUA-204's formatter; move it into the shared `formatNotarialFee()` if it is book-local today.
- Certificate generation route unchanged.

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** FE-1.

---

**Title:** [FE-3] Require a waiver reason on zero-fee notarial acts
**Epic:** `fees-edst` · **Also touches:** `notarial-book`, `reasons-remarks`
**Problem / context:** Checklist B5 (In Progress, partial): QUA-204 already shows zero fees with EDST. The remarks for pro bono, retainer, relative and waived cases are not yet implemented.
**User story:** As an ENP, I want to choose why a fee is waived when I set it to zero so that zero-fee entries in my book carry the correct remark.
**Acceptance criteria:**
- *Given* the ENP sets the notarial fee to PHP 0 (on the quote or in View Details), *when* saving, *then* a waiver reason is required: Pro bono, Retainer, Relative, or Waived (other, with remarks).
- *Given* no waiver reason, *when* saving a zero fee, *then* the save is blocked in the UI and the API returns 422.
- *Given* a saved waiver reason, *when* the book is exported, *then* the entry shows the waiver remark beside "PHP 0.00 + PHP 30.00 EDST".
- *Given* a fee above zero, *when* saving, *then* no waiver reason is requested and any earlier one is cleared.
- *Given* a user other than the assigned ENP, *when* they set a waiver, *then* the request is denied (403) and recorded.

**In scope:**
- `quote.waiver_reason` and `waiver_remarks`.
- The reason picker.
- Builder output for the waiver remark.
- Legacy zero-fee entries without a reason are listed in the pre-export check.

**Out of scope:**
- Terminal-action reasons (RR-*)
- Fee calculation changes

**Technical notes:**
- Reuse `ReasonModal` / the picker component from RR-1 with a waiver code list.
- Guard: `isAssignedEnp`. The builder renders the remark.

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** FE-2, RR-1.

---

### Epic: `reasons-remarks`

---

**Title:** [RR-1] Decline a request with a mandatory reason
**Epic:** `reasons-remarks`
**Problem / context:** Checklist F1: the ENP must give a reason when declining a request. This is the **first slice of the shared reason capability** (F1–F5, E1). It builds `request_action`, the `ReasonModal`, and the single `transitionRequest` service that RR-2 to RR-6, QF and SE reuse.
**User story:** As an ENP, I want to give a reason when I decline a request so that the client knows why and the book records it.
**Acceptance criteria:**
- *Given* a submitted, quoted or accepted request assigned to me, *when* I decline with a reason, *then* the status becomes `declined`, a `request_action` row is stored (action, reason_code, remarks, actor, timestamp), and the client sees the reason.
- *Given* a blank reason, *when* I submit the decline, *then* it is blocked in the UI, the API returns 422, and the status is unchanged.
- *Given* I am not the assigned ENP, *when* the decline API is called, *then* it returns 403, nothing changes, and the denial is recorded.
- *Given* the client accepts the quote at the same moment, *when* both actions submit, *then* exactly one succeeds and the other receives 409 with the refreshed state.

**In scope:**
- The `request_action` table (insert-only).
- `transitionRequest(request, action, {reason_code, remarks})` with an allowed-transition table and version check.
- A reusable `ReasonModal` (preset codes + remarks).
- The Decline action wired to all of the above.

**Out of scope:**
- Not-notarized remarks (RR-2)
- Approve (RR-3), void (RR-4) and cancel (RR-5)
- Server-wide enforcement and legacy handling (RR-6)
- Book remarks (NB-6)

**Technical notes:**
- `POST /requests/{id}/decline {reason_code, remarks}`. Guard: `isAssignedEnp`.
- Illustrative decline presets: incomplete documents, invalid ID, outside scope, other (remarks required).
- **Risky flow — Transition with mandatory reason:**
  1. Guard (role + ownership).
  2. Check the transition is allowed in `requestLifecycle`.
  3. Validate the reason.
  4. In one DB transaction with a version check, update `request.status` / `document.outcome` and insert `request_action`.
  5. After commit, emit the realtime event (SE-5), the notification (`notify()`), and create or update the book entry (NB-6).
  - **Failure branch:** a missing reason returns 422 with no write. A stale version returns 409 and the client refetches. If a post-commit emit fails, it is retried by the job runner and the state is not rolled back.
  - *Why risky:* it is shared by every terminal action, concurrent ENP/client actions are possible, and the book depends on it.

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** none.

---

**Title:** [RR-2] Prompt for remarks when a document is not notarized
**Epic:** `reasons-remarks`
**Problem / context:** Checklist E1 (In Progress): if a document is not notarized, a popup should ask the ENP to explain why. The auto-"Completed" remark for notarized documents (E2) is already done.
**User story:** As an ENP, I want to be prompted for remarks when I end a session without notarizing a document so that the outcome is explained and recorded.
**Acceptance criteria:**
- *Given* a document in session, *when* the ENP marks it "Not notarized", *then* a popup requires remarks, and saving sets `document.outcome = not_notarized` and stores a `request_action` with `document_id`.
- *Given* the popup is open, *when* the ENP cancels it, *then* the document's state is unchanged.
- *Given* blank remarks, *when* saving, *then* it is blocked in the UI and the API returns 422.
- *Given* a multi-document request, *when* one document is marked not notarized, *then* only that document's outcome changes.
- *Given* a user other than the assigned ENP, *when* the action is called, *then* it returns 403 and the denial is recorded.

**In scope:**
- The not-notarized action per document, using `ReasonModal` in remarks mode.
- The request moves to a terminal state when all its documents have an outcome.

**Out of scope:**
- Book rendering (NB-6)
- Changes to the notarized auto-remark

**Technical notes:**
- `POST /documents/{id}/not-notarized {remarks}` through `transitionRequest`. Guard: `isAssignedEnp`.
- Risky flow: *Transition with mandatory reason* (RR-1).

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** RR-1.

---

**Title:** [RR-3] Approve a request with a mandatory reason
**Epic:** `reasons-remarks` · **Also touches:** `quote-flow`
**Problem / context:** Checklist F2: the ENP must give a reason when approving, e.g. record on file or payment accepted. ENP approval is final (A1, done), so approval moves the request straight to session readiness.
**User story:** As an ENP, I want to record why I'm approving a request so that the basis for proceeding is on record.
**Acceptance criteria:**
- *Given* an accepted request assigned to me, *when* I approve with a reason (Payment accepted, Record on file, or Other with remarks), *then* the status becomes `approved`, `request_action` is stored, and the client is told the session is next. There is no client "Accept Notary" step.
- *Given* a blank reason, *when* approving, *then* it is blocked in the UI and the API returns 422.
- *Given* a request not in `accepted`, *when* the approve API is called, *then* it returns 409 and nothing changes.
- *Given* a user other than the assigned ENP, *when* the API is called, *then* it returns 403 and the denial is recorded.

**In scope:**
- The approve action through `transitionRequest`.
- Approve presets.

**Out of scope:**
- Reducing clicks around approval (QF-2)
- Next-step guidance text (SE-3, SE-4)

**Technical notes:**
- `POST /requests/{id}/approve {reason_code, remarks}`. Guard: `isAssignedEnp`.
- Verify the assumed lifecycle order (DOMAIN-MODEL §4.1) against the current flow before building.
- Risky flow: *Transition with mandatory reason* (RR-1).

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** RR-1.

---

**Title:** [RR-4] Void a notarized entry with a mandatory reason
**Epic:** `reasons-remarks` · **Also touches:** `notarial-book`
**Problem / context:** Checklist F3: the ENP must give a reason for a void. Voiding changes a legal record, so it needs a confirmation step, and the entry keeps its number (NB-5).
**User story:** As an ENP, I want to void a notarized entry only with a stated reason so that the book shows why it was voided.
**Acceptance criteria:**
- *Given* a notarized document of mine, *when* I choose Void, enter a reason and confirm the irreversible-action dialog, *then* the outcome becomes `void` and `request_action` is stored.
- *Given* a blank reason, *when* voiding, *then* it is blocked in the UI and the API returns 422.
- *Given* a document that is not notarized, *when* void is called, *then* it returns 409 and nothing changes.
- *Given* a user other than the assigned ENP, *when* void is called, *then* it returns 403 and the denial is recorded.
- *Given* the void succeeds, *when* the book is exported, *then* the entry keeps its number and shows "Void — reason" (rendered by NB-6).

**In scope:**
- The void action through `transitionRequest`.
- The confirmation dialog.
- Updating the book entry's `status_snapshot`.

**Out of scope:**
- Reversing a void.
- The book layout (NB-6).

**Technical notes:**
- `POST /documents/{id}/void {reason_code, remarks}`. Guard: `isAssignedEnp`.
- The book number is never touched.
- Risky flows: *Transition with mandatory reason* (RR-1); *Book entry build & numbering* (NB-1).

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** RR-1.

---

**Title:** [RR-5] Cancel an appointment with a mandatory reason
**Epic:** `reasons-remarks`
**Problem / context:** Checklist F4: the ENP must give a reason for a cancellation — e.g. no-show, client declined, not completed — and it must be mandatory.
**User story:** As an ENP, I want to pick a cancellation reason when I cancel an appointment so that the client and the book know why it didn't proceed.
**Acceptance criteria:**
- *Given* an accepted or approved request of mine, *when* I cancel with a reason (No-show, Client declined, Not completed, or Other with remarks), *then* the status becomes `cancelled`, `request_action` is stored, and the client is notified with the reason.
- *Given* no reason selected, *when* cancelling, *then* it is blocked in the UI and the API returns 422.
- *Given* "Other" with blank remarks, *when* cancelling, *then* it is blocked.
- *Given* a request in any other state, *when* cancel is called, *then* it returns 409.
- *Given* a user other than the assigned ENP, *when* cancel is called, *then* it returns 403 and the denial is recorded.

**In scope:**
- The cancel action through `transitionRequest`.
- Cancel presets.
- The client notification via `notify()`.

**Out of scope:**
- Client-initiated cancellation.
- Refund/credit reversal rules (unchanged).

**Technical notes:**
- `POST /requests/{id}/cancel {reason_code, remarks}`. Guard: `isAssignedEnp`.
- Risky flow: *Transition with mandatory reason* (RR-1).

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** RR-1.

---

**Title:** [RR-6] Enforce mandatory reasons on every terminal action
**Epic:** `reasons-remarks`
**Problem / context:** Checklist F5: all reason fields should be mandatory where appropriate, so the book and reporting are never left blank. This closes every remaining path (other endpoints, admin tools, legacy data) after RR-1 to RR-5.
**User story:** As an ENP, I want the system to refuse any decline, approve, void, cancel or not-notarized action without a reason so that my book and reports are never blank.
**Acceptance criteria:**
- *Given* the `requestLifecycle` table, *when* the contract test runs, *then* every action flagged `requires_reason` rejects a blank reason with 422 on every route that can trigger it.
- *Given* any code path that changes `request.status` or `document.outcome` outside `transitionRequest`, *when* the check runs, *then* it fails CI (no direct status writes remain).
- *Given* legacy terminal records with no reason, *when* the one-off backfill runs, *then* they are marked "Reason not recorded (legacy)" and a count is reported.
- *Given* a reporting or book export, *when* it runs after the backfill, *then* no terminal entry has an empty reason.

**In scope:**
- A `requires_reason` flag on lifecycle actions.
- A contract test across routes.
- Removing direct status writes.
- A legacy backfill with a report.

**Out of scope:**
- New reason types.
- Book rendering (NB-6).

**Technical notes:**
- Use a lint rule or grep check in CI for direct status writes.
- The backfill inserts `request_action` with the reason_code `legacy_unrecorded`.
- Risky flow: *Transition with mandatory reason* (RR-1).

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated · backfill report attached to the PR.
**Dependencies:** RR-2, RR-3, RR-4, RR-5.

---

### Epic: `quote-flow`

---

**Title:** [QF-1] Let the client deny only after a quote is sent
**Epic:** `quote-flow`
**Problem / context:** Checklist A2 (In Progress): the Deny option should appear only after the ENP sends a quote, and not before. Finish the remaining work, including the server-side guard.
**User story:** As a client, I want to accept or deny a quote once the ENP sends it so that I decide based on the actual fee.
**Acceptance criteria:**
- *Given* a submitted request with no quote sent, *when* the client views it, *then* no Deny button is shown, and the deny API returns 409.
- *Given* a sent quote (`quote.sent_at` set), *when* the client views it, *then* Accept and Deny are both shown alongside the fee breakdown.
- *Given* the client denies, *when* confirmed (with an optional reason), *then* the status becomes `quote_denied`, `request_action` is stored, and the ENP is notified.
- *Given* a user who is not the request's client, *when* the deny API is called, *then* it returns 403 and the denial is recorded.

**In scope:**
- The `deny_quote` transition, allowed only from `quoted`.
- UI visibility tied to `quote.sent_at`.
- ENP notification.

**Out of scope:**
- ENP decline (RR-1).
- Click reduction (QF-2).

**Technical notes:**
- `POST /requests/{id}/deny-quote {remarks?}` via `transitionRequest`. Guard: `isRequestClient`.
- Risky flow: *Transition with mandatory reason* (RR-1). The reason is optional for this action.

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** RR-1.

---

**Title:** [QF-2] Cut unnecessary clicks between quote and notary action
**Epic:** `quote-flow`
**Problem / context:** Checklist A3 (In Progress, Medium): simplify the quote, accept and review steps, and reduce unnecessary clicks before notary action.
**User story:** As a client, I want to review and respond to a quote in one place and move straight on so that getting to my session takes as few steps as possible.
**Acceptance criteria:**
- *Given* a quote notification, *when* the client opens it, *then* one screen shows the fee breakdown with Accept and Deny, with no intermediate review screen.
- *Given* the client accepts, *when* payment or credits are required, *then* they go directly to that step, then to a confirmation that states the next step.
- *Given* the ENP approves (RR-3), *when* the approval saves, *then* the ENP lands on the request, ready for View Details or the session, with no extra confirmation screen.
- *Given* the PR, *when* reviewed, *then* it lists the before/after click path for client and ENP. No step that captures required data is removed.

**In scope:**
- Merging the quote review and accept screens.
- Post-accept and post-approve redirects.
- Click-path documentation.

**Out of scope:**
- The guidance banners (SE-3, SE-4).
- A single shared page (SE-7).

**Technical notes:**
- No lifecycle changes; this is UI routing only. Reuse the existing payment step.
- Guards are unchanged: `isRequestClient` and `isAssignedEnp`.

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** QF-1, RR-3.

### Epic: `session-flow`

---

**Title:** [SE-1] Require View Details before starting an IEN session
**Epic:** `session-flow`
**Problem / context:** Checklist C1: "View Details" must be opened before an IEN session, because that is where the ENP edits the EDST details. The requirement must be clear to the ENP.
**User story:** As an ENP, I want the system to make me review View Details before starting an IEN session so that EDST and fee details are confirmed before the act.
**Acceptance criteria:**
- *Given* an approved IEN or hybrid request where View Details has not been saved, *when* the ENP views it, *then* Start session is disabled with the message "Review details and EDST in View Details first", and a link to View Details.
- *Given* the ENP opens and saves View Details, *when* the save succeeds, *then* `session.details_reviewed_at` is set and Start session is enabled.
- *Given* `details_reviewed_at` is empty, *when* the start-session API is called directly, *then* it returns 422 and no session starts.
- *Given* a user other than the assigned ENP, *when* start is called, *then* it returns 403 and the denial is recorded.

**In scope:**
- The `details_reviewed_at` gate in the UI and API for IEN and hybrid sessions with an IEN participant.

**Out of scope:**
- General next-step banners (SE-3).
- REN-only session rules (unchanged).

**Technical notes:**
- Gate in the existing start-session endpoint. Guard: `isAssignedEnp`.
- Purpose editing in View Details comes from NB-4.

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** none.

---

**Title:** [SE-2] Fix the "meeting link not active for the current time window" error
**Epic:** `session-flow` · **Also touches:** `doc-processing`
**Problem / context:** Checklist D1 (In Progress): investigate and fix this error. Where it is a timing or processing situation, replace it with a proper pending state.
**User story:** As a client, I want the meeting link to work during my session window and to tell me clearly when it isn't open yet so that I'm never shown a false error.
**Acceptance criteria:**
- *Given* a session at 8:30 AM PHT (00:30 UTC), *when* a participant opens the link at any time within the window (start minus the configured grace period, to end) evaluated in Asia/Manila, *then* the link opens. A regression test covers the UTC/PHT date boundary.
- *Given* the link is opened before the window, *when* loaded, *then* it shows "Your session opens at 8:30 AM (PHT)" with a countdown, not an error.
- *Given* the session has ended, *when* the link is opened, *then* it shows "This session has ended" with the next action, not an error.
- *Given* the session completed and the document is publishing, *when* the link is opened, *then* it shows the DP-2 processing state.
- *Given* the PR, *when* reviewed, *then* the root cause is written in its description.

**In scope:**
- A root-cause fix in the window check.
- A timezone-aware comparison.
- Before, after and processing states.
- A configurable grace period.

**Out of scope:**
- The processing state implementation (DP-2).
- Rescheduling.

**Technical notes:**
- Server-side check on timezone-aware timestamps, evaluated in Asia/Manila.
- Link access guard: `isRequestParticipant`.

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** DP-2.

---

**Title:** [SE-3] Show the ENP the next action at every step
**Epic:** `session-flow`
**Problem / context:** Checklist C2 (ENP side): put clear instructions on what to do next at every step, so users never guess what to click. This ticket creates the shared `NextStepBanner` and the status → guidance map that SE-4, SE-6 and DP-2 reuse.
**User story:** As an ENP, I want every request screen to tell me the one thing to do next so that I never have to guess what to click.
**Acceptance criteria:**
- *Given* any ENP-facing request status, *when* the ENP opens the request, *then* the banner shows one primary next action with a short instruction (e.g. "Send a quote", "Open View Details to review EDST", "Start session").
- *Given* a status that is waiting on the client, *when* the ENP views it, *then* the banner says what the client must do (e.g. "Waiting for client to accept the quote").
- *Given* the status changes, *when* the ENP is on the page, *then* the banner updates without a manual refresh (once SE-5 ships; until then, on reload).
- *Given* the guidance map, *when* a lifecycle status has no ENP entry, *then* the unit test fails.

**In scope:**
- The `NextStepBanner` component.
- The ENP column of the status → guidance map.
- Placement on Appointments and request detail screens.

**Out of scope:**
- Client guidance (SE-4)
- QChat message (SE-6)
- Realtime transport (SE-5)

**Technical notes:**
- The guidance map is owned by `session-flow` (DOMAIN-MODEL §5) and keyed by the lifecycle status plus gates (e.g. `details_reviewed_at`).

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** SE-1.

---

**Title:** [SE-4] Show the client the next action at every step
**Epic:** `session-flow`
**Problem / context:** Checklist C2 (client side). Reuses SE-3's banner and map.
**User story:** As a client, I want every screen to tell me what happens next and what I need to do so that I'm never stuck.
**Acceptance criteria:**
- *Given* each client-facing status, *when* the client opens their request, *then* the banner shows the matching guidance, for example:
  - submitted → "Waiting for the ENP to review"
  - quoted → "Review your quote"
  - accepted → "Waiting for ENP approval"
  - approved → "Your session link will arrive in QChat"
  - processing → the DP-2 message
- *Given* a terminal status, *when* viewed, *then* the banner shows the outcome and, where one exists, the reason.
- *Given* a status with no client entry in the map, *when* the unit test runs, *then* it fails.

**In scope:**
- The client column of the guidance map.
- The banner on Transactions and request detail screens.

**Out of scope:**
- QChat-specific messaging (SE-6).
- Realtime transport (SE-5).

**Technical notes:**
- Reuse `NextStepBanner`. Reasons are read from `request_action`.
- Guard on data: `isRequestClient`.

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** SE-3.

---

**Title:** [SE-5] Reflect ENP actions on the client view in real time
**Epic:** `session-flow`
**Problem / context:** Checklist C3 (In Progress): whatever the ENP does should be reflected on the client side in real time.
**User story:** As a client, I want my screen to update as soon as the ENP acts so that I always see the current state without refreshing.
**Acceptance criteria:**
- *Given* the client has the request open, *when* the ENP performs any transition, *then* the client view (status, banner, available actions) updates within about 3 seconds without a refresh.
- *Given* the client's connection drops and returns, *when* it reconnects, *then* the client refetches and shows the current state.
- *Given* a user who is not a participant in the request, *when* they try to subscribe to its channel, *then* the subscription is refused.
- *Given* the same event is delivered twice, *when* it is received, *then* the UI applies it once (by event id and version).

**In scope:**
- An after-commit event from `transitionRequest`.
- A per-request channel.
- Client subscription with reconnect and refetch.
- Idempotent handling.

**Out of scope:**
- A shared ENP/client page (SE-7).
- Push/email notifications (`notify()`).

**Technical notes:**
- Use the existing realtime mechanism in the current stack. Channel auth uses `isRequestParticipant`.
- **Risky flow — Realtime status push:**
  1. The transition commits.
  2. An event `{request_id, status, version, event_id}` is published to the request channel.
  3. Subscribed participants receive it and apply it if `version` is newer.
  - **Failure branch:** if the publish fails, it is retried and the client refetches on its next focus or reconnect. Out-of-order or duplicate events are ignored by version and event id.
  - *Why risky:* there is a data-leak risk across requests, and stale or out-of-order state could show the wrong actions.

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** RR-1.

---

**Title:** [SE-6] Tell the client to check QChat for the session link
**Epic:** `session-flow`
**Problem / context:** Checklist C4: add a clear message telling the client to check QChat for the session link.
**User story:** As a client, I want to be told my session link is in QChat so that I know exactly where to find it.
**Acceptance criteria:**
- *Given* the session link has been sent to QChat, *when* the client opens the request, *then* the banner reads "Your session link is in QChat" with an "Open QChat" button.
- *Given* the same event, *when* the client's notification is sent, *then* it includes the same instruction.
- *Given* the client has joined the session, *when* they view the request, *then* the QChat message no longer shows.

**In scope:**
- A guidance map entry for the "link sent" state.
- A deep link to QChat.
- Notification copy.

**Out of scope:**
- QChat changes.
- Meeting link window logic (SE-2).

**Technical notes:**
- Reuse `NextStepBanner` and `notify()`. The data is visible only to `isRequestClient`.

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** SE-4.

---

**Title:** [SE-7] Spike: evaluate a single shared ENP/client session page
**Epic:** `session-flow`
**Problem / context:** Checklist C5 (In Progress, Low): consider a single shared page for ENP and client instead of switching screens. Time-boxed to **1 day**; the output is a decision, not a build.
**User story:** As an ENP, I want a clear recommendation on a shared session page so that we only build it if it really simplifies the flow.
**Acceptance criteria:**
- *Given* the time box, *when* the spike ends, *then* a decision note is committed to the repo. It covers:
  - the current screens each role switches between
  - the proposed shared layout
  - its dependency on SE-5
  - the access-control implications
  - an effort estimate
  - a go / no-go recommendation
- *Given* a "go" recommendation, *when* the note is reviewed, *then* follow-up vertical-slice tickets are drafted in this template.
- *Given* the note, *when* the lead reviews it, *then* it is accepted or sent back within the sprint.

**In scope:**
- Investigation, an optional throwaway prototype, and the decision note.

**Out of scope:**
- Production implementation (future tickets).

**Technical notes:**
- Build on SE-5's channel model.
- Any shared page must still apply `isAssignedEnp` / `isRequestClient` per action.

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated. For a spike, "code" means the decision note and any prototype branch.
**Dependencies:** SE-5.

---

### Epic: `doc-processing`

---

**Title:** [DP-1] Spike: find Doc on Chain's readiness signal
**Epic:** `doc-processing`
**Problem / context:** Checklist M2: investigate whether Doc on Chain has an endpoint or webhook that properly detects when a document is ready, instead of polling or guessing. M1 (webhook timing fix) is already done. Time-boxed to **1 day**.
**User story:** As an ENP, I want the platform to know reliably when a notarized document is ready so that neither I nor the client sees false failures.
**Acceptance criteria:**
- *Given* the time box, *when* the spike ends, *then* a decision note records the readiness webhook/event and the status endpoint (if they exist), payloads, auth/signature, retry behaviour and rate limits.
- *Given* staging, *when* a document is published, *then* a real sample payload is captured and attached.
- *Given* the findings, *when* the note is reviewed, *then* it names the source of truth (expected: webhook as primary plus a status-endpoint reconciler) and the soft and hard timeout values for DP-2.

**In scope:**
- Investigation, a staging test and the decision note.

**Out of scope:**
- Implementing states (DP-2) and notifications (DP-3).

**Technical notes:**
- Reference the M1 fix. The note feeds the `publication` table design (DOMAIN-MODEL §3).

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated. For a spike, "code" means the decision note and sample payloads.
**Dependencies:** none.

---

**Title:** [DP-2] Show a processing state while a notarized document publishes
**Epic:** `doc-processing` · **Also touches:** `session-flow`
**Problem / context:** Checklist D2 + D3:
- Replace error-looking messages with processing states.
- Never imply the system failed when it is only delayed, especially after notarization completes.
**User story:** As a client, I want to see that my document is processing, rather than an error, so that I know the system is working and will tell me when it's ready.
**Acceptance criteria:**
- *Given* a document has just been notarized, *when* the client or ENP views it, *then* it shows "Please wait, your document is still processing. We will notify you once your document is ready." in neutral styling, with no error colours or icons.
- *Given* processing passes the soft timeout (from DP-1), *when* viewed, *then* it shows "This is taking longer than usual — we'll notify you when it's ready", still not an error.
- *Given* the readiness signal arrives, *when* processed, *then* `publication.status = ready` and the download becomes available.
- *Given* an explicit provider failure or the hard timeout, *when* reached, *then* the state is `failed`, the user sees a support instruction, and ops are alerted.
- *Given* the same webhook is delivered twice, *when* handled, *then* it is applied once.

**In scope:**
- The `publication` table.
- A webhook handler (idempotent on event id).
- A reconciler job that polls the status endpoint for documents processing longer than N minutes.
- UI states for client and ENP, and guidance map entries.

**Out of scope:**
- The "ready" notification (DP-3).
- Notification toggles (NT-*).

**Technical notes:**
- Use the signal chosen in DP-1. The webhook verifies the provider signature. Downloads are guarded by `isRequestParticipant`.
- **Risky flow — Document readiness:**
  1. The document is notarized.
  2. A `publication` row is created with status `processing`.
  3. Doc on Chain sends its signal; the webhook handler dedupes by event id and sets `ready`.
  4. After commit, DP-3 notifies the client.
  - **Failure branch:** if the signal is late or missing, the reconciler polls the status endpoint and sets `ready` or `failed`. After the soft timeout the UI shows "taking longer", still `processing`. Only an explicit failure or the hard timeout sets `failed`.
  - *Why risky:* it depends on an external timing signal, duplicate or missing webhooks are possible, and the user-facing messaging is sensitive.

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** DP-1.

---

**Title:** [DP-3] Notify the client when the notarized document is ready
**Epic:** `doc-processing`
**Problem / context:** Checklist D2: "We will notify you once your document is ready". This delivers that promise.
**User story:** As a client, I want to be notified the moment my notarized document is ready so that I don't have to keep checking.
**Acceptance criteria:**
- *Given* `publication.status` becomes `ready`, *when* the transition commits, *then* the client receives exactly one notification (in-app, plus existing email) linking to the download.
- *Given* duplicate ready signals, *when* processed, *then* no duplicate notification is sent.
- *Given* a user who is not the request's client, *when* they open the notification link, *then* access is denied (403) and recorded.

**In scope:**
- A `document_ready` notification through `notify()`.
- A deep link to the download.

**Out of scope:**
- ENP notification preferences (NT-1, NT-2).

**Technical notes:**
- Emit after commit in DP-2's handler, idempotent on `publication.id` + type.
- Risky flow: *Document readiness* (DP-2).

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** DP-2.

---

### Epic: `upload-flow`

---

**Title:** [UP-1] Ask single or multiple parties first on upload
**Epic:** `upload-flow`
**Problem / context:** Checklist G1 (In Progress): before anything else on upload, the user should choose whether it is single or multiple parties.
**User story:** As a client, I want to choose single or multiple parties as the first step of an upload so that the rest of the form matches my document.
**Acceptance criteria:**
- *Given* the user starts an upload, *when* the flow opens, *then* the first screen asks "Single party" or "Multiple parties", before the file and details steps.
- *Given* no choice is made, *when* the user tries to continue, *then* they cannot proceed.
- *Given* "Multiple parties", *when* continuing, *then* the party step allows adding several parties, each with its own signing status (G2, done).
- *Given* parties have already been entered, *when* the user changes the choice, *then* a confirmation warns that the entered parties will be adjusted.

**In scope:**
- A party-count step first, in both the client and ENP upload entry points.

**Out of scope:**
- The two-step file/details split (UP-3).
- The Unsigned status (UP-4).

**Technical notes:**
- No schema change; this drives the existing party form.
- Guard: the existing upload guard (the request's client, or the assigned ENP when the ENP uploads).

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** none.

---

**Title:** [UP-2] Keep spaces in multi-party full names on upload (QUA-236 follow-up)
**Epic:** `upload-flow`
**Problem / context:** Checklist G4: QUA-236 (FEAT-032) is live on staging but **failed live QA on Nov 1 for principals**, because the multi-party full name strips spaces. The ENP path passed. Linear shows QUA-236 as Done, so **reopen it** rather than creating a new issue.
**User story:** As a client, I want party names saved exactly as I type them so that names like "Juan Dela Cruz" appear correctly everywhere.
**Acceptance criteria:**
- *Given* a multi-party principal upload, *when* the name "Juan Dela Cruz" is entered and saved, *then* it is stored and displayed as "Juan Dela Cruz", with only leading and trailing whitespace trimmed.
- *Given* the saved name, *when* the book and certificate are generated, *then* the same name prints.
- *Given* the Nov 1 live-QA case, *when* it is replayed on staging, *then* it passes for both principal and ENP.

**In scope:**
- The name normalization fix.
- Regression tests for the principal multi-party path.

**Out of scope:**
- The principal two-step flow (UP-3).

**Technical notes:**
- Check the input mask and any normalizer applied to `party.full_name`. Link QUA-236.

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated · QUA-236 passes live QA.
**Dependencies:** none.

---

**Title:** [UP-3] Ship the two-step upload for principals (QUA-239)
**Epic:** `upload-flow`
**Problem / context:** Checklist G4: split the upload into Step 1 (upload the document only) and Step 2 (fill in document details). QUA-239 (FEAT-033, the principal two-step flow) is on dev and not deployed.
**User story:** As a client, I want to upload the file first and fill in details second so that each step is simple and clear.
**Acceptance criteria:**
- *Given* a principal starts an upload (after UP-1), *when* on Step 1, *then* only the file upload is shown.
- *Given* no file has been uploaded, *when* the user tries to continue, *then* Step 2 is unreachable.
- *Given* Step 2, *when* the user goes back, *then* the uploaded file is kept.
- *Given* a multi-party principal upload, *when* completed, *then* it passes the UP-2 name case and the full flow passes live QA on staging.

**In scope:**
- Finishing, merging and deploying QUA-239.
- Integration with UP-1's first step.

**Out of scope:**
- The ENP two-step flow (already live, QUA-236).
- Unsigned (UP-4).

**Technical notes:**
- Link QUA-239. Reuse the QUA-236 step components. Update G4 in the checklist after live QA.

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated · deployed to staging and passed live QA.
**Dependencies:** UP-1, UP-2.

---

**Title:** [UP-4] Add "Unsigned" as a per-party signing status
**Epic:** `upload-flow`
**Problem / context:** Checklist G5: support Unsigned as a selection option, not just Pre-signed and For signature. Assumed meaning: the party is listed, but no signature is captured in this act (PRD › Decisions made).
**User story:** As a client, I want to mark a party as Unsigned so that the document is set up correctly when that party's signature isn't part of this act.
**Acceptance criteria:**
- *Given* the party step, *when* a party is classified, *then* the options are Pre-signed, To sign and Unsigned.
- *Given* Unsigned, *when* saved, *then* no signing date or place is required and no signing step is scheduled for that party.
- *Given* an Unsigned party, *when* the ENP views the document, *then* the status shows per party, as for Pre-signed and To sign (QUA-206).
- *Given* an Unsigned party, *when* the book is exported, *then* that party is shown as "Unsigned".

**In scope:**
- An `unsigned` value on `party.signing_status`.
- UI on the client and ENP sides.
- Builder support.

**Out of scope:**
- Rules for which document types allow Unsigned (future, if product requires it).

**Technical notes:**
- **Definition of Ready:** product confirms the meaning of "Unsigned".
- UP owns the party schema; the NB builder renders it (DOMAIN-MODEL §5).

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** UP-3.

---

### Epic: `multi-doc-mode`

---

**Title:** [MD-1] Resolve and show the mode per participant on hybrid documents
**Epic:** `multi-doc-mode`
**Problem / context:** Checklist I2: hybrid should clearly map to the proper mode per participant, with no ambiguity. Per-document and per-signer mode already exist (I1, done).
**User story:** As an ENP, I want each participant on a hybrid document to show their own mode so that I know exactly who is in person and who is remote.
**Acceptance criteria:**
- *Given* a document with participants on IEN and REN, *when* viewed by the ENP or the client, *then* the document shows "Hybrid" and each participant shows their own mode.
- *Given* a participant without a mode, *when* the ENP tries to start the session, *then* it is blocked with "Set a mode for every participant", and the API returns 422.
- *Given* the session starts, *when* participants join, *then* IEN participants get in-person instructions and REN participants get the remote link.
- *Given* the session completes, *when* saved, *then* `document.resolved_mode` and each `party.mode` are snapshotted for the book (NB-8).

**In scope:**
- Per-participant mode display.
- Pre-session validation.
- Join instructions per mode.
- The completion snapshot.

**Out of scope:**
- The book mode column (NB-8).
- Changing mode options.

**Technical notes:**
- Hybrid is derived (DOMAIN-MODEL §1), never stored as a user choice.
- Session start guard: `isAssignedEnp`.

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** none.

---

**Title:** [MD-2] Label and classify each document after upload
**Epic:** `multi-doc-mode` · **Also touches:** `notarial-book`
**Problem / context:** Checklist H2: document-level tagging should be available after upload, so the user can label and classify each document separately.
**User story:** As a client, I want to classify and label each uploaded document so that every document is identified correctly in the request and the book.
**Acceptance criteria:**
- *Given* uploaded documents, *when* the user opens each one, *then* they can set a document type (from a list) and an optional label, independently per document.
- *Given* the session has started, *when* the client tries to edit tags, *then* editing is locked for the client. The assigned ENP can still correct them in View Details.
- *Given* tags are set, *when* the ENP views the request, *then* each document shows its type and label.
- *Given* the book is exported, *when* an entry is built, *then* the document type fills the template's instrument column, and is used as NB-4's purpose fallback.

**In scope:**
- `document.doc_type` and `label`.
- The tagging UI after upload.
- A builder rule for the instrument column.

**Out of scope:**
- Free-form custom type lists (fixed list for now).
- Search or filter by tag.

**Technical notes:**
- MD owns these document fields; NB reads them.
- Guards: `isRequestClient` before the session; `isAssignedEnp` always.

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** none.

---

### Epic: `workspaces`

---

**Title:** [AT-1] Show all notarization work in ENP Appointments
**Epic:** `workspaces`
**Problem / context:** Checklist K1: Appointments is the main ENP dashboard for notarization work, and all notarization items should appear there.
**User story:** As an ENP, I want every request assigned to me to appear in Appointments so that I manage all my notarization work in one place.
**Acceptance criteria:**
- *Given* requests assigned to me in any status from submitted to terminal, *when* I open Appointments, *then* all of them are listed, filterable by status.
- *Given* the Appointments list, *when* compared with my assigned requests in the database, *then* the counts match.
- *Given* requests assigned to another ENP, *when* I open Appointments, *then* they are not shown, and direct access returns 403 and is recorded.

**In scope:**
- The Appointments query covering all statuses.
- Status filters.
- Ownership filtering.

**Out of scope:**
- Transactions scoping (AT-2).
- Link routing (AT-3).

**Technical notes:**
- Query by `request.assigned_enp_id`. Guards: `isEnp` + `isAssignedEnp` for detail views.

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** none.

---

**Title:** [AT-2] Keep Transactions client-only
**Epic:** `workspaces`
**Problem / context:** Checklist K2: Transactions is the client-side upload and request feature. ENP-side notarization work should not appear there.
**User story:** As a client, I want Transactions to show only my own uploads and requests so that the area stays clear and focused.
**Acceptance criteria:**
- *Given* a client, *when* they open Transactions, *then* only requests where they are `client_id` are listed.
- *Given* an ENP user, *when* they open Transactions, *then* requests assigned to them as ENP do not appear. Only requests they made as a client of another ENP do.
- *Given* an old link to ENP work under Transactions, *when* opened by the ENP, *then* it redirects to the same item in Appointments.

**In scope:**
- The Transactions query scoped to `client_id`.
- The redirect for legacy links.

**Out of scope:**
- Appointments content (AT-1).
- Notification links (AT-3).

**Technical notes:**
- Query by `request.client_id`. Guard: `isRequestClient`.

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** AT-1.

---

**Title:** [AT-3] Route notifications and redirects to the correct module
**Epic:** `workspaces`
**Problem / context:** Checklist K3 (In Progress): make sure items appear in the correct module. The current behaviour was confusing and sent users to the wrong place.
**User story:** As an ENP, I want every notification and post-action redirect to take me to the right workspace so that I'm never sent to the wrong place.
**Acceptance criteria:**
- *Given* any notification type, *when* an ENP opens it, *then* it lands on the item in Appointments. *When* a client opens it, *then* it lands on the item in Transactions.
- *Given* post-action redirects (quote sent, approve, decline, cancel, void, upload), *when* the action completes, *then* the user lands in their correct workspace.
- *Given* the routing table test, *when* it runs, *then* every notification type and action has a destination per role, and a missing entry fails CI.

**In scope:**
- A central `linkFor(type, role, request)` helper used by `notify()` and redirects.
- A routing test table.

**Out of scope:**
- Notification preferences (NT-*).

**Technical notes:**
- Replace hard-coded links in `notify()` and controllers with the helper.

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** AT-1, AT-2.

---

### Epic: `notifications`

---

**Title:** [NT-1] Let the ENP turn off post-notarization notifications
**Epic:** `notifications`
**Problem / context:** Checklist L1: add an option for the ENP to turn off notifications after notarization is complete. The toggles live in Notification settings (L4, done).
**User story:** As an ENP, I want to turn off notifications about events after notarization so that my inbox only holds what needs my attention.
**Acceptance criteria:**
- *Given* Notification settings, *when* the ENP turns "Post-notarization notifications" off, *then* the preference persists, and post-notarization events (e.g. document ready, delivered) no longer notify that ENP.
- *Given* the toggle is off, *when* a critical event occurs, *then* the ENP is still notified (NT-3).
- *Given* a new ENP account, *when* created, *then* the toggle defaults to on (current behaviour).
- *Given* a user editing another user's preferences, *when* the API is called, *then* it returns 403 and the denial is recorded.

**In scope:**
- `notification_preference.post_notarization_notifications`.
- The settings toggle.
- `notify()` consulting the preference.

**Out of scope:**
- Email copy of the notarized document (NT-2).
- The critical list (NT-3).

**Technical notes:**
- `notify()` is the single choke point (DOMAIN-MODEL §5). Notification types are tagged `post_notarization`.

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** DP-3.

---

**Title:** [NT-2] Let the ENP stop emailing the notarized copy to themselves
**Epic:** `notifications`
**Problem / context:** Checklist L2: add a toggle to not email the notarized document to the ENP, and send it only to the client.
**User story:** As an ENP, I want to stop receiving the notarized document by email so that only the client gets the copy.
**Acceptance criteria:**
- *Given* the toggle "Email me the notarized copy" is off, *when* a document becomes ready, *then* the email with the document goes to the client only.
- *Given* the toggle is on (the default), *when* a document becomes ready, *then* the current behaviour continues.
- *Given* the toggle is off, *when* the ENP opens Appointments, *then* they can still download the document.

**In scope:**
- `notification_preference.email_notarized_copy_to_enp`.
- The settings toggle.
- The DP-3 send respecting it.

**Out of scope:**
- Client email behaviour (unchanged).

**Technical notes:**
- Applied inside `notify()` for the `document_ready` email.

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** NT-1.

---

**Title:** [NT-3] Keep new-request and payment notifications always on
**Epic:** `notifications`
**Problem / context:** Checklist L3: important notifications stay active. New client requests and payment-related actions must still notify.
**User story:** As an ENP, I want new-request and payment notifications to always reach me so that I never miss work or money events, whatever my settings.
**Acceptance criteria:**
- *Given* any combination of toggles, *when* a new client request or a payment event occurs, *then* the ENP is notified.
- *Given* Notification settings, *when* viewed, *then* these types show as locked "Always on".
- *Given* an API call trying to disable a critical type, *when* sent, *then* it is rejected (422).
- *Given* the test matrix (every toggle state × every critical type), *when* run, *then* every case notifies.

**In scope:**
- A critical-type list.
- The `notify()` bypass for critical types.
- The locked UI rows.
- The test matrix.

**Out of scope:**
- New notification types.

**Technical notes:**
- The critical list is a constant in `notify()`, not a stored preference (DOMAIN-MODEL §3).

**Definition of done:** Code + tests merged · acceptance criteria pass · audit/permission checks verified · PR reviewed · docs updated.
**Dependencies:** NT-1.

---

*End of tickets — 41 tickets across 10 epics. They cover the 37 open checklist rows plus the J3 QA follow-up.*