# BE-04 — Backend tests

**Track:** backend · **Depends on:** BE-03 · **Skill:** `testing-strategies`, `nestjs-framework`

## Goal
Lock the pre-signed behavior with unit/spec coverage.

## Context
- Existing spec: `apps/backend/src/modules/v1/quicksign/quicksign.service.spec.ts`
  (already references `IenAttestationService`).
- Pure text engine is trivially unit-testable:
  `packages/contracts/src/modules/v1/ien-attestation/notarial-attestation-texts.ts`.

## Changes
1. **Text-engine unit tests** (contracts) — `notarialAttestationTextFor`:
   - `acknowledgment` + `pre_signed` → returns the pre-signed principal/witness text for
     both `ien` and `ren` channels; `enp` for acknowledgment pre-signed returns `null`
     (no ENP pre-signed acknowledgment text defined) — assert current behavior.
   - `oath_affirmation` + `pre_signed` → returns pre-signed `enp` + `principal` text.
   - `jurat` + `pre_signed` → `null`.
   - `signature_witnessing` + `pre_signed` → `null`.
   - `live` paths unchanged (regression guard).
2. **Service tests** (backend):
   - `recordQuicksignEnpAttestation` / `recordAppointmentAttestation` persist the
     pre-signed text when `project.signingMode === "pre_signed"`.
   - pre-signed + `jurat` → `ORPCError BAD_REQUEST`.
   - `setSigningMode` updates the column and rejects a non-owner ENP.
   - `buildListResponse` returns `signingMode`.
   - `create` persists `signingMode` (defaults to `"live"` when omitted).

## Acceptance criteria
- `pnpm --filter backend test` (or the repo's backend test script) passes.
- New cases fail if BE-03 is reverted (i.e. they actually exercise the branch).
