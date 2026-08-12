# [NPC-5] Reduce Root Layout Compile Surface

**Epic:** `NPC`  
**Source:** Task 5 from `docs/superpowers/plans/2026-08-12-next-page-compile-optimization.md`  
**Priority:** Medium  
**Dependencies:** `NPC-1`

## Problem

`apps/web/app/layout.tsx` directly imports global providers, UI helpers, env validation, global CSS, and `@/services/orpc/orpc-server`. Because the root layout applies to every route, unnecessary root imports increase the first page compile cost for public, auth, admin, and protected pages.

## User Story

As a developer loading any page in dev, I want the root layout to expose the smallest practical compile surface so that route compiles do not pull unrelated client/provider code earlier than needed.

## Acceptance Criteria

- Given `app/layout.tsx`, then direct client provider imports are moved behind a single `RootClientProviders` client boundary.
- Given provider order, then it remains `AuthProvider` > `QueryProvider` > `NavigationLayoutProvider` > `ThemeProvider`.
- Given `@/services/orpc/orpc-server`, then the ticket records whether it must remain a global side effect or can move to exact server modules.
- Given `/` and `/login` are benchmarked, then compile time is no worse than before this ticket.
- Given protected server loaders run, then behavior is preserved.
- Given `pnpm --filter @repo/web typecheck` runs, then it passes.

## Scope

Create:

- `apps/web/core/components/root-client-providers.tsx`

Modify:

- `apps/web/app/layout.tsx`
- `apps/web/services/orpc/orpc-server.ts` only if the audit shows a required move or small support change

## Implementation Notes

Create `RootClientProviders` as a `"use client"` component that wraps children with:

- `AuthProvider`
- `QueryProvider`
- `NavigationLayoutProvider`
- `ThemeProvider`
- `BreakpointIndicator`
- `LegacyBrowserBanner`
- `Toaster`

Replace the provider JSX in `app/layout.tsx` with:

```tsx
<RootClientProviders>{children}</RootClientProviders>
```

Audit `orpc-server` with:

```bash
rg -n "orpc-server|server client|createORPC|os\\.|router" apps/web/services apps/web/features apps/web/app
```

If it is only needed by server actions/loaders, move imports to the exact modules. If it must remain a global side effect, leave it and document the reason.

## Verification

Run:

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web benchmark:page-compiles
```

Smoke check:

- `/` renders
- `/login` renders
- `/dashboard` redirects or renders as before
- auth/query/theme behavior still works

## Definition Of Done

- Root client providers are grouped into a focused boundary.
- `orpc-server` global import is audited and documented.
- Benchmark result is recorded.

## Completion Notes

- Added `RootClientProviders` as the focused client boundary for the root provider tree.
- Preserved provider order: `AuthProvider` > `QueryProvider` > `NavigationLayoutProvider` > `ThemeProvider`.
- Audited `orpc-server` with the requested search. `orpcServer` is not imported by feature/server modules, and the only `orpc-server` import remains the root layout side-effect import, so no exact server-module move was available in this ticket.

Benchmark rerun after the change:

```text
PAGE_COMPILE_BENCHMARK
{"route":"/","status":200,"seconds":12.783,"compileSeconds":11.4}
{"route":"/login","status":200,"seconds":2.352,"compileSeconds":2.2}
{"route":"/register","status":200,"seconds":1.205,"compileSeconds":1.127}
{"route":"/dashboard","status":307,"seconds":6.476,"compileSeconds":6.1}
{"route":"/admin","status":307,"seconds":1.564,"compileSeconds":1.371}
{"route":"/appointments/x/meeting","status":200,"seconds":7.518,"compileSeconds":7.3}
```
