# FE-01: Add Legal Template Web Types, Queries, Mutations, and Upload Helper

## Goal

Expose typed frontend hooks for legal template forms, ENP upload registration, custom form creation, deletion, and file upload.

## Scope

- Use `TemplateId` from `@repo/contracts`.
- Add TanStack Query hooks for new legal-template endpoints.
- Add multipart upload helper for PDF/DOCX files.
- Keep cache invalidation scoped to legal templates.

## Files

- Modify `apps/web/features/legal-templates/types.ts`
- Modify `apps/web/features/legal-templates/api/legal-templates.hooks.ts`

## Hooks

- `useLegalTemplateFormsQuery()`
- `useRegisterLegalTemplateUploadMutation()`
- `useCreateCustomLegalTemplateFormMutation()`
- `useDeleteLegalTemplateUploadMutation()`
- `useLegalTemplateUploadAccessMutation()` or query helper for opening private files

## Upload Helper

Add:

```ts
uploadLegalTemplateFile(file: File): Promise<{ fileObjectId: string }>
```

The helper should:

- `POST` multipart form data to the backend file endpoint.
- Include `credentials: "include"`.
- Throw a readable `Error` when upload fails.

## Acceptance Criteria

- Web imports `TemplateId` from `@repo/contracts`.
- Legal template hooks invalidate `api.legalTemplates.key()`.
- Upload helper accepts `File` and returns a `fileObjectId`.
- No new type-only file is created in `apps/`.

## Verification

```bash
pnpm --filter @repo/web typecheck
```

