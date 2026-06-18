# FE-03 — Attestation text wiring (principal + ENP)

**Track:** frontend · **Depends on:** FE-01 · **Skill:** `nextjs-app-router`

## Goal
Make both attestation surfaces render the `pre_signed` statement (gated by their
existing confirm checkbox) when the project is pre-signed. Drive `signingMode` from the
attestation list response — the single server source exposed in BE-02.

## Context
Both surfaces today call `notarialAttestationTextFor({...})` **without** `signingMode`,
so it always defaults to `live`:
- **ENP** — `apps/web/features/quicksign/components/quicksign-enb-signing-section.tsx:82-90`
  (`enpAttestationText` memo). It already calls
  `useListAppointmentIenAttestationsQuery(appointmentId, documentFileId)` → `attestationsQ`.
- **Principal / role** — `apps/web/features/appointments/components/ien-sign-route-entry.tsx:58-67`
  (`attestationText` memo). It already calls
  `useListAppointmentIenAttestationsQuery` → `attestationsQ`.

The confirm checkbox UI (`IenAttestationPrompt` /`NotarialAttestationDialog`) needs **no
change** — it just renders whatever `attestationText` it is given.

## Changes
1. In **both** memos, read `const signingMode = attestationsQ.data?.signingMode ?? "live"`
   and pass `signingMode` into `notarialAttestationTextFor({ ..., signingMode })`.
   - `quicksign-enb-signing-section.tsx`: add to deps + the call at `:84-88`.
   - `ien-sign-route-entry.tsx`: add to deps + the call at `:61-65`.
2. Defensive: if the computed text is empty (would only happen for an unsupported
   pre-signed act, which BE-03 blocks server-side anyway), fall back to the existing
   generic role text so the UI never renders a blank statement.
3. (Optional, same-file consistency) If `EnbSigningModal`
   (`quicksign-enb-signing-section.tsx:282`) is in scope for the ENB book entry text,
   leave it as `live` — the ENB notarial-book entry is a separate acknowledgment and is
   **not** part of this feature.

## Acceptance criteria
- With `project.signingMode === "pre_signed"` and act `acknowledgment` /
  `oath_affirmation`: the ENP "Complete notarization" dialog and the principal/ENP
  `/ien-sign` page both show the **pre-signed** wording, confirmed via their checkbox.
- With `signingMode === "live"` (default): wording unchanged (regression).
- `pnpm lint && pnpm typecheck` clean.

## Notes
No new client-side text constants — reuse `notarialAttestationTextFor` from
`@repo/contracts`. The deprecated `ienAttestationTextForRole` /`IEN_ATTESTATION_TEXTS`
helpers are live-only; do not extend them.
