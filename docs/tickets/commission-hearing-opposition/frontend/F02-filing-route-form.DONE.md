# F02 — frontend: public opposition filing route + form

**Layer:** web
**Depends on:** F01, B03 (file purpose)

## Problem

Any person must be able to file a verified written opposition before the hearing, uploading the
verified document and an optional SPA/board resolution.

## Reference

File upload helper: `apps/web/features/enp-commission-application/.../upload-enp-commission-file.ts`
(POST multipart to `/v1/files` with bucket/purpose/sub_org_id). Form pattern: the application submit form.

## Files

- **Create:** `apps/web/app/(site)/commission-oppositions/[hearingId]/file/page.tsx`
- **Create:** `apps/web/features/commission-hearing/components/commission-opposition-file-form.tsx`

## Implementation

1. Page resolves `params.hearingId`, renders the form for the associated application.
2. Form fields: `oppositorName`, `oppositorEmail`, `grounds` (textarea), required upload of the
   verified written opposition (purpose `commission_opposition`), optional SPA/representative upload.
3. Submit → `useFileCommissionOppositionMutation`; show a filed confirmation.

## Acceptance criteria

- [ ] A signed-in user can file an opposition with the required verified document.
- [ ] Optional SPA upload supported; confirmation shown on success.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): add opposition filing form [F02]`
