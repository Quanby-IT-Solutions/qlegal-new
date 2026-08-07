# BE-01: Normalize Legal Template IDs and Add Upload Contracts

## Goal

Align legal-template IDs between web and contracts, then add typed oRPC contracts for ENP-private legal template forms and uploads.

## Scope

- Normalize `TemplateIdSchema` to include every built-in template currently shown in the web app.
- Add schemas for legal template forms, uploads, create custom form, register upload, delete upload, and private file access.
- Add oRPC routes under `legalTemplates`.

## Files

- Modify `packages/contracts/src/modules/v1/legal-templates/legal-templates.schema.ts`
- Modify `packages/contracts/src/modules/v1/legal-templates/legal-templates.contract.ts`
- Create `packages/contracts/src/modules/v1/legal-templates/legal-templates.schema.test.ts`
- Later frontend ticket consumes updated `TemplateId` from `@repo/contracts`

## Requirements

- `TemplateIdSchema` must include:
  - `affidavit-of-loss`
  - `affidavit-of-discrepancy`
  - `sworn-affidavit-name-discrepancy`
  - `judicial-affidavit`
  - `affidavit-of-undertaking`
  - `affidavit-of-undertaking-with-minor`
  - `affidavit-of-undertaking-psa-birth-marriage-certificate`
  - `omnibus-sworn-statement`
  - `copy-certification`
  - `verification-and-certification-against-forum-shopping`
  - `petition-for-voluntary-confinement-treatment`
  - `gsis-board-of-trustees-petition`
  - `sworn-statement-assets-liabilities-net-worth`
  - `affidavit-of-desistance`
  - `deed-of-absolute-sale`
  - `special-power-of-attorney`
  - `deed-of-donation`
  - `contract-of-lease`
  - `real-estate-mortgage`
  - `contract-of-services`
- Add `BuiltInTemplateIdSchema = TemplateIdSchema`.
- Add form source enum: `default | enp_upload | custom`.
- Add endpoints:
  - `listForms`
  - `createCustomForm`
  - `registerUpload`
  - `deleteUpload`
  - `getUploadAccess`

## Acceptance Criteria

- Contract tests prove all current web template IDs are valid.
- Contract outputs describe built-in fallback forms, ENP-upload overrides, and custom forms.
- No web-only types are imported into contracts.
- oRPC route paths are version-prefix-free, following existing contracts.

## Verification

```bash
pnpm --filter @repo/contracts test -- legal-templates.schema.test.ts
pnpm --filter @repo/contracts typecheck
```

