# BE-03 — `ContentFilterService`

**Layer:** Backend / NestJS
**Package:** `apps/backend`
**Depends on:** BE-01
**Blocks:** BE-04, BE-05 (cache invalidation), FE-01 (mirror logic)
**Skills:** `nestjs-framework`, `drizzle-postgres`, `testing-strategies`

## Goal

Single shared service that normalizes text, matches it against active filter terms, and returns a verdict. Used by both send paths and the admin module.

## Location

Create a **common module** (used by multiple features, per backend rules):

```
apps/backend/src/common/content-filter/
├── content-filter.module.ts
├── content-filter.service.ts
├── content-filter.service.spec.ts
└── normalize.ts            # pure fn, exported for reuse (BE-02 seed, BE-05)
```

`ContentFilterModule` exports `ContentFilterService`. Import it in `MessagesModule` and `SessionsModule` (BE-04).

## API

```ts
export type FilterVerdict = {
	// competitor / action=block terms that were hit → caller rejects the send
	blocked: { term: string; category: string }[]
	// final content with action=mask terms replaced by **** of equal length
	maskedText: string
	// true if any masking happened
	masked: boolean
}

@Injectable()
export class ContentFilterService implements OnModuleInit {
	async onModuleInit(): Promise<void>   // warm cache
	async refresh(): Promise<void>        // reload terms from DB (called by BE-05 on mutation)
	scan(text: string): FilterVerdict     // synchronous, uses in-memory cache
}
```

## `normalize.ts` (pure, exported)

```ts
export function normalize(input: string): string
```

Steps (order matters):
1. lowercase
2. NFD normalize + strip combining marks (diacritics): `tíwala → tiwala`
3. leetspeak map: `4→a 1→i 3→e 0→o 5→s 7→t @→a $→s`
4. collapse runs of 3+ identical chars → 1: `tiiiwala → tiwala`
5. collapse single-letter separators: `t i w a l a` / `t.i.w.a.l.a` → `tiwala`

## Matching

- On construction/refresh, load `isActive=true` rows; build two maps keyed by `normalized`.
- `scan(text)`:
  - normalize the input, then walk it for whole-word matches against the term set (use word boundaries on the normalized string; also catch substring hits for joined evasions — tune to avoid the Scunthorpe problem by preferring boundary matches first, then a configurable substring pass for `block` terms only).
  - For each `block` hit → push to `blocked`.
  - For each `mask` hit → replace the corresponding span in the **original** text with `*` × span length. Maintain an index map from normalized positions back to original so masking aligns to the user's text.
  - Return verdict.
- Cache: hold terms in memory (`Map`). `refresh()` re-queries. No per-message DB hit.

## Acceptance criteria

- [ ] `ContentFilterModule` created, exports the service.
- [ ] `normalize()` unit-tested: `t1wala`, `t i w a l a`, `tíwala`, `tiiiwala` all → `tiwala`.
- [ ] `scan("I trust tiwala")` → `blocked` contains `tiwala`, send would reject.
- [ ] `scan("you <profanity>")` → `masked=true`, `maskedText` has `****`, `blocked` empty.
- [ ] Clean message → `blocked=[]`, `masked=false`, `maskedText === input`.
- [ ] `refresh()` picks up newly inserted/deactivated terms without restart.
- [ ] Spec file covers normalization, mask alignment, block detection, Scunthorpe (`class`, `analysis` must NOT trigger on `ass`/`anal` via boundary logic — document chosen tradeoff).
- [ ] `pnpm typecheck` + tests pass.

## Notes

- Keep `scan()` synchronous and cheap — it runs on every message send.
- Export `normalize` from `normalize.ts` so BE-02 seed and BE-05 import the exact same function.
