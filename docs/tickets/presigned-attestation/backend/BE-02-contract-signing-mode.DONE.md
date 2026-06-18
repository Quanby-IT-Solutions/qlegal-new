# BE-02 — Contracts: accept + expose `signingMode`

**Track:** backend · **Depends on:** none · **Skill:** `orpc-contracts`

## Goal
Let the API (1) accept `signingMode` when the ENP sets it, (2) return it on the project,
and (3) return it on the attestation list so the frontend can render the correct text.

## Context
- QuickSign schemas: `packages/contracts/src/modules/v1/quicksign/quicksign.schema.ts`
  (`QuicksignProjectSchema:24`, `CreateQuicksignProjectSchema:65`).
- QuickSign contract: `packages/contracts/src/modules/v1/quicksign/quicksign.contract.ts`.
- Attestation response schema: `packages/contracts/src/modules/v1/ien-attestation/ien-attestation.schema.ts`
  (`ListIenAttestationsResponseSchema:51`).
- Public exports barrel: `packages/contracts/src/index.ts`.

## Changes
1. **Shared enum.** Add a zod enum for the signing mode (co-locate in
   `ien-attestation.schema.ts` next to `IenAttestationRoleEnum:3`):
   ```ts
   export const SigningModeEnum = z.enum(["live", "pre_signed"])
   export type SigningMode = z.infer<typeof SigningModeEnum>
   ```
2. **Output on project** — `QuicksignProjectSchema` add:
   ```ts
   signingMode: SigningModeEnum,
   ```
3. **Accept at create** — `CreateQuicksignProjectSchema` add:
   ```ts
   signingMode: SigningModeEnum.default("live").optional(),
   ```
4. **New toggle procedure** so the ENP can flip it in the stepper after create. Add a
   schema in `quicksign.schema.ts`:
   ```ts
   export const SetQuicksignSigningModeSchema = z.object({
     id: z.coerce.string(),
     signingMode: SigningModeEnum,
   })
   ```
   and a procedure in `quicksign.contract.ts` (after `completePlotting`):
   ```ts
   setSigningMode: oc
     .route({
       method: "PATCH",
       path: "/quicksign/{id}/signing-mode",
       summary: "Set whether the QuickSign document is live or pre-signed",
       tags: ["QuickSign"],
     })
     .input(SetQuicksignSigningModeSchema)
     .output(QuicksignProjectSchema),
   ```
5. **Expose on attestation list** — `ListIenAttestationsResponseSchema` add:
   ```ts
   signingMode: SigningModeEnum,
   ```
6. Export the new enum/type and schema from `packages/contracts/src/index.ts` if the
   module is not already re-exported wholesale (match existing export style; **no new
   barrel files** beyond the package entrypoint).

## Acceptance criteria
- Contracts build (`pnpm --filter @repo/contracts build`) and `pnpm typecheck` clean.
- `SigningModeEnum`, `SetQuicksignSigningModeSchema`, and the new `setSigningMode`
  route are importable from `@repo/contracts`.
- `QuicksignProjectSchema` and `ListIenAttestationsResponseSchema` now include
  `signingMode`.

## Notes
`signingMode` is **not** added to any attestation *record* input — the ENP sets it at
the document level (create / `setSigningMode`), not per acknowledgment. The text engine
in `notarial-attestation-texts.ts` already accepts `signingMode`; no change there.
