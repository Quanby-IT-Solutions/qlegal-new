# BE-05 — Admin CRUD for filter terms

**Layer:** Backend / NestJS + Contracts
**Package:** `apps/backend`, `packages/contracts`
**Depends on:** BE-01, BE-03
**Blocks:** FE-04
**Skills:** `orpc-contracts`, `nestjs-framework`, `better-auth`, `security-hardening`

## Goal

Admin-only endpoints to list / create / update / toggle / delete filter terms, so words are managed without redeploy. Mutations trigger `ContentFilterService.refresh()`.

## Contract

Add `packages/contracts/src/modules/v1/content-filter/content-filter.contract.ts` + `.schema.ts`. Register under the v1 namespace (mirror how `messages.contract.ts` is wired into `v1.contract.ts`).

Procedures (all admin-guarded):
- `list` — `GET /admin/filter-terms` — query: optional `category`, `language`, `search`, pagination.
- `create` — `POST /admin/filter-terms` — body `{ term, language, category, action }`.
- `update` — `PATCH /admin/filter-terms/:id` — partial.
- `setActive` — `PATCH /admin/filter-terms/:id/active` — `{ isActive }`.
- `delete` — `DELETE /admin/filter-terms/:id`.

Enums must match BE-01 columns: `language ∈ {en,tl,ceb,ilo,hil,other}`, `category ∈ {profanity,slur,competitor}`, `action ∈ {mask,block}`.

## Service / controller

`apps/backend/src/modules/v1/content-filter/` (module, controller, service, spec).
- On create/update: compute `normalized` via the shared `normalize()` from BE-03; upsert against the unique index.
- After ANY mutation: call `contentFilterService.refresh()` so the cache + send paths see the change immediately.
- Guard with the project's admin authorization (check how other admin-only procedures restrict by role — reuse that guard/role check; do not invent a new auth scheme).

## Acceptance criteria

- [ ] Non-admin session → `UNAUTHORIZED`/`FORBIDDEN` on all mutating procedures.
- [ ] Create term → appears in `list`, and `ContentFilterService.scan()` reflects it without restart.
- [ ] `setActive=false` → term stops matching after the mutation (cache refreshed).
- [ ] Duplicate `normalized` create → handled gracefully (409 / conflict, not a 500).
- [ ] `pnpm typecheck` + specs pass.

## Notes

- This is the long-term home for the "public list" read endpoint too if you didn't add it in BE-04 — keep the public read unauthenticated-but-session, mutations admin-only.
