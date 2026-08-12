# [NPC-8] Final Verification And Regression Check

**Epic:** `NPC`  
**Source:** Task 8 from `docs/superpowers/plans/2026-08-12-next-page-compile-optimization.md`  
**Priority:** High  
**Dependencies:** `NPC-1`, `NPC-2`, `NPC-3`, `NPC-4`, `NPC-5`, `NPC-6`, `NPC-7`

## Problem

Compile optimizations can shift code across dynamic boundaries while preserving type correctness. A final pass is needed to verify compile gains, route behavior, and regression risk across public, auth, protected, admin, and meeting flows.

## User Story

As the team accepting the optimization work, I want final benchmark and smoke-test evidence so that we know page compiles improved without breaking critical flows.

## Acceptance Criteria

- Given all optimization tickets are complete, when `pnpm --filter @repo/web typecheck` runs, then it passes.
- Given all optimization tickets are complete, when `pnpm --filter @repo/web lint` runs, then it passes or unrelated pre-existing failures are documented.
- Given the final benchmark runs, then cold `/`, `/login`, `/dashboard`, and `/admin` compile times are lower than the `17.6-19.3s` baseline or the remaining bottleneck is documented.
- Given the final benchmark runs, then `/appointments/x/meeting` compile time is lower than the `8.3s` route-specific baseline or the remaining bottleneck is documented.
- Given the smoke routes are opened, then public, auth, protected redirect, and meeting shell behavior are preserved.

## Scope

Create:

- `docs/performance/next-page-compile-benchmark.md`

Modify:

- none unless verification reveals regressions

## Implementation Notes

Run the full verification sequence:

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web lint
pnpm --filter @repo/web benchmark:page-compiles
```

Start dev server:

```bash
pnpm --filter @repo/web dev
```

Open and smoke check:

- `http://localhost:3001/`
- `http://localhost:3001/login`
- `http://localhost:3001/register`
- `http://localhost:3001/dashboard`
- `http://localhost:3001/appointments/x/meeting`

Create `docs/performance/next-page-compile-benchmark.md` with baseline and final `PAGE_COMPILE_BENCHMARK` output.

## Verification

Expected:

- public home renders
- login/register render and mode switching works
- protected routes redirect when unauthenticated
- meeting page renders the prejoin/connection state
- dynamic panels load when opened

## Definition Of Done

- Final static checks are recorded.
- Final benchmark output is documented.
- Smoke test results are documented.
- Remaining compile bottlenecks, if any, are listed with likely next tickets.

## Completion Notes

- Created `docs/performance/next-page-compile-benchmark.md`.
- Recorded final `typecheck`, `lint`, benchmark, smoke checks, and remaining bottlenecks.
- Final uncontended benchmark showed `/`, `/login`, `/dashboard`, and `/admin` below the `17.6-19.3s` baseline.
- Final uncontended benchmark showed `/appointments/x/meeting` at `7.3s` compile, below the `8.3s` route-specific baseline.

Final benchmark:

```text
PAGE_COMPILE_BENCHMARK
{"route":"/","status":200,"seconds":13.524,"compileSeconds":12.2}
{"route":"/login","status":200,"seconds":2.619,"compileSeconds":2.3}
{"route":"/register","status":200,"seconds":1.213,"compileSeconds":1.128}
{"route":"/dashboard","status":307,"seconds":6.521,"compileSeconds":6.2}
{"route":"/admin","status":307,"seconds":1.826,"compileSeconds":1.479}
{"route":"/appointments/x/meeting","status":200,"seconds":7.547,"compileSeconds":7.3}
```
