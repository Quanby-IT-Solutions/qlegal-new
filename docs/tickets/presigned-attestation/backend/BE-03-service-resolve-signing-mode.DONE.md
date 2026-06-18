# BE-03 — Service: read `signingMode`, guard acts, expose on responses

**Track:** backend · **Depends on:** BE-01, BE-02 · **Skill:** `nestjs-framework`, `orpc-contracts`

## Goal
Stop hardcoding `"live"`. Resolve the attestation text from the project's `signingMode`,
persist `signingMode` on create / via the new toggle, return it on the list response,
and reject pre-signed for acts that have no pre-signed variant.

## Context
- Attestation service: `apps/backend/src/modules/v1/ien-attestation/ien-attestation.service.ts`
  - `resolveAttestationText` hardcodes `signingMode: "live"` — **line 357**.
  - ENP path `recordQuicksignEnpAttestation:54` (has `project`), calls
    `resolveAttestationText` at `:74`.
  - Principal/witness path `recordAppointmentAttestation:133` (has `project` from
    `loadProjectForAppointmentDocument`), calls `resolveAttestationText` at `:161`.
  - `buildListResponse:390` builds `ListIenAttestationsResponse`.
- QuickSign service + controller:
  `apps/backend/src/modules/v1/quicksign/quicksign.service.ts`,
  `quicksign.controller.ts` (wires the contract procedures).
- Text engine: `notarialAttestationTextFor` returns `null` for unsupported combos
  (e.g. `pre_signed` + `jurat`) — `notarial-attestation-texts.ts:135-142`.

## Changes
1. **`resolveAttestationText`** — add a `signingMode: "live" | "pre_signed"` arg and
   pass it through to `notarialAttestationTextFor` instead of the literal `"live"`
   (`service.ts:353-358`). Keep the existing null-guard `throw` — it now also fires when
   a pre-signed text is unavailable for the act (see step 4).
2. **ENP path** (`recordQuicksignEnpAttestation`) — pass `signingMode: project.signingMode`
   into the `resolveAttestationText` call at `:74`.
3. **Principal/witness path** (`recordAppointmentAttestation`) — pass
   `signingMode: project.signingMode` into the call at `:161`.
4. **Guard** — when `project.signingMode === "pre_signed"` and the resolved act is
   `jurat` or `signature_witnessing`, `notarialAttestationTextFor` returns `null`; turn
   the generic null `throw` into a clear message, e.g.
   `"Pre-signed notarization is not available for this notarial act"`. (Do not silently
   fall back to live.)
5. **`buildListResponse`** — include `signingMode: project.signingMode` in the returned
   object (the function already loads `project`).
6. **QuickSign create** — persist `signingMode` from the create input
   (`CreateQuicksignProjectSchema.signingMode ?? "live"`) when inserting the
   `quicksignProjects` row.
7. **New `setSigningMode` handler** — service method `setSigningMode(ctx, id, mode)`:
   load the project for the authenticated ENP (reuse `loadProjectForEnp`), update
   `quicksignProjects.signingMode`, return the project DTO. Wire it in
   `quicksign.controller.ts` to the `setSigningMode` contract route.

## Acceptance criteria
- For `acknowledgment` / `oath_affirmation` with `signingMode: "pre_signed"`, the
  persisted `ienNotarialAttestations.acknowledgmentText` is the **pre-signed** wording
  for the role + channel.
- `signingMode: "pre_signed"` + `jurat`/`signature_witnessing` → `BAD_REQUEST` with the
  message above (no live fallback).
- `GET .../ien-attestations` responses include `signingMode`.
- `POST /quicksign` persists `signingMode`; `PATCH /quicksign/{id}/signing-mode` updates
  it and is ENP-authorized (rejects non-owner / unauthenticated).
- `pnpm typecheck` clean.

## Notes
The channel (`ien`/`ren`) is still derived from `sessionMode` inside the text engine —
do not touch that. Only `signingMode` changes here.
