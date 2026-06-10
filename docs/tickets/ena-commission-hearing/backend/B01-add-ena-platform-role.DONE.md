# B01 — DB: add `ena` platform role

**Layer:** db
**Depends on:** none

## Goal

Add a dedicated `ena` value to the `users.platformRole` type so the Electronic Notary Administrator
can be modeled as a first-class role (host of commission hearings), distinct from generic
`admin`/`super_admin`.

## Files to create / modify

- **Modify** `packages/db/src/schema.ts`
  - Extend the `users.platformRole` `.$type<...>()` union (currently
    `"none" | "admin" | "super_admin" | "sub_org_admin"`) to include `"ena"`.
  - If a SQL `CHECK` constraint enumerates the allowed values, widen it to include `'ena'`.
- **Generate** `packages/db/src/migrations/<timestamp>_add_ena_platform_role/` via
  `pnpm --filter @repo/db generate` (keeps `meta/_journal.json` in sync).

## Implementation notes

- `platformRole` is a `text` column with a `$type` union, so the type change is primarily compile-time;
  still generate the migration so the journal stays consistent. If there is no CHECK constraint, the
  generated migration may be a near-noop — keep it for journal integrity.
- Do not change any existing rows.

## Acceptance criteria

- `users.platformRole` accepts `"ena"` at the type level.
- `pnpm --filter @repo/db generate` produces a migration folder following the timestamp convention;
  `_journal.json` updated.
- No existing data affected; `pnpm --filter @repo/db typecheck` (or root `pnpm typecheck`) passes.

## Commit

`feat(commission-hearing): add ena platform role [B01]`
