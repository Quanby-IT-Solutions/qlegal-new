# PDF versioning and QLegal notarized returns

Date: 2026-10-16  
Status: Current implementation explanation and proposed version-history feature. This document does not implement the proposed changes.

## 1. What “Upload new PDF version” does today

From the records list, open Actions → Upload new PDF version. Select a PDF, enter a replacement reason, and submit. For an empty record the action is “Upload primary PDF” and no replacement reason is required.

The browser submits multipart data to `POST /api/v1/scanned-documents/upload`. DMS validates upload permission and record access/state, saves a new immutable file, and creates a `record_source_versions` row. The previous current source remains in history but loses its `isCurrent` flag. The new source receives the next version number and becomes current. Existing signatures remain attached to their original bytes; uploading does not transfer signatures or advance/reset the approval history.

**Important scope:** This records-list action targets the first logical file in the record, ordered by `record_documents.position`. It does not ask which file to replace. For a record with multiple files, an automatic QLegal return must use its stored `documentId` and exact submitted source, never assume the primary file is the destination.

### Fields for the existing manual upload

| Field | Required | Provided by | Meaning |
| --- | --- | --- | --- |
| `file` | Yes | User | New PDF bytes; the dialog accepts `.pdf`. |
| `recordId` | Yes for this action | Selected record | Owning DMS record. |
| `replacementReason` | Yes when replacing | User | Why the source changed; dialog limit is 1,000 characters. |
| `Idempotency-Key` header | Used by the client | Browser | Identifies the upload operation for retry handling. |
| `ocrEnabled` | Optional API setting | Client | Whether to extract text. The current version-upload dialog uses the upload helper default of `true`; it has no OCR toggle. |
| Authenticated session | Yes | Logged-in client | Identifies uploader and enforces permission/access checks. |

The user does **not** choose a version number, storage key, checksum, or uploader ID. DMS calculates these. Scanner OCR fields supported by the generic upload endpoint are not needed for this dialog.

### Fields DMS creates or tracks

| Field | Purpose |
| --- | --- |
| Source-version `id` | Unique version-row identity. |
| `recordId`, `documentId` | Parent record and logical file. |
| `documentUid` | Stored scanned-document identity for these bytes. |
| `versionNumber` | Sequential source version within that logical file. |
| `replacesDocumentUid` | Link to the preceding source, when present. |
| `replacementReason` | Explanation retained in history. |
| `isCurrent` | Current source used by source-version selection. |
| `isLatestFinal`, `finalizedAt` | Separate final-source state; an upload is not automatically notarization or approval. |
| `uploadedById`, `createdAt` | Uploader and timestamp. |
| File name, MIME type, byte size, SHA-256, private storage key | File identity, integrity, and retrieval information held with the stored document. |
| OCR status/text/metadata | Optional searchable content associated with this version. |

## 2. Desired client → QLegal → DMS flow

1. The client selects a logical file and the exact original or DMS-signed PDF to notarize.
2. DMS creates a stable notarization request and records the record ID, logical file ID, submitted source ID and checksum, and requesting account.
3. DMS sends the PDF to QLegal using the connected client’s authorization. The client completes the QLegal process.
4. DMS detects completion through the configured integration, verifies that the result belongs to the same request/account/file, downloads the notarized PDF, validates it, and stores its exact bytes privately.
5. DMS publishes a **QLegal notarized PDF** entry under that logical file’s version history. The entry links back to the submitted source version.
6. The user can preview/download the returned PDF alongside the original and DMS-signed copies. No manual re-upload is required.

Example history:

- Source v1 — uploaded contract.
- DMS-signed copy of Source v1 — signatures applied within DMS.
- QLegal notarized copy of that signed PDF — returned from the notarization request.
- Source v2 — a later manual revision, if uploaded.

The notarized copy is part of the file’s history, but it is a **derived version**, not automatically Source v2. This preserves what was approved, signed, and notarized. If the product later needs a notarized result to become the editable/current source, implement a separate explicit promotion action with its own reason and permissions.

## 3. What already exists versus what must change

**Already implemented in backend code:** source selection; per-file notarization request identity; delegated QLegal upload and review creation; status reconciliation; verified result download; private result storage; audit logging; result preview/download through a DMS endpoint. Completed results are stored in `notarization_requests`, not inserted into `record_source_versions`.

**Proposed change:** expose completed notarization results in a unified per-file version-history UI. Read and combine source versions, DMS signing versions, and completed notarization requests by `documentId`. Keep the existing canonical storage tables. Do not route QLegal returns through the manual primary-upload endpoint.

This is a code review of supported behavior, not confirmation that the deployed QLegal environment has completed an end-to-end round trip.

## 4. Fields needed to send a file

### Client → DMS: existing request contract

`POST /api/v1/records/{recordId}/notarizations`

| Field | Required | Meaning |
| --- | --- | --- |
| URL `recordId` | Yes | Owning record. |
| `requestId` | Yes | Stable UUID generated for this submission; preserve on retries. |
| `source.kind` | Yes | `original` or `signed`. |
| `source.id` | Yes | Exact scanned-document UID for an original, or signing-version ID for a signed PDF. Not the logical file ID. |
| `note` | Optional | Up to 2,000 characters; default empty. |
| `sessionMode` | Optional | `remote` or `in_person`; default `remote`. |

DMS resolves `documentId`, source name/checksum, requesting user, and QLegal account from trusted records. Users should not manually enter those correlation fields.

```json
{
  "requestId": "ab3f5af8-a293-4dc1-b605-27bb930f270e",
  "source": { "kind": "original", "id": "EXACT_SCANNED_DOCUMENT_UID" },
  "note": "Please notarize this contract.",
  "sessionMode": "remote"
}
```

### DMS → QLegal: current delegated transport

The client implementation selects delegated transport unless configured for legacy. Credentials remain on the server.

1. `POST files/for-open-upload`: multipart `file`; response contains `fileObjectId`.
2. `POST document-review-requests`: JSON `title`, `note`, `sessionMode`, and `documents: [{ fileObjectId, displayName }]`.
3. DMS stores the returned review ID and uploaded file ID against its existing request. It checks the review’s client/account and file association.

The delegated payload does not currently send a DMS `documentId` or version number. DMS maintains this mapping locally. Do not add fields to QLegal’s API without agreeing a compatible contract.

## 5. Fields needed for the returned version

### Existing result association and storage

| Field | Source | Use |
| --- | --- | --- |
| DMS request `id` | Original DMS request | Stable correlation and duplicate prevention. |
| `recordId`, `documentId` | Stored request | Attach to the correct record and logical file. |
| `sourceKind`, `sourceId`, `sourceChecksumSha256`, `sourceName` | Submission snapshot | Preserve the exact source that was notarized. |
| `requestedById`, `qlegalUserId` | Account mapping | Identify the requesting and owning accounts. |
| `qlegalRecordId`, `qlegalFileId` | QLegal handoff | Correlate the review and uploaded input. |
| `qlegalAppointmentId`, `qlegalResultFileId` | Verified delegated result | Identify the completed notarized artifact. |
| `status` | DMS worker | Publish only after local status becomes `completed`. |
| `resultS3Key` | DMS storage | Private result location; never accept a caller-selected path. |
| `resultSizeBytes`, `resultChecksumSha256` | Validated downloaded bytes | File size and integrity. |
| `createdAt`, `updatedAt` | DMS | Request timestamps. `updatedAt` is not a dedicated notarization completion timestamp. |

For delegated returns, DMS checks the review’s completion flag and correlates appointment/attachment/project information before downloading the notarized PDF. It refuses ambiguous matches. There is no arbitrary public file URL supplied by the client.

### Legacy callback contract (only when using legacy transport)

The existing legacy callback endpoint is `POST /api/v1/integrations/qlegal/notarizations/{requestId}/events`, authenticated with a provider-bound callback key. Its JSON fields are:

- `eventId`: stable unique identifier for the event.
- `request.requestId`, `request.qlegalRecordId`, `request.qlegalUserId`: original request and account correlation.
- `request.sequence`: nonnegative, increasing status sequence.
- `request.status`: `received`, `in_progress`, `completed`, `failed`, or `cancelled`.
- `request.webUrl`: approved QLegal-origin record URL.
- `request.checksumSha256`: required when completed; checksum of the final PDF.

This callback is metadata only. DMS subsequently retrieves the document from QLegal. It must not be treated as the completion interface for delegated requests; the existing code rejects mapped-account callbacks for other transports. Adding delegated push notifications would require a separately agreed authenticated contract plus polling reconciliation.

## 6. Proposed unified history response

These are proposed presentation fields, not an existing API schema. A merged read model can reference existing rows without duplicating PDF bytes or introducing another source version.

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | Yes | Namespaced stable identity, e.g. `qlegal:{requestId}`. |
| `recordId`, `documentId` | Yes | Parent identities. |
| `kind` | Yes | `source`, `dms_signed`, or `qlegal_notarized`. |
| `label` | Yes | Human-readable version label. |
| `sourceVersionId` | Yes when resolved | Link to originating source-version row; resolve signed sources through their signing revision. |
| `sourceKind`, `sourceId` | Yes for derived entries | Exact input artifact. |
| `notarizationRequestId` | For QLegal entries | Existing canonical request ID. |
| `checksumSha256`, `sizeBytes`, `fileName`, `mimeType` | Yes | Result metadata; MIME must be PDF. |
| `receivedAt` | For returned entries | Proposed dedicated successful-ingestion timestamp; add persistence if exact completion time is needed. |
| `contentUrl` | Yes when ready | Authorized DMS endpoint for preview/download. |
| `status` | Yes | Only locally completed results are downloadable. |

Use the existing result endpoint:

`GET /api/v1/records/{recordId}/notarizations/{requestId}/content`

Append `?download=1` for attachment download. The existing notarization list supplies request IDs, document IDs, source identities, status, result checksum, and result URL; extend it only for additional display metadata needed by the merged history.

## 7. Implementation and acceptance criteria

- Build history per logical file; never match returned files by title, filename, or latest record version.
- Preserve original and signed bytes. Do not recompress, stamp, or run a rewriting PDF conversion on the returned notarized artifact.
- Keep source-current/final flags and workflow state unchanged when receiving a derived result.
- Show completion only after successful validated storage. A remote completion with a failed download remains pending/receiving and is retried.
- Repeated notifications/polls must produce one history entry for the same request. The current result write checks whether a result is already present; enforce equivalent uniqueness if adding a persisted history table.
- If the user uploads Source v2 while v1 is being notarized, attach the returned copy to v1’s history and retain v2 as current.
- Enforce existing division/share/workflow access for every list, preview, and download. QLegal processing must not broaden record visibility.
- Show the returned file automatically after query refresh/invalidation. Label it “QLegal notarized PDF” with the submitted source and request information.
- Test original and signed submissions, multiple files in one record, duplicate completion, mismatched account/file, malformed or oversized result, failed download/retry, concurrent source replacement, and unauthorized downloads.

## 8. Implementation references

- Manual dialog: `apps/web/features/records/components/pdf-version-upload-dialog.tsx`
- Upload/version persistence: `apps/backend/src/modules/v1/scanned-documents/scanned-documents.service.ts`
- Source-version DTO: `packages/contracts/src/modules/v1/records/records.schema.ts`
- Notarization schemas: `packages/contracts/src/modules/v1/notarizations/notarizations.schema.ts`
- QLegal transports: `apps/backend/src/modules/v1/integrations/qlegal-client.service.ts`
- Result ingestion: `apps/backend/src/modules/v1/integrations/notarizations.service.ts` (`saveResult`)
- Related background: [Returned-file integration](qlegal-returned-file-integration.md) and [multi-file model](qlegal-dms-file-send.md). Some older documents describe earlier transport/UI states; use current code and the distinctions above when implementing.
