# [NPC-2] Lazy Load Guided Tours From Authenticated Navigation

**Epic:** `NPC`  
**Source:** Task 2 from `docs/superpowers/plans/2026-08-12-next-page-compile-optimization.md`  
**Priority:** High  
**Dependencies:** `NPC-1`

## Problem

`apps/web/features/navigation/components/site-nav.tsx` statically imports guided-tour launchers and `GuidedToursProvider`. The guided-tour feature is about 6,904 lines and uses `nextstepjs`, so authenticated site route compiles pay for guided-tour code even when the user does not start a tour.

## User Story

As a developer navigating authenticated pages in dev, I want guided tours loaded after the base navigation is compiled so that common page compiles are not blocked by tour code.

## Acceptance Criteria

- Given `SiteNav` renders for an authenticated route, when the route compiles, then guided-tour implementation modules are behind a dynamic import boundary.
- Given a role that previously saw guided-tour launchers, when the page hydrates, then those launchers still appear.
- Given `/dashboard` is benchmarked after this change, then compile time is lower than the recorded baseline or the ticket records why it did not improve.
- Given `pnpm --filter @repo/web typecheck` runs, then it passes.

## Scope

Create:

- `apps/web/features/guided-tours/components/guided-tour-launchers.tsx`

Modify:

- `apps/web/features/navigation/components/site-nav.tsx`

## Implementation Notes

Create a focused client component that imports and renders the existing guided-tour provider and launchers:

- `BookNotarizationTourLauncher`
- `ClientDashboardTourLauncher`
- `EnpDashboardTourLauncher`
- `GuidedToursProvider`
- `IenLiveEnpTourLauncher`
- `NotarialBookTourLauncher`

In `site-nav.tsx`, remove the static imports for those modules and load the new component with `next/dynamic`:

```tsx
const GuidedTourLaunchers = dynamic(
	() =>
		import("@/features/guided-tours/components/guided-tour-launchers").then(
			(mod) => mod.GuidedTourLaunchers
		),
	{ ssr: false }
)
```

Replace the existing guided-tour JSX block with:

```tsx
<GuidedTourLaunchers role={role} />
```

## Verification

Run:

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web benchmark:page-compiles
```

Smoke check:

- authenticated nav renders
- guided-tour launchers still appear after hydration for eligible roles

## Definition Of Done

- Guided-tour implementation is no longer statically imported by `site-nav.tsx`.
- Authenticated navigation behavior is preserved.
- Before/after benchmark results are recorded in the PR or ticket notes.

