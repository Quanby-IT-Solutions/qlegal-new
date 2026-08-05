# ENP Legal Template Uploads Execution Plan

## Recommended Order

1. Backend foundation
   - `backend/BE-01-contracts-and-template-id-normalization.md`
   - `backend/BE-02-database-schema-and-migration.md`

2. Backend upload and API behavior
   - `backend/BE-03-file-upload-support.md`
   - `backend/BE-04-legal-template-service-and-controller.md`

3. Frontend integration
   - `frontend/FE-01-web-types-and-data-hooks.md`
   - `frontend/FE-02-enp-template-manager-ui.md`
   - `frontend/FE-03-hub-rendering-and-private-template-access.md`

4. Final full verification
   - Run focused typechecks and tests.
   - Run local manual QA with at least two ENP accounts.

## Dependency Graph

- `BE-01` must finish before `FE-01`, because frontend hooks consume the updated contracts.
- `BE-02` must finish before `BE-04`, because service behavior depends on new tables.
- `BE-03` must finish before `BE-04`, because service registration validates `fileObjectId` produced by legal-template uploads.
- `BE-04` must finish before `FE-02` and `FE-03` can be manually tested end-to-end.
- `FE-01` must finish before `FE-02` and `FE-03`.

## Implementation Checkpoints

### Checkpoint 1: Contracts and DB

Complete:

- `BE-01`
- `BE-02`

Verify:

```bash
pnpm --filter @repo/contracts test -- legal-templates.schema.test.ts
pnpm --filter @repo/contracts typecheck
pnpm --filter @repo/db typecheck
```

Expected result:

- Contract schemas include all existing built-in web template IDs.
- DB schema has form/upload tables and legal-template upload file purpose.

### Checkpoint 2: Backend Behavior

Complete:

- `BE-03`
- `BE-04`

Verify:

```bash
pnpm --filter @repo/backend test -- files
pnpm --filter @repo/backend test -- legal-templates
pnpm --filter @repo/backend typecheck
```

Expected result:

- ENP can upload PDF/DOCX template files.
- ENP can register uploads for built-in forms.
- ENP can create custom forms.
- Fallback behavior remains isolated per ENP.

### Checkpoint 3: Frontend Data Layer

Complete:

- `FE-01`

Verify:

```bash
pnpm --filter @repo/web typecheck
```

Expected result:

- Web uses contract template IDs.
- Legal-template query/mutation hooks compile.
- Upload helper compiles.

### Checkpoint 4: Frontend UI

Complete:

- `FE-02`
- `FE-03`

Verify:

```bash
pnpm --filter @repo/web typecheck
```

Expected result:

- ENP manager renders only for ENPs.
- Existing built-in legal-template cards remain available.
- ENP uploaded/custom templates are visible only to the owning ENP.

## Final Verification

Run:

```bash
pnpm --filter @repo/db typecheck
pnpm --filter @repo/contracts typecheck
pnpm --filter @repo/backend typecheck
pnpm --filter @repo/web typecheck
pnpm --filter @repo/backend test -- legal-templates
pnpm --filter @repo/contracts test -- legal-templates.schema.test.ts
git diff --check
```

Then manually test:

1. Start backend and web.
2. Sign in as ENP A.
3. Open `/legal-templates`.
4. Confirm built-in forms are still available.
5. Upload a PDF or DOCX for an existing built-in form.
6. Confirm that built-in form shows `My template`.
7. Create a new custom legal form with an uploaded template.
8. Confirm the custom form appears for ENP A.
9. Sign in as ENP B.
10. Confirm ENP B sees default built-in templates and cannot see ENP A custom form.
11. Delete ENP A’s built-in override.
12. Confirm ENP A’s built-in form returns to `Default`.

## Commit Strategy

Commit once per ticket:

```bash
git commit -m "fix: align legal template ids across contracts and web"
git commit -m "feat: add enp legal template upload schema"
git commit -m "feat: support legal template file uploads"
git commit -m "feat: implement enp legal template form api"
git commit -m "feat: add legal template upload hooks"
git commit -m "feat: add enp legal template manager"
git commit -m "feat: show enp custom legal forms"
```

## Product Note

This ticket set stores and exposes private ENP uploaded template files. It does not implement DOCX/PDF placeholder merging into generated legal documents. That should be a separate feature once the placeholder syntax, renderer, and export behavior are defined.

