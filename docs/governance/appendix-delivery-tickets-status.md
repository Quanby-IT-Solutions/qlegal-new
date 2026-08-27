# Appendix §6 — delivery-process tickets: status and what each needs

**Raised:** 2026-08-28 · **Refs:** TICKETS.md §6, Annex C (D-20), Annex E

TICKETS.md §6 lists twelve tickets that "add no app behavior" and whose full text "lives in
the engagement backlog", which is not in this repository. This document assesses each against
what the repository can actually support, delivers what is unambiguous, and states plainly
what the rest need and from whom.

**Nothing here is marked done that is not done.** Where a ticket needs a device, a vendor, a
Client credential or a person, it says so and names the blocker.

## Summary

| Ticket | State | Where it stands |
|---|---|---|
| **GOV-1** | **Done** | Committed `a968b714` and `541d511f`. D-01, D-02, TS decisions, risk register and the RTM are in `docs/governance/`; `pnpm gov:check` enforces them (794 assertions). |
| **DSG-1** | **Blocked — Client** | Design workstream. Held on Annex E #24 (signing determination, `R-05`) for the signing screens, and on Client approval for every proposed (non-annex) screen. Four proposed designs have been built against and their divergences recorded — see below. |
| **REL-1** | **Done** | Committed `34ee6d61` and `ee95e98f`. CI (`mobile-ci.yml`, `mobile-release.yml`), signed builds, environments, the D-15 runbook and the ratcheting quality gates. Signing verified with a throwaway key; the Client's key is `R-15`. |
| **REL-2** | **Blocked — Client** | Store assets, privacy declarations and submission. Needs the Apple and Google accounts (access item **A-13**, `R-15`) and the application ID (`WN-006`). The privacy declaration's *content* is derivable from the storage audit and is the one part that could be drafted now. |
| **OBS-2** | **Blocked — Client** | OBS-1 built the funnel, the consent gate and the dictionary; OBS-2 wires a **vendor** over it. No vendor is selected, and `AnalyticsSink` refuses rather than no-ops so the gap is visible. Production alerting and the OBJ-03 dashboard live in the vendor. |
| **HRD-2** | **Partial** | Per-release SBOM automation is **done** — `gate:sbom` runs in `verify` and in CI, emitting CycloneDX (175 components). The **second MASVS pass** is a release-time activity against a built artefact; HRD-1's first pass is at `docs/security/hrd-1-masvs-m2.md` with finding **F-05** open (TLS pins, `DEV-01`). |
| **QA-1** | **Delivered here** | `scripts/mobile/conformance-pack.mjs` — D-11 pack pairing all **23 approved annex screens** with three-scale evidence, run as a gate. Found and fixed one real gap: Annex A-2 screen 8 had no evidence capture. |
| **QA-2** | **Delivered here (report), blocked (device pass)** | `scripts/mobile/accessibility-report.mjs` — D-12 report over AC-A-01..13: **7 automated, 3 partial, 3 owed**. Added `textContrastGuideline` to the snapshot harness, closing AC-A-02, which nothing had been measuring. |
| **QA-3** | **Blocked — people** | ≥ 8 unassisted participants aged 60+. Recruitment is Client-owned (Sec. 10.1); compensation policy is Annex E #18. Gates M6 (`R-09`, `R-10`). |
| **QA-4** | **Blocked — devices** | Section 5.3 performance targets on the device matrix, which is Annex E **#4** and overdue at M0 (`R-08`). No performance number in this repository is measured on a real handset. |
| **QA-5** | **Delivered here (plan), blocked (drills)** | `scripts/mobile/functional-test-plan.mjs` — the D-09 plan over AC-F-01..08: **3 automated, 3 partial, 2 owed**. Every citation is **checked to exist**, so a renamed test fails the build rather than passing review. AC-F-03's maintenance and forced-update drill is now *runnable* — OPS-1 shipped a real maintenance client — but needs staging and both platforms. |
| **CLO-1** | **Not started — end of engagement** | Handover, knowledge transfer, final RTM and IP transfer. The RTM is generated and current on every run, which is the substantive input; the rest is a closeout activity with nothing to build. |

## QA-1 — what the pack established, and what it did not

`build/evidence/qa-1/design-conformance-pack.md`, regenerated every run.

It pairs each approved Annex A / A-2 screen with the PNGs the owning ticket's snapshot test
wrote at 100 / 150 / 200 %, and **fails the build** when a pairing is missing — so the check
is continuous rather than assembled once at the end, when a mismatch is most expensive.

It found one immediately: **Annex A-2 screen 8 (Review and sign) had no evidence.** The
screen was built and tested for behaviour, and never captured. VID-2's suite now captures it.

The mapping from annex screen to evidence file is **declared, not inferred**. Nothing in
`inapp_09-completed.png` or `del-1/completed@100.png` says they are the same screen, and
guessing would pair the wrong images — showing a reviewer a match that was never checked,
which is worse than no pack.

**The pack does not establish visual equivalence.** No image comparison is performed. Several
screens diverge from their annex deliberately, always to satisfy a criterion the annex
predates, and each divergence is recorded as a written note and linked from its RTM row:
`WN-030` (ONB-10), `WN-042` (DOC-1), `WN-043` (DOC-2), `WN-045` (REQ-1), `WN-050` (VID-2),
`WN-052` (NOT-1), `WN-059` (SET-1's proposed five-tab bar). A reviewer comparing a pair
should read that note first.

## QA-2 — the honest half of the accessibility report

`build/evidence/qa-2/accessibility-conformance-report.md`, regenerated every run.

**AC-A-02 was closed by measuring it.** The snapshot harness asserted five accessibility
guidelines and not `textContrastGuideline`, so "100 % of screens pass WCAG 2.1 AA contrast"
was a claim nothing checked. It now runs on every snapshot at every scale. **Every existing
screen passed on the first run** — the FND-1 palette was already conformant; what was missing
was the measurement, and a claim nobody measures is the one that fails at audit.

**Three criteria cannot be closed here, and the report says so on every run:**

* **AC-A-05** — a VoiceOver / TalkBack walkthrough needs a person and a handset. Lint fails
  on an unlabelled control and the harness asserts focus order, but nothing automated can
  tell whether the *narration* makes sense end to end.
* **AC-A-06** — bold text and high contrast are OS settings a widget test cannot set.
* **AC-A-11** — acceptance is the Client's, and submission needs the technical focal person:
  Annex E open item **#2**, still unnamed.

Three more are **partial** and say what is missing: AC-A-01 does not render the 125 % and
175 % text-size steps separately; AC-A-03 has a per-screen argument rather than a greyscale
render; AC-A-07 grades help content but not the wider Copy Deck, which is DSG-1's.

The RTM's AC-A rows are now generated from this same source, so the report and the matrix
cannot disagree.

## QA-5 — a plan whose citations are checked

`build/evidence/qa-5/functional-test-plan.md`, regenerated every run.

A test plan is a list of claims, and it is written once and read at acceptance — which is
the worst possible time to discover that a cited test was renamed or never written. So every
citation is grepped against the test tree and a miss **fails the build**. It caught two on
its first run, one of them in the generator itself: the corpus walk collected only `.dart`
files, so every citation of a gate self-test looked broken.

It deliberately does **not** judge whether a cited test is a *good* test for its criterion.
That is a reviewer's job, and a script pretending to do it would give the reviewer a reason
to skip.

**Two criteria are owed and say so on every run.** AC-F-05 needs a push transport that does
not exist (`R-03`, `DEV-02`); AC-F-07 needs the device matrix (Annex E #4, `R-08`) and has
**no implementation and none possible here** — its RTM row says exactly that rather than
citing something adjacent.

`pnpm --filter @repo/mobile verify` is the regression suite: every gate holds a ratcheting
baseline that can only tighten, so a regression fails at the commit that causes it rather
than at a QA pass weeks later.

## What would close the blocked ones

| Blocker | Needed from | Unblocks |
|---|---|---|
| Annex E **#2** — technical focal person | Client | AC-A-11, and every Standard DoD item 1 |
| Annex E **#4** — device matrix | Client | QA-3, QA-4, AC-A-05, AC-A-06 |
| Annex E **#18** — participant compensation | Client | QA-3 recruitment |
| Annex E **#24** — signing determination | Client | DSG-1 signing designs, SGN-1 |
| Access item **A-13** — store accounts | Client | REL-2, the OPS-1 store link (`DEV-04`) |
| Analytics vendor selection | Client | OBS-2 |
| `DEV-01` — TLS pins | Client | HRD-2 finding F-05 |
