# [NPC-1] Add Repeatable Next Dev Page Compile Benchmark

**Epic:** `NPC`  
**Source:** Task 1 from `docs/superpowers/plans/2026-08-12-next-page-compile-optimization.md`  
**Priority:** High  
**Dependencies:** None

## Problem

Page compile performance is currently measured manually by starting `next dev`, issuing `curl` requests, and reading Next logs. That makes optimization work subjective and hard to compare across changes.

## User Story

As a developer, I want a repeatable local benchmark for important Next routes so that every compile optimization can be verified with comparable before/after numbers.

## Acceptance Criteria

- Given the web workspace, when `pnpm --filter @repo/web benchmark:page-compiles` runs, then it starts a Next dev server on port `3011` by default.
- Given the dev server is ready, when the benchmark runs, then it requests `/`, `/login`, `/register`, `/dashboard`, `/admin`, and `/appointments/x/meeting` sequentially.
- Given Next emits route logs, when the benchmark completes, then it prints `PAGE_COMPILE_BENCHMARK` followed by JSON lines containing `route`, `status`, `seconds`, and `compileSeconds`.
- Given a different port is needed, when `BENCH_PORT` is set, then the script uses that port.
- Given the benchmark exits, then the spawned Next dev server is stopped.

## Scope

Create:

- `apps/web/scripts/benchmark-page-compiles.mjs`

Modify:

- `apps/web/package.json`

## Implementation Notes

Add a Node script that:

- spawns `pnpm --filter @repo/web exec next dev --turbopack -p <port>`
- waits until `fetch("http://127.0.0.1:<port>")` succeeds
- requests the target routes with `redirect: "manual"`
- captures stdout/stderr logs
- parses `compile: <number>ms` or `compile: <number>s`
- prints machine-readable benchmark lines

Add this script entry to `apps/web/package.json`:

```json
"benchmark:page-compiles": "node scripts/benchmark-page-compiles.mjs"
```

## Verification

Run:

```bash
pnpm --filter @repo/web benchmark:page-compiles
```

Expected:

- server starts successfully
- benchmark outputs `PAGE_COMPILE_BENCHMARK`
- every route has a JSON result

## Definition Of Done

- Benchmark script exists and is runnable.
- `apps/web/package.json` exposes `benchmark:page-compiles`.
- Benchmark result format is stable enough to paste into future tickets and docs.

