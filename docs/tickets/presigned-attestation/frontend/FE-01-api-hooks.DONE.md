# FE-01 — API hooks: create with `signingMode` + toggle mutation

**Track:** frontend · **Depends on:** BE-02 · **Skill:** `tanstack-query-orpc`

## Goal
Wire the new contract surface into TanStack Query hooks: pass `signingMode` on create,
add a `setSigningMode` mutation, and make sure the project query type carries
`signingMode`.

## Context
- QuickSign feature hooks live under `apps/web/features/quicksign/api/` (the existing
  `useCreateQuicksign*` / project query hooks — match the file the refactor added).
- oRPC client pattern (per `web-rules.md`): `orpc.quicksign.create.mutationOptions()`,
  `orpc.quicksign.setSigningMode.mutationOptions()`, invalidate with
  `orpc.quicksign.<...>.key()`.
- Attestation hooks: `apps/web/features/appointments/api/ien-attestation.hooks.ts`
  (`useListAppointmentIenAttestationsQuery`) — its response type now includes
  `signingMode` automatically from BE-02; no change needed beyond consuming it.

## Changes
1. Extend the create mutation input usage to allow `signingMode` (type flows from
   `CreateQuicksignProjectSchema`).
2. Add `useSetQuicksignSigningModeMutation(projectId)` using
   `orpc.quicksign.setSigningMode.mutationOptions({ onSuccess: invalidate project + its
   ien-attestations })`.
3. Confirm the project query hook's returned type now exposes `signingMode` (from
   `QuicksignProjectSchema`); no cast needed.

## Acceptance criteria
- `useSetQuicksignSigningModeMutation` exists and invalidates the project + attestation
  queries on success.
- `pnpm typecheck` clean; no `any` casts introduced.

## Notes
Follow the existing hook file's naming/structure; do **not** create a barrel/index file.
