# E-Notarization Platform — Domain Model (Checklist Oct 31, 2026)

Every ticket uses these names. They are the canonical vocabulary; where the codebase uses a different table or column name, map to it once in the PR and keep these names in tickets and discussion.

---

## 1. Glossary (ubiquitous language)

### People and roles
| Term | Meaning |
|---|---|
| **ENP** | Electronic Notary Public. Fixed role. Performs notarial acts and owns their notarial book. |
| **Client** | The user who uploads documents and requests notarization. Fixed role. |
| **Party** | A person on a **document**: a principal or a witness. Has a signing status and a mode. **ENP is never a party role** (G7, done). |
| **Principal** | A party whose act is notarized (signs or has pre-signed). Their address and evidence of identity go in the book. |

### Request and quote
| Term | Meaning |
|---|---|
| **Request** | One notarization request containing one or more documents. The ENP sees it as an **Appointment**; the client sees it as a **Transaction**. It is the same entity shown in two workspaces. |
| **Quote** | The ENP's fee offer on a request. The client may accept or deny it only after it is sent (A2). |
| **Fee breakdown** | **Notarial act fee** (the only fee in the book) + **EDST** (always PHP 30.00, recorded even when waived) + **platform fee** (shown to the client, never in the book) + **credits consumed**. |
| **Waiver reason** | Why a notarial act fee is PHP 0: `pro_bono`, `retainer`, `relative`, or `waived` (other). |

### Documents and signing
| Term | Meaning |
|---|---|
| **Document** | An instrument within a request. It has its own parties, mode, tag/type, and book entry (H1, done). |
| **Signing status** | Per party: `pre_signed` (captures signing date and place — G6), `to_sign` (signs in session), or `unsigned` (listed, no signature captured — G5). |
| **Mode** | How a participant is notarized. **IEN** is in-person electronic notarization; **REN** is remote electronic notarization. A document whose participants use more than one mode is **Hybrid** — a derived value, never chosen directly. |

### Session
| Term | Meaning |
|---|---|
| **View Details** | The ENP's pre-session review screen, where EDST, fee and purpose details are confirmed or edited. Required before an IEN session (C1). |
| **Session** | The IEN/REN meeting for a request. Has a **meeting link** and a **time window** in Asia/Manila. |
| **QChat** | The in-platform chat where the session link is sent to the client. |

### Outcomes and the book
| Term | Meaning |
|---|---|
| **Action reason** | An immutable record of a terminal or approval action with a mandatory reason (`request_action`). |
| **ENP remarks** | The book column holding the outcome remark: "Completed", the not-notarized remarks, or "Declined/Cancelled/Void — reason". |
| **Notarial book (ENB)** | The ENP's register. Exported as PDF/CSV in the **SC template**. |
| **Book entry** | One row in the book: one per document per notarial act. |
| **Entry no. / Page no. / Book no. / Series** | Sequential register numbering per ENP. Assigned once and never reused. Also printed on the certificate. |
| **Certificate** | The notarial certificate for a document. Shows the same numbering and fee format as its book entry. |
| **SC template** | The Supreme Court-format book template supplied by the client. It is the acceptance reference for all book tickets. |

### Delivery and workspaces
| Term | Meaning |
|---|---|
| **Publication** | Doc on Chain processing of a notarized document: `processing → ready \| failed`. |
| **Appointments** | The ENP workspace. All notarization work assigned to the ENP appears here (K1). |
| **Transactions** | The client workspace for uploads and requests. ENP work never appears here (K2). |
| **Critical notification** | A new client request or a payment event. Always on; it cannot be turned off (L3). |

---

## 2. Entities and relationships

```
client (user) ──< request >── enp (user)              request.assigned_enp_id
                    │
                    ├──1 quote ──< quote_fee_line (per document)
                    ├──< session (meeting link, window, details_reviewed_at)
                    ├──< request_action (action, reason_code, remarks, actor, at)
                    └──< document ──< party (role, signing_status, mode, identity)
                             │
                             ├──0..1 publication (Doc on Chain)
                             └──< book_entry ──1 certificate

user ──1 notification_preference
enp  ──1 book_sequence (per series year)
```

---

## 3. Core tables (illustrative names, with lifecycle notes)

| Table | Key fields | Lifecycle / rules |
|---|---|---|
| `request` | client_id, assigned_enp_id, status, purpose, version | `status` follows §4.1. `version` is used for optimistic locking on every transition. |
| `quote` | notarial_fee, edst_amount (fixed 30.00), platform_fee, credits_consumed, waiver_reason, waiver_remarks, sent_at, response | `sent_at` gates the client's Deny button (A2). `waiver_reason` is required when notarial_fee = 0 (B5). |
| `quote_fee_line` | quote_id, document_id, notarial_fee | Per-document fee for the book (NB-7). Added if quotes are request-level today. |
| `document` | request_id, title, doc_type, label, resolved_mode, outcome | `resolved_mode` is snapshotted at session completion (I2/I3). `outcome` is `notarized \| not_notarized \| null`. |
| `party` | document_id, role, full_name, address, id_type, id_number, id_issued, signing_status, signed_at, signed_place, mode | Role ∈ principal, witness (never enp). `full_name` is stored as entered, with ends trimmed only (QUA-236). |
| `session` | request_id, starts_at, ends_at, meeting_link, details_reviewed_at | Times are timezone-aware and evaluated in Asia/Manila. `details_reviewed_at` gates the IEN start. |
| `request_action` | request_id, document_id?, action, reason_code, remarks, actor_id, created_at | **Insert-only.** Action ∈ decline, approve, void, cancel, not_notarized, deny_quote. |
| `publication` | document_id, external_id, status, last_signal_at, processed_event_ids | Idempotent on the provider event id. |
| `book_entry` | document_id, enp_id, entry_no, page_no, book_no, series_year, status_snapshot, enp_remarks, created_at | Created at the first recordable outcome. Numbers are immutable. A void updates the snapshot and remarks only. |
| `book_sequence` | enp_id, series_year, next_entry_no | Row-locked when assigning numbers. Rolls over at the series year in Asia/Manila. |
| `certificate` | book_entry_id, certificate_no | Numbering and fee are read from the book entry and the shared formatter. |
| `notification_preference` | user_id, post_notarization_notifications, email_notarized_copy_to_enp | Critical notification types are not stored here; they are always on. |

---

## 4. State machines

### 4.1 Request lifecycle (assumed — verify before QF-1 and RR-3)

```
                 ENP sends quote          client accepts            ENP approves (reason)
 submitted ─────────────────► quoted ──────────────────► accepted ─────────────────────► approved
    │                           │                            │                              │
    │ ENP decline (reason)      │ client deny (opt. reason)  │ ENP decline / cancel         │ start session
    ▼                           ▼                            ▼ (reason)                     ▼ (IEN: View Details first)
 declined                  quote_denied               declined / cancelled             in_session
                                                                                            │ per document
                                                                     ┌──────────────────────┴───────┐
                                                                     ▼                              ▼
                                                                notarized                    not_notarized (remarks)
                                                                     │
                                                                     │ ENP void (reason)
                                                                     ▼
                                                                    void

 cancel (reason: no-show / client declined / not completed / other) is allowed from accepted or approved
 decline is allowed from submitted, quoted or accepted
```

**Transition rules (one service: `transitionRequest`):**
1. Guard: role + ownership (§6).
2. Allowed-transition check against the single `requestLifecycle` table.
3. Reason check: if the action requires a reason, a blank reason is rejected with 422.
4. Status, document outcome and `request_action` are written in **one transaction** with a version check. A stale version returns 409.
5. **After commit:** emit the realtime event and the notification, and create or update the book entry.

**Terminal states:** declined, quote_denied, cancelled, not_notarized, void. `notarized` can move only to `void`.

### 4.2 Party signing status
```
pre_signed (signed_at + signed_place required)
to_sign ──signed in session──► signed
unsigned (no signing step; book prints "Unsigned")
```

### 4.3 Document publication (Doc on Chain)
```
processing ──ready signal──► ready
     │  (after the soft timeout the UI shows "taking longer than usual" — still processing, never an error)
     └──explicit provider failure / hard timeout──► failed (support path + ops alert)
```

### 4.4 Book entry
- **Created** when a document reaches a recordable outcome: notarized, not_notarized, declined, cancelled.
- **Numbering:** numbers are assigned from `book_sequence` inside the creating transaction and are never reassigned.
- **Void:** sets status_snapshot to void and the remarks to "Void — reason". The number and position stay.
- **ENP remarks mapping:**

| Outcome | ENP remarks |
|---|---|
| notarized | "Completed" (E2, done) |
| not_notarized | The ENP's remarks |
| declined, cancelled, void | Status label + reason |
| fee waived | Waiver remark beside the fee |
| legacy entry with no reason | "Reason not recorded (legacy)" |

---

## 5. Cross-epic ownership (risks and the rules that resolve them)

| Shared thing | Written / used by | Ownership rule |
|---|---|---|
| `book_entry` + export | NB; fed by FE, RR, UP, MD | **Only the NB `bookEntryBuilder` assembles book output.** Other epics write their source fields, never book rows or export templates. |
| `request_action` + ReasonModal | RR (creates), QF, FE (reuses the component) | Created in RR-1. Only RR changes its schema. Everyone records actions through `transitionRequest` / `recordAction`. |
| `request.status` | RR, QF, SE | One `requestLifecycle` transition table. New transitions are added there, never as ad-hoc status writes. |
| Fee fields + `formatNotarialFee()` | FE (owns), NB, certificate | FE owns the fee schema and the formatter. NB and the certificate render through the formatter only. |
| `party` / `document` fields | UP (party schema), MD (mode and tag fields) | NB reads them; it never writes them. |
| Notifications | DP, SE, RR emit; NT owns preferences | All sends go through one `notify(type, recipient, payload)`, which applies preferences and the critical list (NT-3). |
| Next-step guidance | SE-3 (creates), SE-4, SE-6, DP-2 | A single status → guidance map owned by `session-flow`. |

---

## 6. Access vocabulary (fixed roles — no permission keys)

There is no admin-configurable RBAC in this change set. Every protected action uses these named guards, server-side:

| Guard | Passes when |
|---|---|
| `isEnp` | The user has the ENP role. |
| `isAssignedEnp(request)` | The user is the request's `assigned_enp_id`. |
| `isRequestClient(request)` | The user is the request's `client_id`. |
| `isRequestParticipant(request)` | `isAssignedEnp` or `isRequestClient`. Used for realtime channels and downloads. |

A failed guard returns **403**, makes no change, and writes a denial record to the existing activity log (or to `request_action` with action `denied` if no log exists).