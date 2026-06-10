# B03 — contracts: grant / deny / getCommission + extend app schema

**Layer:** contracts
**Depends on:** B01

## Problem

Typed contracts for the ENA decision actions and for surfacing commission/decision state on the
application (so the notice page and banners can branch).

## Reference

`packages/contracts/src/modules/v1/enp-commission-applications/enp-commission-applications.contract.ts`
+ `.schema.ts`. Registration: `packages/contracts/src/modules/v1/v1.contract.ts`.

## Files

- **Edit:** `enp-commission-applications.schema.ts`
- **Edit:** `enp-commission-applications.contract.ts`

## Implementation

1. Add `EnpCommissionSchema`:
   ```ts
   export const EnpCommissionSchema = z.object({
     id: z.string(), applicationId: z.string(),
     commissionedName: z.string(), placeOfWork: z.string(),
     commissionDate: z.string(), termEndDate: z.string(),
     status: z.enum(["active", "revoked", "resigned", "expired"]),
     amNumber: z.string(), certificateFileObjectId: z.string().nullable(),
     issuedByUserId: z.string(), createdAt: z.string(),
   })
   ```
2. Extend `EnpCommissionApplicationSchema` with `commission: EnpCommissionSchema.nullable()` and a
   `hearingStatus: z.enum(["scheduled","in_session","ended","cancelled"]).nullable()` (so banners can
   swap the lobby link to the notice link without a separate fetch).
3. Add routes:
   - `grant`: `POST /enp-commission-applications/{id}/grant`, input
     `{ id, commissionedName, placeOfWork, commissionDate?: string, certificateFileObjectId?: string }`
     → `EnpCommissionApplicationSchema`.
   - `deny`: `POST /enp-commission-applications/{id}/deny`, input `{ id, reason?: string }` →
     `EnpCommissionApplicationSchema`.
   - `getCommission`: `GET /enp-commission-applications/{id}/commission` → `EnpCommissionSchema`.

## Acceptance criteria

- [ ] New schema + 3 routes registered; app schema carries `commission` + `hearingStatus`.
- [ ] Types compile end-to-end.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): add decision contracts [B03]`
