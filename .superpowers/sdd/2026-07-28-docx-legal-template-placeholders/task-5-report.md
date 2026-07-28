# Task 5 Report: Secure DOCX and PDF Render Endpoint

## Status

Completed.

## Implementation Notes

- Added `DocumentConversionService` for DOCX-to-PDF conversion through LibreOffice.
  - Uses `execFile` with `--headless --convert-to pdf --outdir` and a 30-second timeout.
  - Uses a unique temporary directory and UUID-based DOCX filename.
  - Reads the generated PDF and always removes the temporary directory in `finally`.
  - Converts LibreOffice launch, timeout, conversion, or output-read failures to `ServiceUnavailableException("PDF export is unavailable")`.
- Added `LIBREOFFICE_BIN` environment validation with the required default of `soffice`.
- Registered the conversion service through the legal-template Nest module provider, configured from `env.LIBREOFFICE_BIN`.
- Added `LegalTemplatesService.prepareRenderedDocument()`.
  - Resolves the form and active upload by authenticated context user ID.
  - Requires an active, validated DOCX upload.
  - Loads configured fields, rejects missing required values before reading template bytes, and filters unknown values.
  - Renders DOCX through `renderDocxTemplate()` and delegates PDF exports to `DocumentConversionService`.
  - Inserts one `legalTemplateRenderJobs` audit row for each completed render.
  - Returns sanitized `<form-name>-<YYYY-MM-DD>.<format>` attachment names.
- Added `POST /api/v1/legal-templates/forms/:formId/render` as a normal Nest binary route.
  - Parses the request with `LegalTemplateRenderRequestSchema` before calling the service.
  - Derives user context from the authenticated session; it does not accept an owner ID from the client.
  - Sends content type, attachment disposition, and the rendered buffer.
- Exported the existing render request schema from `@repo/contracts` so the backend can validate through the package public API.

## Tests

- Initial TDD red runs:
  - `pnpm --filter @repo/backend test -- document-conversion` failed because `DocumentConversionService` did not exist.
  - `pnpm --filter @repo/backend test -- legal-templates.service` failed because `prepareRenderedDocument` did not exist.
  - `pnpm --filter @repo/backend test -- legal-templates.controller` failed because `renderForm` did not exist.
- Final verification:
  - `pnpm --filter @repo/backend test -- legal-templates document-conversion`
    - Passed: 4 suites, 34 tests.
  - `pnpm --filter @repo/backend typecheck`
    - Passed.
  - `pnpm --filter @repo/contracts typecheck && pnpm --filter @repo/contracts build`
    - Passed; the build refreshed generated declarations after the public schema export.
  - `pnpm exec prettier --check` on all Task 5 TypeScript files
    - Passed after formatting.
  - `git diff --check`
    - Passed.

## Files Changed

- `apps/backend/src/config/env.config.ts`
- `apps/backend/src/modules/v1/legal-templates/document-conversion.service.ts`
- `apps/backend/src/modules/v1/legal-templates/document-conversion.service.spec.ts`
- `apps/backend/src/modules/v1/legal-templates/legal-templates.module.ts`
- `apps/backend/src/modules/v1/legal-templates/legal-templates.service.ts`
- `apps/backend/src/modules/v1/legal-templates/legal-templates.service.spec.ts`
- `apps/backend/src/modules/v1/legal-templates/legal-templates.controller.ts`
- `apps/backend/src/modules/v1/legal-templates/legal-templates.controller.spec.ts`
- `packages/contracts/src/index.ts`
- `.superpowers/sdd/2026-07-28-docx-legal-template-placeholders/task-5-report.md`

## Self-Review

- PDF conversion uses `execFile`, never a shell command, and the executable comes only from validated server configuration.
- Temporary paths are generated server-side and are removed whether conversion succeeds or fails.
- The render service scopes form, upload, fields, stored bytes, and audit records to the authenticated context user.
- The binary endpoint validates format and values with the shared Zod schema before invoking rendering.
- Unknown value keys are removed before DOCX templating, required fields are enforced, and attachment filenames remove unsafe characters.
- No unrelated source changes were included.

## Concerns

None. Deployment environments must provide LibreOffice (or configure `LIBREOFFICE_BIN` to its executable path) for PDF export; DOCX export does not require it.

## Fix Round 1

### Findings Addressed

- The render controller previously parsed `{ formId, ...bodyRecord }`, allowing a request-body `formId` to replace the route parameter. The parse input is now `{ ...bodyRecord, formId }`, making the route parameter authoritative.
- Added a controller regression test that sends different path and body form IDs and verifies the service receives the path form ID.
- Reverted the Task 5 change to `packages/contracts/src/index.ts`. The backend now imports the already-built legal-template schema module directly from `@repo/contracts/dist/modules/v1/legal-templates/legal-templates.schema.js`, keeping the contracts package public entrypoint unchanged. The contracts package already must be built for the backend's existing `@repo/contracts` dependency, so this does not introduce an additional runtime build requirement.

### Fix Verification

- TDD red run:
  - `pnpm --filter @repo/backend test -- legal-templates.controller`
  - Failed as expected: a body form ID was passed to `prepareRenderedDocument` instead of the path form ID.
- Final commands:
  - `pnpm --filter @repo/backend test -- legal-templates document-conversion`
    - Passed: 4 suites, 35 tests.
  - `pnpm --filter @repo/backend typecheck`
    - Passed.

### Fix File Scope

- Modified `apps/backend/src/modules/v1/legal-templates/legal-templates.controller.ts`.
- Modified `apps/backend/src/modules/v1/legal-templates/legal-templates.controller.spec.ts`.
- Appended this Task 5 report.
- Restored `packages/contracts/src/index.ts` to its pre-Task 5 content; the resulting branch has no net source change in that file.

## Fix Round 2

### Finding Addressed

- Removed the generated-path import of `@repo/contracts/dist/modules/v1/legal-templates/legal-templates.schema.js`. The `dist` directory is ignored and cannot be a reliable source dependency for clean checkouts or backend Jest.
- Restored `LegalTemplateRenderRequestSchema` as a named export from `@repo/contracts`. The binary route now imports it from the stable package root, and the controller test mocks that same root import.
- Kept the route-parameter-wins regression test unchanged.

### Why the Package Export Is Necessary

The Task 5 route is explicitly required to parse with the shared `LegalTemplateRenderRequestSchema`. That schema is defined in `packages/contracts`, and package-root exports are the stable runtime and type boundary for workspace consumers. Importing generated `dist` output is not safe because it is ignored; importing package source internals is not executable in the built backend. The one named root export is therefore the smallest reliable source change and follows the existing pattern of selectively exporting legal-template symbols from `packages/contracts/src/index.ts`.

### Fix Verification

- `pnpm --filter @repo/contracts typecheck && pnpm --filter @repo/contracts build`
  - Passed; rebuilt declarations and runtime module from the restored source export.
- `pnpm --filter @repo/backend test -- legal-templates document-conversion`
  - Passed: 4 suites, 35 tests.
- `pnpm --filter @repo/backend typecheck`
  - Passed.

### Fix File Scope

- Modified `apps/backend/src/modules/v1/legal-templates/legal-templates.controller.ts`.
- Modified `apps/backend/src/modules/v1/legal-templates/legal-templates.controller.spec.ts`.
- Modified `packages/contracts/src/index.ts` for the required stable named schema export.
- Appended this Task 5 report.
