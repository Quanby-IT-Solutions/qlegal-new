# FE-01 — Client filter util + hook

**Layer:** Frontend / Next.js
**Package:** `apps/web`
**Depends on:** BE-04 (public term-list endpoint) — mirror BE-03 normalization
**Blocks:** FE-02, FE-03
**Skills:** `nextjs-app-router`, `tanstack-query-orpc`

## Goal

Reusable client-side preview matcher so the composer gives instant feedback (mask preview + block warning) BEFORE hitting send. Server remains authoritative — this is UX only.

## Location

Shared across two features → put in `core/`:
```
apps/web/core/lib/content-filter/
├── normalize.ts          # port of BE-03 normalize.ts (keep in sync)
└── client-filter.ts      # scan(text, terms) → { blocked, maskedText, masked }
```
Hook (TanStack Query) to fetch active terms:
```
apps/web/core/hooks/use-filter-terms.ts
```

## Implementation

- `normalize()` — exact port of BE-03 `normalize.ts` (same 5 steps). Add a comment linking to the backend file so they stay aligned.
- `use-filter-terms.ts` — `useQuery` over the public term-list endpoint from BE-04 (option a), e.g. `orpc.message.getFilterTerms.queryOptions({ staleTime: 5 * 60 * 1000 })`. Returns `{ normalized, action, category }[]`.
- `scan(text, terms)` — mirror BE-03 verdict: `{ blocked: string[], maskedText: string, masked: boolean }`. Pure, no network.

## Acceptance criteria

- [ ] `scan` returns same verdict shape as backend for the canonical cases (`tiwala` → blocked; profanity → masked).
- [ ] `use-filter-terms` fetches + caches the active terms (5 min stale).
- [ ] No raw slur list shipped statically in the bundle — terms come from the API at runtime.
- [ ] `pnpm typecheck` + lint pass.

## Notes

- Follow repo data-fetching conventions: import `orpc` from `@/services/orpc/client`, `useQuery` from `@tanstack/react-query`.
- This is best-effort UX; if the query is still loading, the composer simply skips client preview (server still enforces).
