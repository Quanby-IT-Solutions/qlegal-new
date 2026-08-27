# Governance

Milestone **M0** artefacts, owned by ticket **GOV-1**. These are living documents: reviewed weekly and
resubmitted at every milestone review.

| Document | Deliverable | What it is |
|---|---|---|
| [`D-01-inception-report.md`](D-01-inception-report.md) | D-01 | Work plan mapped to M0–M7 and the four waves, team roster, environment/access requirements, communication plan, risk summary |
| [`D-02-technical-architecture.md`](D-02-technical-architecture.md) | D-02 | App architecture, state management, navigation model, `/api/v1` integration, offline strategy, security design |
| [`decisions/`](decisions/) | — | TS-01..TS-05 decision records |
| [`risk-register.md`](risk-register.md) | — | Sec. 10.5 register, reviewed weekly |
| [`open-items.md`](open-items.md) | — | All 25 Annex E `[TO BE CONFIRMED]` items with owner and needed-by date |
| [`change-request-log.md`](change-request-log.md) | — | Sec. 10.4 log, presented at every milestone review |
| [`written-notes.md`](written-notes.md) | — | DES-04 register of conflicts raised in writing |
| [`D-20-rtm.md`](D-20-rtm.md) | D-20 | Requirements Traceability Matrix (Annex C) — **generated, do not hand-edit** |
| [`rtm-ownership.json`](rtm-ownership.json) | — | Ownership resolution feeding the RTM, with the basis for every call |
| [`weekly-report-template.md`](weekly-report-template.md) | — | Sec. 10.2.6 weekly written report |

## Commands

```bash
pnpm gov:check   # verify governance state — run in CI and before every milestone submission
pnpm gov:rtm     # regenerate D-20-rtm.md after a ticket updates its evidence or ownership changes
```

`pnpm gov:check` asserts what the TOR requires rather than trusting review:

- the RTM is up to date and every requirement has exactly one owning ticket (Annex C — **no orphan rows**);
- every Annex F ticket owns at least one row, and no resolution contradicts TICKETS §4.1;
- all 25 Annex E open items are logged with an owner and a needed-by date (TICKETS §2 rule 5);
- the risk register carries every entry Sec. 10.5 mandates, including the four Sec. 3.5 backend gaps;
- every `Provisional` RTM row is covered by an open Change Request;
- a TS-01..TS-05 decision record exists for each;
- the shipped platform floors match decision record TS-02 (iOS 15.0, Android API 26).

## Test case IDs

An RTM row that has started must cite a Test Case ID, and `pnpm gov:check` fails if that ID does not
resolve to a real test — so the trace cannot go stale or decorative. GOV-1's own cases are the
`TC-GOV-1-*` suites in `scripts/governance/governance.test.mjs`; later tickets add their own, and QA-5
absorbs the register into D-09.

## Updating the RTM as a build ticket

Edit **only** the `Implementation Ref`, `Test Case ID`, `Test Result` and `Evidence` cells of your rows in
`D-20-rtm.md`; regeneration carries them forward. Ownership changes go through `rtm-ownership.json` and,
where they change what Annex F says, a Change Request.
