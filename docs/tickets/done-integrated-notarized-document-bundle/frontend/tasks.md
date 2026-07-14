# Frontend Tasks

## Scope

Add user-facing actions for the integrated notarized bundle wherever users already view/download the sealed notarized PDF or Certificate of Completion.

## Files To Review First

- `apps/web/features/document-verification/components/verify-document-content.tsx`
- `apps/web/features/document-verification/lib/verify-document-api.ts`
- `apps/web/features/signed/components/signed-document-actions.tsx`
- `apps/web/features/quicksign/components/quicksign-notarized-pdf-actions.tsx`
- `apps/web/features/appointments/components/meeting/session-documents-panel.tsx`
- `apps/web/features/registry/components/registry-expand-panel.tsx`
- `apps/web/features/registry/components/registry-notarized-pdf-cell.tsx`
- `apps/web/features/compliance-audit/components/notarized-documents-content.tsx`

## Task F1: Add URL Helpers

**Modify:** `apps/web/features/document-verification/lib/verify-document-api.ts`

**Purpose:** Provide consistent frontend URLs for bundle streaming endpoints.

**Required helpers:**

```ts
export function getIntegratedRegistryBundleUrl(actId: string, opts?: { download?: boolean }): string
export function getIntegratedMeetingBundleUrl(
	meetingId: string,
	documentId: string,
	opts?: { download?: boolean }
): string
export function getIntegratedQuicksignBundleUrl(projectId: string, opts?: { download?: boolean }): string
export function getIntegratedComplianceBundleUrl(actId: string, opts?: { download?: boolean }): string
```

**Rules:**

- Use `getApiUrl()`.
- Encode path parameters.
- Add `?download=1` only when `opts.download` is true.

## Task F2: Add Shared Bundle Action Component

**Create:** `apps/web/features/document-verification/components/integrated-bundle-actions.tsx`

**Purpose:** Avoid duplicating the same view/download button state in Signed, QuickSign, Registry, Session Documents, and Compliance Audit.

**Required props:**

```ts
type IntegratedBundleActionsProps = {
	viewHref: string
	downloadHref: string
	downloadName: string
	disabled?: boolean
	className?: string
}
```

**Behavior:**

- Render two small buttons: `View bundle` and `Download bundle`.
- Use existing `viewNotarizedPdfFromApiUrl`, `downloadNotarizedPdfFromApiUrl`, and `notarizedPdfOpenErrorMessage` helpers where those are currently used.
- Show loading state while opening/downloading.
- Use shadcn `Button`; use Tailwind `size-*` for square icons if icons are added.
- Tooltip/title copy: `Integrated PDF with notarized document, transaction audit trail, and notarial certificate`.

## Task F3: Wire Actions Into Existing Document Surfaces

**Modify:**

- `apps/web/features/signed/components/signed-document-actions.tsx`
- `apps/web/features/quicksign/components/quicksign-notarized-pdf-actions.tsx`
- `apps/web/features/appointments/components/meeting/session-documents-panel.tsx`
- `apps/web/features/registry/components/registry-expand-panel.tsx`
- `apps/web/features/registry/components/registry-notarized-pdf-cell.tsx`
- `apps/web/features/compliance-audit/components/notarized-documents-content.tsx`

**Behavior:**

- Keep current `View` and `Download` sealed-notarized-PDF actions unchanged.
- Add bundle actions only when the current UI can already access the notarized PDF.
- Use filenames ending in `-integrated-notarized-bundle.pdf`.
- Do not describe Compliance Audit as the transaction audit trail. Use copy that identifies the bundle as including the DocOnChain transaction audit trail.

## Task F4: Update Public Verification Copy

**Modify:** `apps/web/features/document-verification/components/verify-document-content.tsx`

**Purpose:** Clarify the current Certificate of Completion role and avoid reviewer confusion.

**Behavior:**

- Keep existing Certificate of Completion modal/download.
- Update supporting copy to say: `DocOnChain Certificate of Completion is the transaction audit trail for this notarization.`
- If backend exposes bundle metadata from Task B5, show `Download integrated bundle` when `hasIntegratedBundle` is true.

## Task F5: Frontend Validation

**Commands:**

```bash
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web lint
pnpm --filter @repo/web build
```

**Manual checks:**

- Registry document row shows existing sealed PDF actions and the new bundle actions without layout overflow.
- Session document panel shows bundle actions only after the notarized PDF is available.
- QuickSign review screen shows bundle actions only after notarized PDF availability.
- Compliance Audit document view logs access and can download the bundle.
- Public verification page still opens/downloads the separate Certificate of Completion.

