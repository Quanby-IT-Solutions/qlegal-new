# TS-01 — Single Flutter codebase in the Client monorepo

**Status:** Accepted · **Decided:** 2026-08-27 (M0) · **Owner:** GOV-1 · **TOR:** TS-01, TS-06

## Decision

Both applications ship from one Flutter codebase at `apps/mobile` inside the Client's existing pnpm/Turbo
monorepo. No second framework, no platform-specific fork.

## Context

TS-01 mandates Flutter for iOS and Android from a single codebase "consistent with the Client's existing
`apps/mobile` workspace and monorepo tooling"; any other framework requires justification in the bid and
Client approval. `apps/mobile` already exists as a Turbo Template Flutter client and is wired into
`pnpm-workspace.yaml` and `turbo.json`. TS-06 requires source in the Client's repository under an agreed
branch and pull-request workflow.

## Consequences

- The mobile app is a first-class workspace: `pnpm dev:mobile`, `turbo run` tasks, and the shared Prettier /
  commit tooling apply to it like any other app.
- `packages/contracts` (`packages/contracts/src/modules/v1/`) is the published definition of the `/api/v1`
  surface. Dart models are written against those contracts — see `TS-05`.
- The existing template content in `apps/mobile/lib` (the `todos` feature, its example theme and its
  navigation) is scaffolding, not product code. It is removed by the tickets that claim its space:
  FND-1 for theming, NAV-1 for navigation, DOC-1 for the first real feature. Tracked as risk **R-12**.
- One codebase means one accessibility surface: the FND-2 snapshot harness and the FND-3 semantics lint cover
  both platforms from a single run, which is what makes the per-screen 3-scale evidence affordable.

## Alternatives considered

**Native iOS + Android.** Rejected: doubles every SF-* verification and every screen ticket, and TS-01
requires justification and Client approval to depart from Flutter. No justification exists here.
