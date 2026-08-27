# Change Request Log

**Owner:** GOV-1 · **Opened:** 2026-08-27 (M0) · **Presented:** at **every milestone review** (TOR Sec. 10.4)

TOR Sec. 10.4: any change to scope, design (DES-03), timeline or cost MUST be raised as a written Change
Request stating the change, its rationale, and its impact on scope, schedule, cost, risk, **accessibility and
legal implications**. No change is effective until approved in writing by the Client's authorised signatory.
Work performed on unapproved changes is at the Developer's risk and cost.

| Status | Meaning |
|---|---|
| `Draft` | Being written; not yet submitted. |
| `Submitted` | With the Client, awaiting written decision. |
| `Approved` | Approved in writing by the authorised signatory. Effective from the approval date. |
| `Rejected` | Declined. The original requirement stands unchanged. |
| `Withdrawn` | Withdrawn by the Developer. |

> **Until a CR is `Approved`, the pre-change requirement governs.** Nothing in this log is a working default.

---

## Log

| CR | Title | Raised | Type | Status | Decision date | Signatory |
|---|---|---|---|---|---|---|
| CR-001 | Annex F erratum — assign owning tickets to 26 unowned TOR requirements | 2026-08-27 | Scope / traceability | Submitted | — | — |
| CR-002 | Annex F erratum — resolve 44 multi-claimed TOR requirements to a single owner | 2026-08-27 | Scope / traceability | Submitted | — | — |

---

## CR-001 — Annex F erratum: 26 unowned TOR requirements

**Change.** Assign an owning ticket to the 26 numbered TOR items that Annex F's ticket register does not
claim: `OBJ-01`, `OBJ-02`, `OBJ-04`, `OBJ-05`, `OBJ-06`, `OBJ-08`, `INT-01`, `INT-09`, `FR-GEN-04`,
`FR-GEN-06`, `SF-04`, `SF-06`, `SF-08`, `SF-21`, `SEC-15`, `DES-01`, `DES-03`, `DES-04`, `DES-10`, `DES-11`,
`D-03`, `D-06`, `D-07`, `D-08`, `AC-N-02`, `AC-N-04`. The proposed owner and the reasoning for each are in
`rtm-ownership.json` under `orphans`, and each appears in `D-20-rtm.md` marked `Provisional`.

**Rationale.** Annex C states "No row may be left without an owning ticket", and TICKETS §2 sequencing rule 7
states "Every MUST requirement maps to an RTM row — no orphan rows at any milestone". Annex F as written
cannot satisfy either. Where TICKETS §4 already names an owner (e.g. `OBJ-01 → QA-1`, `D-06/07/08 → REL-1`)
the proposal simply records it; the remainder are the Developer's recommendation.

**Impact.**
- *Scope:* none. No requirement is added, removed or altered — only its owner is named. Several proposals
  (`SF-04`, `SF-06`, `SF-08`, `SF-21`, `FR-GEN-04`) move work into FND-1, which already carries the type
  scale, contrast report and component library; this consolidates rather than adds.
- *Schedule:* none, provided the CR is decided at the M0 review. Deciding later risks FND-1 building the Back
  control and disabled-state treatment without an RTM row to evidence them.
- *Cost:* none.
- *Risk:* reduces R-11. Unresolved, the exposure is a requirement that is never built because no ticket owned it.
- *Accessibility:* **material.** `SF-04`, `SF-06`, `SF-08` and `SF-21` are accessibility requirements currently
  unowned. `AC-N-04` (privacy verification) and `DES-11` (Qee alt-text) likewise. Leaving them unowned would
  mean four SF-* obligations with no acceptance evidence at the QA-2 gate.
- *Legal:* `SEC-15` (Developer as personal information processor, RA 10173) is currently unowned. It is a
  contractual data-protection obligation and is proposed to HRD-1 alongside SEC-14.

**If rejected.** The Client nominates alternative owners; the RTM is regenerated from the amended
`rtm-ownership.json`. The rows may not remain unowned.

---

## CR-002 — Annex F erratum: 44 multi-claimed TOR requirements

**Change.** Record a single owning ticket for each requirement claimed by two or more tickets in Annex F,
per the resolutions in `rtm-ownership.json` under `multiClaim`. Of the 44, TICKETS §4.1 or DOMAIN-MODEL
already resolves 20 (those are recorded, not proposed); 14 follow unambiguously from Annex F's own family
assignments (e.g. QA-2 owns `AC-A-01..13`, QA-4 owns `PERF-01..11`); the remaining rows marked `Provisional`
in `D-20-rtm.md` are the Developer's recommendation.

Two deliberate exceptions are preserved rather than collapsed:
- **`FR-GEN-11` → FND-1 + FND-6.** TICKETS §4.1 splits it explicitly (FND-1: sizing, spacing, gestures,
  confirmation; FND-6: timeout extension). Recorded verbatim.
- **`SEC-13` → HRD-2, with HRD-1 as contributing evidence.** Annex F splits it into an M2 first pass and a
  final pass; HRD-2 carries D-13 and therefore the row.

**Rationale.** Annex C requires exactly one owning ticket per requirement so that acceptance evidence has one
home. Where two tickets both claim a requirement, either both build it (duplicated, divergent — the exact
failure DOMAIN-MODEL's "built once and consumed, never re-implemented" rule exists to prevent) or neither
does. The governing principle applied is TICKETS §4.1's own: **the ticket that builds the capability owns the
row; tickets that consume it are recorded as consumers.**

**Impact.**
- *Scope:* none — ownership only. Consumers are recorded in the RTM's Consumers column and keep citing the
  requirement for context.
- *Schedule:* two proposals have sequencing consequences worth the Client's attention:
  - `SF-02` → **FND-2** (not SET-1). SF-02 is the scaling capability; SET-1 owns only its placement in
    Settings (`FR-SET-01`, per §4.1). Assigning SF-02 to SET-1 instead would defer its acceptance evidence
    from Wave 1 to Wave 3, after the M2 accessibility gate has already passed.
  - `NFR-OFF-04` → **FND-6**. TICKETS §4 and DOMAIN-MODEL both name FND-6 the owner of `NFR-OFF-01..07`,
    but Annex F's register omits `NFR-OFF-04` from FND-6 and leaves it split across DOC-2, DEL-1 and SUP-1 —
    none of which covers the whole obligation, so no single ticket could evidence AC-N-02.
- *Cost:* none.
- *Risk:* reduces R-11.
- *Accessibility:* `SF-07`, `SF-10`, `SF-12`, `SF-14`, `SF-18`..`SF-24`, `SF-26`..`SF-32` and `SF-35` are all
  in this set. Single ownership is what makes the FR-GEN-11 automated measurement check meaningful — a rule
  owned by four screen tickets is a rule verified by inspection, which FR-GEN-11 explicitly rejects.
- *Legal:* `SEC-08` (consent recorded server-side with timestamp and version) is proposed to ONB-7, which
  already owns consent capture and which FND-5 explicitly defers to. RA 10173 consent evidence therefore has
  exactly one implementation and one audit trail.

**Items deliberately excluded from this CR.** `SF-20` is proposed to ONB-2, but Annex F assigns the same
progress-indicator rule to NAV-1 as `FR-GEN-02`. That is a genuine conflict in the source documents, not a
gap the Developer should close unilaterally; it is raised separately as `WN-003` for Client direction.

**If rejected.** The Client nominates alternative owners; the RTM is regenerated. The rows may not remain
multi-claimed.
