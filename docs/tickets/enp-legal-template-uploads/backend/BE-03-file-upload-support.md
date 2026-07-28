# BE-03: Support Legal Template File Uploads

## Goal

Allow authenticated ENPs to upload PDF/DOCX template files through the existing file storage pipeline.

## Scope

- Add `legal_template_upload` purpose validation.
- Restrict legal-template upload files to PDF/DOCX.
- Store files under the ENP’s own sub-org.
- Return a `fileObjectId` that later legal-template endpoints can register.

## Files

- Modify `apps/backend/src/modules/v1/files/file-buckets.ts`
- Modify `apps/backend/src/modules/v1/files/files.service.ts`
- Modify `apps/backend/src/modules/v1/files/files.controller.ts`
- Test files near `apps/backend/src/modules/v1/files/` if existing coverage is present

## Behavior

- Only ENPs can upload legal template files.
- Upload helper resolves `enpProfiles.subOrgId` from current user ID.
- Files use:
  - bucket: `qlegal-documents`
  - purpose: `legal_template_upload`
- Accepted MIME types:
  - `application/pdf`
  - `application/vnd.openxmlformats-officedocument.wordprocessingml.document`

## Acceptance Criteria

- Non-ENP upload attempt fails with a clear forbidden/bad request error.
- ENP upload stores `file_objects.owner_user_id` as the ENP user ID.
- ENP upload stores `file_objects.sub_org_id` as the ENP’s sub-org.
- Returned response contains `{ fileObjectId: string }`.

## Verification

```bash
pnpm --filter @repo/backend test -- files
pnpm --filter @repo/backend typecheck
```

