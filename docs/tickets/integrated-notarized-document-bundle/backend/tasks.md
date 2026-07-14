# Backend Tasks

## Scope

Build backend support for an integrated notarized document bundle without weakening the existing notarized PDF or DocOnChain certificate flow.

## Files To Review First

- `apps/backend/src/modules/v1/registry/registry-act-notarized.controller.ts`
- `apps/backend/src/modules/v1/registry/registry.service.ts`
- `apps/backend/src/modules/v1/sessions/meeting-document-notarized.controller.ts`
- `apps/backend/src/modules/v1/sessions/meeting-signers.service.ts`
- `apps/backend/src/modules/v1/quicksign/quicksign-notarized.controller.ts`
- `apps/backend/src/modules/v1/quicksign/quicksign.service.ts`
- `apps/backend/src/modules/v1/verify/verify.http.controller.ts`
- `apps/backend/src/modules/v1/verify/verify.service.ts`
- `apps/backend/src/services/doconchain/doconchain-adapter.service.ts`
- `apps/backend/src/services/notarized-pdf/notarized-pdf-archive.service.ts`
- `apps/backend/src/utils/decrypt-doconchain-pdf.ts`
- `apps/backend/src/utils/doconchain-sealed-pdf-heuristic.ts`

## Task B1: Add Bundle Assembly Service

**Create:** `apps/backend/src/services/notarized-pdf/integrated-notarized-bundle.service.ts`

**Purpose:** Centralize the bundle workflow so registry, session, QuickSign, and compliance controllers do not duplicate PDF/certificate handling.

**Required interface:**

```ts
export type IntegratedBundleSource = {
	notarizedPdf: Buffer
	certificateOfCompletionPdf: Buffer | null
	notarialCertificatePdf: Buffer | null
	title: string
	actNumber: string | null
	documentCode: string | null
	doconchainProjectUuid: string | null
}

export type IntegratedBundleResult = {
	bytes: Buffer
	filename: string
	mime: "application/pdf"
	warnings: string[]
}

export class IntegratedNotarizedBundleService {
	async buildBundle(source: IntegratedBundleSource): Promise<IntegratedBundleResult>
}
```

**Rules:**

- Preserve the standalone sealed notarized PDF endpoint.
- Do not use `decryptPasswordProtectedPdf` to re-save DocOnChain PDFs.
- If `pdf-lib` is used for page copying, add a warning that the bundle is a review copy and verify signature behavior with real DocOnChain samples before production rollout.
- If the notarial certificate is already included in the notarized PDF, do not duplicate it unless a separate DocOnChain source is available and required by reviewers.
- The output filename format should be `{safe-title-or-act-number}-integrated-notarized-bundle.pdf`.

**Tests:**

- Create `apps/backend/src/services/notarized-pdf/integrated-notarized-bundle.service.spec.ts`.
- Verify it rejects missing notarized PDF bytes.
- Verify it appends the Certificate of Completion pages when present.
- Verify it produces a deterministic filename.
- Verify the warnings include signature-preservation language when assembly re-saves PDF bytes.

## Task B2: Add DocOnChain Certificate Byte Fetching

**Modify:** `apps/backend/src/services/doconchain/doconchain-adapter.service.ts`

**Purpose:** The current verification path streams the Certificate of Completion to an HTTP response. Bundle generation needs the same PDF as bytes.

**Required interface:**

```ts
async fetchCertificateOfCompletionPdfBytes(input: {
	token: string
	projectUuid: string | null
	verificationUuid: string | null
	certificateUrl: string | null
}): Promise<Buffer | null>
```

**Behavior:**

- Reuse the same source priority as `streamCertificateOfCompletionToResponse`.
- Return `null` when DocOnChain has no certificate URL yet.
- Throw only for unexpected transport/parsing failures that should surface as bundle generation failures.

**Tests:**

- Add unit coverage next to existing DocOnChain adapter tests if present.
- If no focused test file exists, cover this indirectly through `IntegratedNotarizedBundleService` using a mocked adapter.

## Task B3: Resolve Bundle Sources From Registry Acts

**Modify:** `apps/backend/src/modules/v1/registry/registry.service.ts`

**Purpose:** Add a service method that resolves all sources needed for a bundle from an ENP-owned registry act.

**Required interface:**

```ts
async streamActIntegratedNotarizedBundle(
	enpUserId: string,
	actId: string,
	res: Response,
	opts?: { download?: boolean }
): Promise<void>
```

**Behavior:**

- Reuse `loadActRowForEnp`, `assertActVisibleInNotarialBookAsync`, and QuickSign/DocOnChain resolution already used by `streamActNotarizedPdf`.
- Fetch the notarized PDF bytes from `NotarizedPdfArchiveService`.
- Resolve the DocOnChain project UUID from the linked QuickSign project.
- Fetch Certificate of Completion bytes via the adapter method from Task B2.
- Build the bundle through `IntegratedNotarizedBundleService`.
- Set `Content-Type: application/pdf`.
- Use inline disposition unless `download=1|true|attachment`.

**Tests:**

- Extend `apps/backend/src/modules/v1/registry/registry.service.spec.ts` or add focused coverage if the file is too broad.
- Verify missing DocOnChain project returns the same class of bad request as `streamActNotarizedPdf`.
- Verify successful path calls the bundle service with notarized bytes and certificate bytes.

## Task B4: Add Bundle HTTP Endpoints

**Modify:**

- `apps/backend/src/modules/v1/registry/registry-act-notarized.controller.ts`
- `apps/backend/src/modules/v1/sessions/meeting-document-notarized.controller.ts`
- `apps/backend/src/modules/v1/quicksign/quicksign-notarized.controller.ts`
- `apps/backend/src/modules/v1/compliance-audit/compliance-document-notarized.controller.ts`

**Add endpoints:**

- `GET /api/v1/registry/acts/:actId/integrated-notarized-bundle`
- `GET /api/v1/sessions/meetings/:meetingId/documents/:documentId/integrated-notarized-bundle`
- `GET /api/v1/quicksign/:projectId/integrated-notarized-bundle`
- `GET /api/v1/compliance/documents/:actId/integrated-notarized-bundle`

**Behavior:**

- Match the auth and access controls of the existing notarized PDF endpoints.
- Match `download` query parsing from existing endpoints.
- Compliance endpoint must append a compliance access log entry with `action: "view_document"` and context `{ stream: "integrated-notarized-bundle" }`.

**Tests:**

- Add controller tests for routing and service delegation.
- Verify unauthorized users cannot access the new endpoints.
- Verify compliance access is logged.

## Task B5: Contract/Documentation Surface

**Modify if needed:**

- `packages/contracts/src/modules/v1/verify/verify.schema.ts`
- `packages/contracts/src/modules/v1/compliance-audit/compliance-audit.schema.ts`
- `packages/contracts/src/modules/v1/compliance-audit/compliance-audit.contract.ts`

**Purpose:** Expose only metadata through oRPC. Keep PDF streaming endpoints as HTTP controllers unless the existing project pattern strongly favors contracts for binary streams.

**Recommended metadata fields:**

```ts
hasIntegratedBundle: z.boolean()
integratedBundleUrl: z.string().nullable()
integratedBundleWarning: z.string().nullable()
```

**Tests:**

- Run backend typecheck after any contract changes.
- Update web-side response types if the metadata is consumed in the UI.

## Backend Verification Commands

Run these from the repository root:

```bash
pnpm --filter @repo/backend test -- integrated-notarized-bundle
pnpm --filter @repo/backend test -- registry
pnpm --filter @repo/backend typecheck
pnpm --filter @repo/backend lint
```

