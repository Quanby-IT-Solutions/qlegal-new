# [NPC-7] Audit Hugeicons And Heavy Import Strategy

**Epic:** `NPC`  
**Source:** Task 7 from `docs/superpowers/plans/2026-08-12-next-page-compile-optimization.md`  
**Priority:** Medium  
**Dependencies:** `NPC-1`

## Problem

`@hugeicons/core-free-icons` is about 54 MB in `node_modules` and is imported in about 161 web files. Other heavy imports include `motion/react`, `nextstepjs`, LiveKit, `recharts`, `pdf-lib`, Mux, and GSAP. Without a report, hot-path import cleanup can become unfocused and risky.

## User Story

As a developer optimizing page compiles, I want a report of heavy import usage so that icon and dependency cleanup starts with hot route paths instead of broad rewrites.

## Acceptance Criteria

- Given `pnpm --filter @repo/web report:heavy-imports`, then it prints counts and representative files for known heavy dependencies.
- Given hot-path files in root, auth, site nav, and meeting routes, then the first cleanup batch targets only those paths.
- Given Hugeicons replacements are made, then they preserve visible UI behavior.
- Given a batch is complete, then `typecheck` passes and benchmark results are recorded.
- Given the codebase has 161 Hugeicons import sites, then this ticket does not attempt to rewrite all of them in one commit.

## Scope

Create:

- `apps/web/scripts/report-heavy-imports.mjs`

Modify:

- `apps/web/package.json`
- targeted hot-path files found by the report

## Implementation Notes

The report should scan `apps/web` `.ts` and `.tsx` files for:

- `@hugeicons/core-free-icons`
- `motion/react`
- `nextstepjs`
- `@livekit/components-react`
- `recharts`
- `pdf-lib`
- `@mux/mux-player-react`
- `gsap`

Add this script entry:

```json
"report:heavy-imports": "node scripts/report-heavy-imports.mjs"
```

For icon cleanup, start with files loaded by root, auth, site nav, and meeting route. Replace Hugeicons with either existing local SVGs or a smaller icon source already available in the project. Keep each batch small and measurable.

## Verification

Run:

```bash
pnpm --filter @repo/web report:heavy-imports
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web benchmark:page-compiles
```

Smoke check changed UI areas visually in dev.

## Definition Of Done

- Heavy import report exists.
- First hot-path import cleanup batch is complete.
- No broad unrelated icon rewrite is included.
- Benchmark result is recorded.

## Completion Notes

- Added `pnpm --filter @repo/web report:heavy-imports` via `apps/web/scripts/report-heavy-imports.mjs`.
- The report scans web `.ts` and `.tsx` source files for actual static/dynamic imports of the known heavy dependencies, prints file/import counts, representative files, hot-path files, and recursive package bytes where available.
- First cleanup batch was intentionally limited to the root hot path: `core/components/ui/sonner.tsx` no longer imports `@hugeicons/core-free-icons` or `@hugeicons/react`.
- Hugeicons was not broadly rewritten; the report now shows `@hugeicons/core-free-icons` in 160 source files after removing the root toaster import.

Heavy import report summary after the cleanup:

```text
@hugeicons/core-free-icons: files=160 importSites=160 nodeModulesEntryBytes=22912474
motion/react: files=23 importSites=23 nodeModulesEntryBytes=133
nextstepjs: files=40 importSites=40 nodeModulesEntryBytes=185435
@livekit/components-react: files=7 importSites=7 nodeModulesEntryBytes=3062912
recharts: files=3 importSites=3 nodeModulesEntryBytes=6701107
pdf-lib: files=5 importSites=6 nodeModulesEntryBytes=19461112
@mux/mux-player-react: files=1 importSites=1 nodeModulesEntryBytes=243942
gsap: files=1 importSites=1 nodeModulesEntryBytes=6258071
```

Benchmark after the cleanup:

```text
PAGE_COMPILE_BENCHMARK
{"route":"/","status":200,"seconds":12.572,"compileSeconds":11.2}
{"route":"/login","status":200,"seconds":2.389,"compileSeconds":2.2}
{"route":"/register","status":200,"seconds":1.153,"compileSeconds":1.079}
{"route":"/dashboard","status":307,"seconds":6.229,"compileSeconds":5.9}
{"route":"/admin","status":307,"seconds":1.558,"compileSeconds":1.369}
{"route":"/appointments/x/meeting","status":200,"seconds":7.299,"compileSeconds":7}
```
