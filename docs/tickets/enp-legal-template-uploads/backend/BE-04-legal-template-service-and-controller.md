# BE-04: Implement Legal Template Form Service and oRPC Controller

## Goal

Implement backend behavior for listing visible forms, registering ENP uploads, creating custom forms, deleting uploads, and resolving private upload access.

## Scope

- Implement form resolution and fallback behavior.
- Enforce ENP ownership.
- Wire new oRPC endpoints.
- Add focused backend tests.

## Files

- Modify `apps/backend/src/modules/v1/legal-templates/legal-templates.module.ts`
- Modify `apps/backend/src/modules/v1/legal-templates/legal-templates.service.ts`
- Modify `apps/backend/src/modules/v1/legal-templates/legal-templates.controller.ts`
- Create `apps/backend/src/modules/v1/legal-templates/legal-templates.service.spec.ts`
- Create or modify `apps/backend/src/modules/v1/legal-templates/legal-templates.controller.spec.ts`

## Service Methods

- `listForms({ userId })`
- `createCustomForm({ userId, name, description, fileObjectId, originalFileName })`
- `registerUpload({ userId, builtInTemplateId, fileObjectId, originalFileName })`
- `deleteUpload({ userId, formId })`
- `getUploadAccess({ userId, uploadId })`

## Authorization Rules

- Any authenticated user can list built-in legal forms.
- Only ENPs can create custom legal forms.
- Only ENPs can register uploads.
- Only the owning ENP can see/use/delete their uploaded template.
- One ENP’s upload must never affect another ENP’s list result.

## Fallback Rules

- Built-in form with no ENP upload returns `source: "default"`.
- Built-in form with current ENP upload returns `source: "enp_upload"`.
- Custom ENP-created form returns `source: "custom"`.
- Deleting a built-in override restores `source: "default"`.
- Deleting a custom form soft-deletes the custom form because it has no built-in fallback.

## Acceptance Criteria

- ENP A can upload a template for an existing form.
- ENP B still sees default for that form.
- ENP A can add a custom form and only ENP A sees it.
- Client users do not see ENP custom forms.
- Upload access endpoint returns a private URL only for the owning ENP.

## Verification

```bash
pnpm --filter @repo/backend test -- legal-templates
pnpm --filter @repo/backend typecheck
```

