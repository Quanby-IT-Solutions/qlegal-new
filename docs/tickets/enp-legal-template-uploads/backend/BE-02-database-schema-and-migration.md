# BE-02: Add Database Schema for ENP Legal Template Forms and Uploads

## Goal

Persist ENP-private legal form metadata and uploaded template files while preserving current draft storage and built-in fallback behavior.

## Scope

- Add legal template form metadata table.
- Add legal template upload table.
- Extend `file_objects.purpose` with legal-template upload support.
- Generate and review migration.

## Files

- Modify `packages/db/src/schema.ts`
- Create generated migration under `packages/db/src/migrations/`

## Schema Design

Add `legalTemplateForms`:

- `id`
- `enpUserId` nullable
  - `null` means global built-in metadata if needed
  - non-null means private ENP form
- `builtInTemplateId` nullable
  - non-null means ENP override for existing built-in form
  - null means custom ENP-created form
- `name`
- `description`
- `status`
- timestamps
- `deletedAt`

Add `legalTemplateUploads`:

- `id`
- `formId`
- `enpUserId`
- `fileObjectId`
- `originalFileName`
- `version`
- `isActive`
- timestamps
- `deletedAt`

Extend `fileObjects.purpose`:

- Add `legal_template_upload`

## Constraints and Indexes

- One active uploaded template per form.
- One ENP override per built-in form.
- Unique active custom form names per ENP.
- Soft-delete custom forms and uploads with `deletedAt`.
- Do not modify or drop `legalTemplateDrafts`.

## Acceptance Criteria

- Schema supports:
  - ENP A upload for built-in `affidavit-of-loss`
  - ENP B fallback to default for the same built-in form
  - ENP A custom form named `Board Resolution`
- Relations are included in `defineRelations` and exported schema object.
- Migration only adds the new structures and purpose type support.

## Verification

```bash
pnpm db:generate
pnpm --filter @repo/db typecheck
```

