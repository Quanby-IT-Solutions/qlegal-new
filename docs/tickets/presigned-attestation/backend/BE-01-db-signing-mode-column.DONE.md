# BE-01 — DB: `signingMode` column on `quicksignProjects`

**Track:** backend · **Depends on:** none · **Skill:** `drizzle-postgres`

## Goal
Add a per-document `signingMode` flag so the notarial attestation can switch between
`live` and `pre_signed`. One QuickSign project = one document, so the column lives here
(not on the appointment).

## Context
- Table: `quicksignProjects` — `packages/db/src/schema.ts:878`.
- `notarizationType` / `sessionMode` already live on `appointments`
  (`schema.ts:756`, `:766`) — `signingMode` is the document-level companion.
- The `"live" | "pre_signed"` union already exists as a type:
  `NotarialAttestationSigningMode` in
  `packages/contracts/src/modules/v1/ien-attestation/notarial-attestation-texts.ts:3`.

## Changes
1. Add to the `quicksignProjects` column object (near `status`, `schema.ts:894`):
   ```ts
   signingMode: t
     .text("signing_mode")
     .notNull()
     .default("live")
     .$type<"live" | "pre_signed">(),
   ```
2. Generate migration: `pnpm db:generate`. Do **not** hand-edit the generated SQL.

## Acceptance criteria
- Column `signing_mode text NOT NULL DEFAULT 'live'` on `quicksign_projects`.
- `pnpm db:generate` produces a migration; `pnpm typecheck` clean.
- No change to any other table; existing rows backfill to `'live'` via the default.

## Notes
No index needed — always read alongside the project row by PK/`id`. Keep the default
`'live'` so every existing and future project is live unless explicitly marked.
