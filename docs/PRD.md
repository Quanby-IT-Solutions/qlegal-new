# E-Notarization Platform — Change Set "Checklist Oct 31, 2026" — Lean PRD

Source: Google Sheet *checklist oct 31, 2026* → tab **Change Checklist** (52 rows, A1–M2, as of 2026-11-02).
Stack: **your current platform stack, unchanged.** Table, route and component names in these documents are the shared vocabulary. Map them to the existing names in the codebase; the names themselves are illustrative.

---

## Problem
ENPs and clients get lost in the notarization flow. Next steps are unclear, normal delays show up as error messages, and ENP work leaks into the client's Transactions area. Reasons for decline, approve, void and cancel are optional or missing.

The notarial book is the ENP's legal record, and it still has gaps:
- It does not yet match the Supreme Court format.
- Numbering drifts.
- Multi-document requests and notarization modes are not recorded per document.
- Fee, EDST and remark values are inconsistent.

## Goal
Close the **37 open checklist rows**, plus a QA follow-up on **J3**, which is marked done but failed live QA. When this is done:
1. Every notarial act lands in the book correctly, in the Supreme Court (SC) template, with no silently blank fields.
2. Both the ENP and the client always know what is happening and what to do next.

## Primary users
- **ENP (Electronic Notary Public):** reviews requests, sends quotes, approves or declines, runs IEN/REN sessions, and owns the notarial book.
- **Client / principal:** uploads documents, sets parties, accepts or denies quotes, attends sessions, and receives the notarized documents.
- **Parties (principals, witnesses):** appear on documents and in the book. They are data, not separate users of the system.

## Non-goals
- Reworking the 14 rows already completed that passed QA (listed in the TICKETS.md traceability table).
- Changing the stack, the Doc on Chain provider, payment providers or QChat.
- Building a single shared ENP/client page. C5 gets an evaluation spike only, and any build would be a future ticket.
- New notification channels. L1–L3 are toggles on existing channels.
- Creating issues in Linear. Tickets are delivered as Markdown.

## Key constraints
- **The book is a legal record.** The export matches the SC template field for field. A missing value shows the template's placeholder and is listed in a pre-export check; it is never blank.
- **One book entry per document per notarial act.** The mode is recorded per document, and per participant for hybrid documents.
- **Fees in the book:** the book records the **notarial act fee only**, with the platform fee excluded. It always shows **EDST PHP 30.00**, even when the fee is waived. Book and certificate use one formatter.
- **Numbering:** entry, page and certificate numbers are sequential, assigned once and never reused. Voided entries keep their number.
- **Reasons are mandatory and immutable.** Every decline, approve, void, cancel and "not notarized" outcome carries a reason, stored with the actor and timestamp, and cannot be edited afterwards.
- **Quote and approval:** the client may deny **only a sent quote**. ENP approval is final; the client's "Accept Notary" step is gone (A1, already done).
- **Two workspaces:** **Appointments** is the ENP's notarization workspace. **Transactions** is the client's upload and request area. Items never appear in the wrong one.
- **Delays are never shown as failures.**

## Non-functional requirements
- **Time and currency:** timezone **Asia/Manila** for meeting windows, schedules, book dates and the series-year rollover. Currency **PHP**, two decimals.
- **Access:** an ENP sees only requests assigned to them; a client sees only their own requests. Both checks are enforced server-side, and denied actions are recorded.
- **Realtime:** an ENP status change reaches the client view in about 3 seconds or less. After a disconnect, the client refetches state.
- **Integrations:** Doc on Chain readiness is handled idempotently, using its signal plus a reconciler fallback. QChat remains the channel for session links.
- **Export:** a re-export always re-renders from current data (J6 behaviour preserved) and never renumbers.

## Definition of Ready
A ticket is ready when:
- It has Given/When/Then acceptance criteria.
- Its dependencies are identified.
- Any risky flow it touches is referenced.
- For **NB-*** tickets, the client's SC template file is attached.
- For follow-up tickets, the original Linear issue (QUA-xxx) is linked.

## Definition of Done
- Code and tests merged.
- Acceptance criteria pass.
- Audit and permission checks verified (role, ownership and action history).
- PR reviewed and docs updated.
- Deployed to staging, passed live QA, and the checklist row updated.

---

## Decisions made

### Business-fact calls (from you)
| Decision | Call | Rationale |
|---|---|---|
| Scope | 37 open rows (remaining work only) plus a follow-up for J3. G4 is open and gets follow-ups for QUA-236 and QUA-239. | J3 and G4 both failed live QA on Nov 1, so they are not done. |
| Delivery | Three Markdown files only. | Your call. |
| Stack | Your current stack. Tickets name entities and route shapes, not frameworks. | Keeps tickets valid regardless of framework. |
| Roles | ENP and client are **fixed roles**, so stories read "As an ENP…" or "As a client…". Acceptance criteria enforce role plus ownership through named guards (DOMAIN-MODEL §6). | No admin-configurable RBAC in this change set. |
| SC book format | Your SC template is the acceptance reference for NB-1 and NB-2, and must be attached to NB-1 before it starts. | J1 is only testable against the exact template. |

### Best-practice calls (decided, not asked)
- **F1–F5 become one shared reason capability.** It is built inside its first consumer, Decline (RR-1), then reused for not-notarized (RR-2), approve (RR-3), void (RR-4) and cancel (RR-5). F5 becomes server-side enforcement plus legacy handling (RR-6).
- **One builder owns the book.** The `notarial-book` epic owns book-entry assembly. Other epics write source fields only.
- **J1 is split** into the template layout (NB-1) and full column population (NB-2). Numbering (J5) is its own ticket (NB-5).
- **C2 is split** into ENP guidance (SE-3) and client guidance (SE-4), sharing one next-step component.
- **D2 and D3 merge** into one processing-state ticket (DP-2). The "we'll notify you" part is DP-3.
- **C5 and M2 become time-boxed spikes** (1 day or less) that each end in a written decision.
- **Existing Linear issues are referenced, not duplicated.** QUA-245 (J3), QUA-236 and QUA-239 (G4) are picked up as they are.
- **Assumed request lifecycle:** submitted → quoted → accepted → approved → session → notarized or not notarized (DOMAIN-MODEL §4.1). Verify it against the current flow before QF-1 and RR-3.
- **Assumed meaning of "Unsigned" (G5):** the party is listed on the document, but no signature is captured in this act, and the book shows "Unsigned". Confirm with product in UP-4 (Definition of Ready).
- **Assumed fees per document:** in multi-document requests, each document's book entry carries its own notarial act fee and EDST. NB-7 adds per-document fee lines if quotes are request-level today.