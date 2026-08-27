# Mobile quality gates (REL-1)

The checks `.github/workflows/mobile-ci.yml` runs, kept here as plain Node scripts so a developer runs
exactly what CI runs — `pnpm mobile:verify` — instead of finding out at review time.

| Script | Requirement | What it enforces |
|---|---|---|
| `analyzer-gate.mjs` | NFR-REL-03 | Zero analyzer errors; zero warnings or infos beyond `apps/mobile/analysis_baseline.json`. Baseline may shrink, never grow. |
| `coverage-gate.mjs` | NFR-REL-04 | Business-logic coverage never regresses and converges on 70%; a widget test per onboarding screen; a primary-journey integration test once onboarding exists. |
| `release-gate.mjs` | TS-07, TS-08 | No credential-bearing file bundled, committed, or present in a built artifact; all three environments configured; signing readiness reported. |
| `sbom.mjs` | TS-07, HRD-2 hook | CycloneDX SBOM from `pubspec.lock`; fails on any dependency that is not pinned. |
| `play-upload.mjs` | TS-07, D-07 | Uploads a signed `.aab` to Google Play internal testing through Google's published API. |
| `lib/gates.mjs` | — | Shared parsing: analyzer machine format, lcov, glob matching. |

```bash
pnpm mobile:verify        # every gate, in pipeline order
pnpm mobile:gates:test    # the gates' own tests (86 cases, TC-REL-1-01..21)
```

## Why the gates are differential

NFR-REL-03 says "zero **new** warnings" and NFR-REL-04 fixes a coverage percentage against a codebase
that is still Turbo Template scaffolding (risk R-12). Both compare the build against a recorded state,
so that state lives in the repository — `analysis_baseline.json` and `coverage_gate.json` — and the
comparison is mechanical. Without it, "zero new warnings" degrades into "nobody counted", and the
alternative — failing on the 43 pre-existing template issues — would ship a permanently red pipeline,
which TOR Sec. 9.1 makes grounds for rejecting a submission.

Both files may only be tightened. `--update` refuses to baseline an analyzer `ERROR` and refuses to
lower the coverage floor.

## Gates that arm themselves

The per-screen widget-test gate and the primary-journey integration-test gate resolve to "nothing
required" until the first real onboarding screen exists, then become binding automatically. No future
ticket has to remember to switch them on, and neither can be satisfied by an empty test written to
silence a gate for a flow that does not exist yet.

Full operating instructions, signing and distribution: `docs/deployment/D-15-mobile-build-release-runbook.md`.
