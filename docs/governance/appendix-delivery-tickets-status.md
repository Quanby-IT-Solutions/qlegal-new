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
| **REL-2** | **Partial — declaration delivered, submission blocked** | `scripts/mobile/privacy-declaration.mjs` — the D-16 store privacy declaration, **generated from the code** and failing the build when a declared data drawer no longer exists. Store assets and submission still need the Apple and Google accounts (access item **A-13**, `R-15`) and the application ID (`WN-006`). |
| **OBS-2** | **Partial — spec delivered, vendor blocked** | `scripts/mobile/funnel-spec.mjs` — the OBJ-03 funnel definition and alert thresholds, generated from OBS-1's event dictionary and failing when a stage names an event the app cannot emit. **9 onboarding stages, 7 conversion stages, 6 alerts.** The vendor wiring itself needs a vendor; the completion *target* is Annex E #3 and left deliberately blank. |
| **HRD-2** | **Partial — closure tracked, second pass blocked** | Per-release SBOM automation is **done** (`gate:sbom`, CycloneDX, 175 components). `scripts/mobile/masvs-remediation.mjs` now re-checks, on every run, the control that closed each of HRD-1's four closed findings — **4 closed, 5 open, 1 accepted**. The second pass needs a signed build (**A-13**); every open finding is Client-owned. |
| **QA-1** | **Delivered here** | `scripts/mobile/conformance-pack.mjs` — D-11 pack pairing all **23 approved annex screens** with three-scale evidence, run as a gate. Found and fixed one real gap: Annex A-2 screen 8 had no evidence capture. |
| **QA-2** | **Delivered here (report), blocked (device pass)** | `scripts/mobile/accessibility-report.mjs` — D-12 report over AC-A-01..13: **7 automated, 3 partial, 3 owed**. Added `textContrastGuideline` to the snapshot harness, closing AC-A-02, which nothing had been measuring. |
| **QA-3** | **Blocked — people** | ≥ 8 unassisted participants aged 60+. Recruitment is Client-owned (Sec. 10.1); compensation policy is Annex E #18. Gates M6 (`R-09`, `R-10`). |
| **QA-4** | **Blocked — devices** | Section 5.3 performance targets on the device matrix, which is Annex E **#4** and overdue at M0 (`R-08`). No performance number in this repository is measured on a real handset. |
| **QA-5** | **Delivered here (plan), blocked (drills)** | `scripts/mobile/functional-test-plan.mjs` — the D-09 plan over AC-F-01..08: **3 automated, 3 partial, 2 owed**. Every citation is **checked to exist**, so a renamed test fails the build rather than passing review. AC-F-03's maintenance and forced-update drill is now *runnable* — OPS-1 shipped a real maintenance client — but needs staging and both platforms. |
| **CLO-1** | **Partial — index delivered, closeout owed** | `scripts/mobile/handover-pack.mjs` — the D-17 handover index, generated on every run so it is already accurate whenever closeout comes. Knowledge transfer, IP transfer and RTM sign-off remain end-of-engagement activities needing people, the Client's accounts (**A-13**) and the focal person (**#2**). |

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

## REL-2 — a privacy declaration generated from the code

`build/evidence/rel-2/store-privacy-declaration.md`, regenerated every run.

Apple's Privacy Nutrition Label and Google Play's Data Safety form ask the same five
questions about every category of data an app touches. All five are answerable from this
repository, so the declaration is generated rather than filled in from memory — a form
completed by hand at submission describes what someone remembered six months earlier.

**Nine categories, seven linked to identity.** Identity documents are the one category
declared as *never stored on the device*: ONB-8 and ONB-9 hand the capture to the KYC
provider and delete the temporary camera file. Analytics is declared **unlinked**, which
OBS-1's design makes true rather than aspirational — no event carries a name, an email or a
document title, and the analytics gate fails on any network path out of that layer.

A declared drawer that no longer exists in the source **fails the build**. A published
declaration that does not match the app is a false statement to a regulator, not a stale
document. The check's first draft searched only the declared vault doors and immediately
fired on correct code — a door is the route that *constructs* a store, while the prefix
belongs to the store class it constructs — so it now searches the library. A gate that fails
on correct code is a gate whose threshold gets widened until it holds nothing.

It cannot describe what the **backend** does after the data arrives: server-side retention,
onward sharing and sub-processors are the Client's to state, and Annex E #14 is still open.

## OBS-2 — the half a vendor has to be configured with

`build/evidence/obs-2/obj-03-funnel-spec.md`, regenerated every run.

No analytics vendor is selected, so the wiring cannot be done. What a vendor must be
*configured with* can be, and it is the half carrying the product decisions rather than the
integration work: nine onboarding stages ordered as the user experiences them, seven
conversion stages, and six alert thresholds.

The funnel is built from **one event with a step filter**, not ten bespoke events — a
dictionary that grows an event per screen is one nobody keeps in step with the app. Every
threshold is a **rate over a window**, never a raw count: a count alarm fires on a busy
Tuesday and stays silent through a quiet outage. A stage naming an event the app cannot emit
fails the build, because a spec describing a dashboard nobody can build gets configured,
shows zero, and the zero is read as a product failure.

**The completion target is left blank.** OBJ-03's target rate is Annex E open item #3. A
funnel measured against an invented number is worse than an unmeasured funnel: it produces
confident reports about a goal nobody set.

And the dashboard must state that the funnel measures **consenting** users — consent
defaults to off (`WN-019`), and reporting a consented sample as a population is the mistake
that note exists to prevent.

## HRD-2 — closure that is re-checked, not remembered

`build/evidence/hrd-2/masvs-remediation-status.md`, regenerated every run.

Per-release SBOM automation is delivered. The second MASVS pass is a review against a built,
signed artefact and needs the signing key (**A-13**).

What was added is the part that decays fastest: for each of HRD-1's four closed findings, the
**control that closed it is re-checked on every run**. A findings table written at M2 and
re-read at M6 tells you what was true in August, and a regression that silently reopens a
High finding — `PersistCookieJar` reappearing, `usesCleartextTraffic` returning to the
manifest — is a one-line change somebody could make in good faith.

The check fired on correct code first time round: `api_client.dart` and the manifest both
*explain* their fix in a comment, and the search matched its own fix note. Comments are now
stripped first. That is the second occurrence of this exact mistake in this repository
(`WN-064`), and the second time the fix was to correct what the check measures rather than to
loosen it.

**All five open findings are Client-owned** — TLS pins (`DEV-01`), the retention limit (#14),
authenticated transport (`R-01`), the root/jailbreak policy (#15) and ONB-5's example email
address (`WN-036`). None is a Developer task waiting to be done.

## CLO-1 — a handover index that is never out of date

`docs/governance/D-17-handover-pack.md`, regenerated every run.

A handover written at the end is written by someone reconstructing decisions from memory, six
months after making them, at the point everyone is least available. This is generated from
the repository, so it is already accurate whenever the engagement ends.

The orientation prose is hand-written — "why is it built this way" is not derivable from a
file listing — and states the four things a new engineer needs first: that every unimplemented
integration **refuses** rather than no-ops; that divergences from an approved design are
**recorded**, never resolved unilaterally; that the gates are the specification and a gate
failing on correct code is fixed by correcting what it measures; and that Client-owned gaps
are tracked rather than worked around.

Everything countable is counted from the source: 23 gates, 307 RTM rows, 65 written notes,
23 risks, 40 evidence sets. A test asserts that **every gate in the verify chain is described
in the index and vice versa** — an undescribed gate is one the next engineer disables because
they cannot tell what it holds. It caught the index omitting itself on the first run.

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
