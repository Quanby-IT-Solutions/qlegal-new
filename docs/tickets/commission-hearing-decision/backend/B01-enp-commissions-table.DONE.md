# B01 — db: `enpCommissions` table + status enum

**Layer:** db

## Problem

A granted application must issue a persisted electronic notarial commission record (name, place of
work, dates, term). No such table exists; application `status` has unused `approved`/`rejected`.

## Reference

`packages/db/src/schema.ts` — `enpCommissionApplications` (1310-1366), status enum (1295-1301),
`commissionHearingRooms` (1391-1438), `fileObjects`, `users`. Mirror the table/index style there.

## Files

- **Edit:** `packages/db/src/schema.ts`
- **Generate:** migration via `pnpm --filter @repo/db generate`

## Implementation

1. Export `enpCommissionStatusEnum = ["active", "revoked", "resigned", "expired"] as const`.
2. New table `enpCommissions` (place near the commission tables ~after 1438):
   - `id` text PK (`gen_random_uuid()`)
   - `applicationId` text NOT NULL FK → `enpCommissionApplications.id` (cascade), **unique**
   - `enpUserId` text NOT NULL FK → `users.id`
   - `commissionedName` text NOT NULL
   - `placeOfWork` text NOT NULL
   - `commissionDate` timestamp NOT NULL
   - `termEndDate` timestamp NOT NULL
   - `status` text NOT NULL default `"active"` `$type<(typeof enpCommissionStatusEnum)[number]>()`
   - `certificateFileObjectId` text nullable FK → `fileObjects.id` (set null)
   - `issuedByUserId` text NOT NULL FK → `users.id`
   - `amNumber` text NOT NULL default `"A.M. No. 24-10-14-SC"`
   - `createdAt` / `updatedAt`
   - Indexes: `enp_commissions_application_id_uidx` (unique on applicationId),
     `enp_commissions_enp_user_id_idx`, `enp_commissions_status_idx`.
3. Add nullable `decisionReason` text column to `enpCommissionApplications` (for deny reason).
4. Run generate; verify migration + journal.

## Acceptance criteria

- [ ] `enpCommissions` table + enum + indexes created; `decisionReason` added to applications.
- [ ] Migration generated, journal updated; additive only.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): add enp_commissions table [B01]`
