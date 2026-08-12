# [NPC-6] Lazy Load Auth Development-Only UI

**Epic:** `NPC`  
**Source:** Task 6 from `docs/superpowers/plans/2026-08-12-next-page-compile-optimization.md`  
**Priority:** Medium  
**Dependencies:** `NPC-1`

## Problem

`apps/web/features/auth/components/full-page-social-auth.tsx` statically imports `AuthDevAccessCollapsible`, but that UI only appears in development. Auth pages already compile several client modules, and dev-only UI should not block the base login/register compile.

## User Story

As a developer opening `/login` or `/register`, I want development-only auth tools loaded after the base auth UI so that auth route compiles stay smaller.

## Acceptance Criteria

- Given `full-page-social-auth.tsx`, then `AuthDevAccessCollapsible` is dynamically imported.
- Given `env.NODE_ENV !== "development"`, then the development access UI is not rendered.
- Given `env.NODE_ENV === "development"`, then the development access UI still appears after hydration.
- Given `/login` and `/register` are benchmarked after this change, then compile time improves or remains no worse.
- Given `pnpm --filter @repo/web typecheck` runs, then it passes.

## Scope

Modify:

- `apps/web/features/auth/components/full-page-social-auth.tsx`

## Implementation Notes

Remove the static import:

```tsx
import { AuthDevAccessCollapsible } from "@/features/auth/components/auth-dev-access-collapsible"
```

Import `dynamic` from `next/dynamic` and add:

```tsx
const AuthDevAccessCollapsible = dynamic(
	() =>
		import("@/features/auth/components/auth-dev-access-collapsible").then(
			(mod) => mod.AuthDevAccessCollapsible
		),
	{ ssr: false }
)
```

Keep the existing footer condition:

```tsx
<AuthBrandShell footer={env.NODE_ENV === "development" ? <AuthDevAccessCollapsible /> : null}>
```

## Verification

Run:

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web benchmark:page-compiles
```

Smoke check:

- `/login` renders
- `/register` renders
- development auth collapsible still appears in development

## Definition Of Done

- Dev-only auth UI is lazy loaded.
- Auth behavior is preserved.
- Benchmark result is recorded.

## Completion Notes

- Replaced the static `AuthDevAccessCollapsible` import in `full-page-social-auth.tsx` with a `next/dynamic` client-only import.
- Kept the existing `env.NODE_ENV === "development"` footer condition, so production does not render the development access UI.
- Added a source-level regression test to keep the dev-only auth UI outside the static auth page compile surface.

Benchmark after the change:

```text
PAGE_COMPILE_BENCHMARK
{"route":"/","status":200,"seconds":12.211,"compileSeconds":10.9}
{"route":"/login","status":200,"seconds":2.402,"compileSeconds":2.2}
{"route":"/register","status":200,"seconds":1.223,"compileSeconds":1.148}
{"route":"/dashboard","status":307,"seconds":6.125,"compileSeconds":5.8}
{"route":"/admin","status":307,"seconds":1.655,"compileSeconds":1.465}
{"route":"/appointments/x/meeting","status":200,"seconds":7.557,"compileSeconds":7.3}
```
