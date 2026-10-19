# Send a DMS record's files to one QLegal entry and return per-file versions

Status: design plan. A polling-based implementation has been added locally in QLegal and DMS; migration, deployment, and database-backed staging validation remain pending. See [implementation and rollout](integrations/qlegal-batch-return-rollout.md). Metadata callbacks remain planned. The agreed product behavior is that a
successfully notarized PDF becomes the **current source version of its own DMS file**.
The original and every earlier version remain available. A record's metadata
`version` counter is separate from these file version numbers.

## Intended result

One DMS record may contain several `record_documents`. The user selects all eligible
files (or a subset) and sends them to **one QLegal document-review/notary entry**.
Each selection identifies one exact original or DMS-signed PDF. QLegal stores the DMS
identity on each review file and returns one notarized PDF per file. A returned file
updates only its matching `record_documents` version chain:

| DMS file | Initial state | After QLegal returns                            | Later manual replacement |
| -------- | ------------- | ----------------------------------------------- | ------------------------ |
| File 1   | v1 original   | v1 original → **v2 QLegal notarized (current)** | v3 for File 1            |
| File 2   | v1 original   | v1 original → **v2 QLegal notarized (current)** | File 2 stays v2          |

The version's provenance must say `original`, `manual replacement`, or `QLegal
notarized`. If the selected input was a DMS-signed PDF, its signing revision remains
in history and the new current source points back to that exact signed artifact and
notarization request. Do not copy old signatures onto a new PDF or call an earlier
approval a fresh approval of the returned bytes.

## Current behavior and gap

- `record_documents` and `record_source_versions` already separate file identities
  and uploaded source-version sequences. The database uniqueness key is
  `(document_id, version_number)`.
- `POST /api/v1/records/{recordId}/notarizations` currently accepts one source. The
  delegated QLegal client creates a review with a one-element `documents` array.
- DMS sends `recordId`, `documentId`, and `requestId` as each file's `dmsReference`.
  QLegal persists and returns it. DMS verifies it on handoff and status reads.
- The DMS worker currently requires `review.files.length === 1` and stores the
  returned PDF in `notarization_requests.result_s3_key`. The record detail page
  lists that copy under the matching logical file, but the copy does **not** create
  `record_source_versions` v2 or become current.
- QLegal's current review status exposes an overall `notarizationComplete`, but
  does not provide a finalized result ID, checksum, and completion state for each
  review file. Batch processing must not treat the overall flag as evidence that
  every file has a downloadable notarized PDF.
- The existing bearer callback at
  `POST /api/v1/integrations/qlegal/notarizations/{requestId}/events` belongs to
  the legacy single-file transport. It does not ingest PDF bytes and currently
  rejects delegated-request events. Do not repurpose it for batch callbacks.

This plan supersedes the _derived-copy-only_ versioning proposal in
[`qlegal-file-versioning.md`](qlegal-file-versioning.md) and the older return guide's
instruction to leave the current source unchanged. Keep those documents as
historical context until implementation updates their guidance.

## Identity and data model

Add a `notarization_batches` row for one DMS-to-QLegal submission. It owns a stable
`batchId` (UUID), `recordId`, submitting DMS user, linked QLegal user, note/session
mode, one QLegal review ID, attempt/reconciliation state, and timestamps. Retain one
`notarization_requests` item per selected PDF. Each item keeps its own stable
`requestId`, `documentId`, submitted `sourceKind`/`sourceId`/checksum, QLegal input
file ID, result file/appointment IDs, status, and result checksum/storage key.
Link each item to `batchId`. The batch may be partly complete; a failed File 2 must
not erase a successful File 1.

Migrate the current uniqueness rule that allows only one
`notarization_requests.qlegal_record_id`: all items in a batch will share one QLegal
review ID. Keep that ID unique on `notarization_batches` instead, and preserve
single-file historical rows. Continue enforcing at most one unresolved QLegal
handoff per **file and selected source** across batches. Apply the same record and
file ownership policies to the new table and foreign keys. Do not rely on filename
or file position as an identity.

Make `notarization_requests.batch_id` nullable so existing single-file requests
continue through the current worker path. Backfill is **not** a conversion of old
requests into batches: keep their request IDs, transport, QLegal review IDs, result
keys, and callback behavior intact. Replace the existing unique review-ID rule
with a partial uniqueness rule for historical `batch_id IS NULL` rows; enforce one
review ID per new batch on the batch table. Add a unique batch item constraint for
`(batch_id, document_id, source_kind, source_id)`. New provenance columns on
existing source versions must be nullable/backfilled as `original` or `manual`
without rewriting earlier PDFs. Do not automatically promote historical completed
QLegal copies as current versions during migration; that would silently change
the file selected for signing.

The migration must add record-scoped read/write policies for batches and preserve
the existing policies on request items and source versions. Interactive callers
use the record's established visibility and `notarizations:create` authorization;
the QLegal worker receives only the explicit batch/item/source read and update
operations it needs under its `qlegal` worker purpose. The bearer callback may
record verified events and queue retrieval, but must not gain general record-edit
permission. Test cross-division denial and worker access in a database-backed
test before rollout.

Add immutable provenance to `record_source_versions`: version origin, originating
notarization request ID (unique when present), submitted source kind/ID/checksum,
and resulting checksum. A QLegal version is a normal numbered source version for
that `documentId`, with `is_current = true`; the preceding current version becomes
false. Store the exact returned PDF as a new `scanned_documents` source artifact (or
an equivalent storage-backed source abstraction) so existing preview, OCR, signing,
and later-replacement paths can read it. Give it an independent private object key
and cleanup lifecycle; do not make two database rows own one deletable storage key.
Never rewrite, stamp, recompress, or infer notarization from these bytes in DMS.

## Submission: DMS → QLegal

1. Add a batch endpoint such as
   `POST /api/v1/records/{recordId}/notarizations/batches`. Accept a client-generated
   `batchId`, a nonempty list of distinct `{requestId, source: {kind, id}}`, an
   optional note, and session mode. Retain the existing single-file endpoint for
   older clients.
2. DMS authorizes the sender and checks every selected source belongs to this
   record and its stated `documentId`; every file must have its required QLegal
   category, subtype, and notarial act. Check the current source/signing revision,
   active handoffs, per-file size, total upload size, file-count limits, and the
   record's workflow state **inside the insertion transaction, after acquiring the
   locks described below**. A preliminary UI check is helpful but cannot replace
   this transaction check. Enforce the smaller of DMS and QLegal's configured
   limits; do not assume QLegal's 100-file request maximum overrides DMS's record
   or byte limits.
3. In one DMS database transaction, insert the batch, all item snapshots, and one
   durable _batch_ job. Retrying the same `batchId` with identical input returns the
   same batch; changed input conflicts. Avoid one independent review-creation job
   per file.
4. The batch worker verifies the connected QLegal account, source byte lengths,
   SHA-256 values, PDF validity, and sender permission. Upload each exact source
   PDF using QLegal's existing authenticated file-upload API. Then create **one**
   QLegal `document-review-requests` entry with all uploaded `fileObjectId`s and
   their separate `dmsReference` values. The proposed QLegal request body is:

```json
{
	"dmsBatchId": "dms-batch-uuid",
	"title": "DMS record title",
	"sessionMode": "remote",
	"documents": [
		{
			"fileObjectId": "qlegal-input-1",
			"displayName": "file-1.pdf",
			"dmsReference": {
				"recordId": "dms-record-id",
				"documentId": "dms-file-1-id",
				"requestId": "dms-request-1-uuid"
			}
		},
		{
			"fileObjectId": "qlegal-input-2",
			"displayName": "file-2.pdf",
			"dmsReference": {
				"recordId": "dms-record-id",
				"documentId": "dms-file-2-id",
				"requestId": "dms-request-2-uuid"
			}
		}
	]
}
```

5. Verify the QLegal response contains exactly the expected account, review ID,
   input file IDs, and per-file DMS references. Persist the shared review ID and
   each file ID. A network timeout after review creation has an uncertain outcome:
   **do not blindly POST again**. QLegal must accept `dmsBatchId` in the review
   request, scope its uniqueness to the authenticated QLegal client, and support
   `Idempotency-Key: {batchId}` for review creation. An identical replay returns
   the original review; the same key with different file IDs or metadata conflicts.
   Add an authenticated lookup such as
   `GET /api/v1/document-review-requests/by-dms-batch/{batchId}` so DMS can recover
   the original review after a timeout, verify every file reference, and resume
   without making a duplicate notary entry. Do not enable batch sends until both
   QLegal operations are available. Persist uploaded file IDs before the review
   POST and reconcile abandoned uploads separately.

### Shared locking rule for submission, replacement, and promotion

Use one order in every DMS transaction that can change a file's source or handoff:
lock the **record row**, then selected **`record_documents` rows in sorted ID
order**, then their **current `record_source_versions` rows**, then any
**notarization batch/item rows** needed for the operation. Do not hold these locks
across QLegal HTTP requests or object-storage calls. Batch submission checks for
unresolved handoffs and snapshots sources only after acquiring these locks.
Manual replacement must use the same locks and recheck for a pending handoff
before making a new current source. Return promotion uses the same order before
checking the submitted source and allocating `max(version_number) + 1`.
Use constraints as a second guard; if a conflict occurs, return a retryable 409
instead of silently associating the request with a changed file. Add a race test
that runs submission, replacement, and promotion concurrently for one file.

### Required QLegal per-file result contract

Extend QLegal's authenticated review-status response so **each** `files[]` item
reports its own `notarizationStatus`, `completedAt`, finalized `resultFileId`,
`resultChecksumSha256`, and result `sizeBytes` (plus appointment ID or verified
result association). These fields are nullable until that file's PDF is final;
`notarizationStatus: completed` requires all result fields and a downloadable
PDF whose digest and length match. Preserve the `dmsReference` and original
`fileObjectId` on every read. The same per-file fields must be available to the
bearer callback producer and the DMS polling client. An overall
`notarizationComplete` remains an aggregate display value; DMS processes each
file from its own status. This permits File 1 to return while File 2 is pending.
QLegal must expose an authenticated download for the exact `resultFileId` and
must not reuse one result ID for multiple input files.

## Return: QLegal → DMS

Use **metadata callback plus authenticated DMS pull**, not a public PDF URL or
browser upload. This fits the existing bearer key and avoids trusting a caller's
storage path. Define a new delegated-batch route, for example:

```http
POST /api/v1/integrations/qlegal/notarizations/batches/{batchId}/files/{requestId}/events
Authorization: Bearer <DMS-issued QLegal callback key>
Content-Type: application/json
```

The bearer key must have `notarizations:callback` scope and be bound to the QLegal
provider. Send one event per file whose state changes, including stable `eventId`,
per-file monotonically increasing `sequence`, `recordId`, `documentId`, QLegal review
ID, QLegal input file ID, QLegal account ID, status, and (on completion) appointment
ID, result file ID, size, and SHA-256 of the finalized PDF. For example:

```json
{
	"eventId": "qlegal-event-uuid",
	"sequence": 3,
	"recordId": "dms-record-id",
	"documentId": "dms-file-1-id",
	"qlegalReviewId": "qlegal-review-id",
	"qlegalInputFileId": "qlegal-input-1",
	"qlegalUserId": "qlegal-user-id",
	"status": "completed",
	"result": {
		"appointmentId": "qlegal-appointment-id",
		"fileId": "qlegal-result-1",
		"sizeBytes": 123456,
		"checksumSha256": "ACTUAL_64_CHARACTER_LOWERCASE_SHA256"
	}
}
```

The URL carries `batchId` and `requestId`; DMS verifies them against these
claims and its saved rows. The fields are **claims to verify against DMS's saved
batch/item**, never instructions for where to write.
The QLegal result file ID must identify the exact notarized PDF for this input
file, even if another file in the review completes first. Define an event schema in
`packages/contracts` and publish the matching QLegal contract before enabling
callbacks. Avoid sending document contents, user tokens, or storage keys in events.

DMS authenticates the bearer, checks provider/scope, validates the event and all
saved identities, deduplicates `eventId`, rejects conflicting equal sequences, and
queues the matching item for result retrieval. Respond only after the event is
durably recorded. QLegal may retry the _same_ event after a timeout. DMS also polls
the QLegal review using its server-side credential, so a missed callback cannot
strand a completed file. Existing legacy callbacks remain unchanged.

For a completed item, DMS uses the authenticated QLegal API to read the review's
**per-file result fields**, appointment, and file association, then downloads that
file's notarized PDF from
the existing QLegal per-document download route. It verifies the QLegal account,
review, `dmsReference`, input file, result file, content type, byte limit, PDF
structure, and SHA-256 from the event/status response. It must reject ambiguous
matches instead of guessing from names, ordering, or the first result. Only after
validation does DMS store the bytes privately and mark that item completed.

## Promote each returned PDF to that file's next version

Once the result is durably stored, run one idempotent transaction per item:

1. Acquire the record, document, current-version, and item locks in the shared
   order defined above. Confirm the
   stored `recordId`/`documentId`/`requestId`, QLegal result IDs, and expected
   submitted source still match. Check whether a version already exists for this
   notarization request; if so, return it unchanged.
2. Calculate `max(version_number) + 1` **for this document ID**, not for the record
   and not from another file. Insert a source artifact pointing to the exact
   returned PDF bytes, then insert the source-version row with QLegal provenance,
   its immutable input link, and a system replacement reason. The earlier current
   version loses `is_current`; the QLegal version becomes current. Update the
   record's modification timestamp and audit trail without renumbering other files.
3. Keep the original, DMS-signed, and QLegal bytes and checksums. OCR/search may
   run asynchronously on the new PDF; OCR failure must not delete a valid
   notarized version. Preview/download requires the same record visibility rules.

To guarantee that a valid return can become current, block manual replacement of
**that file** while its selected-source QLegal handoff is unresolved. Other files
can still be edited or notarized. If an older in-flight request or unusual race
means the submitted source is no longer current, retain the verified notarized
copy, mark `promotion_conflict`, and require explicit resolution; never overwrite
a newer source silently. A completed file must not be re-promoted on duplicate
callbacks or polls. Promotion must not automatically mark workflow signatures or
approvals as newly completed for the returned PDF. Preserve their existing
artifact-specific audit history and make any workflow restart decision explicit in
the implementation.

## UI and API read model

- In the record detail and edit pages, group by file/category. Show each file's
  `v1`, `v2`, etc., version origin, current flag, source link, QLegal request status,
  and QLegal review link. File 1 and File 2 each start at v1.
- Add a multi-select **Send selected files to QLegal** action. Show aggregate
  preparation status and per-file transfer/notarization/return status. One QLegal
  link opens the shared review. Users can retry only the failed file's retrieval;
  do not create a second notary entry just to retrieve an existing result.
- The record response exposes each version's `documentId`, version number,
  provenance, request ID when applicable, checksum, and authorized content URL.
  Keep record-level primary-file aliases temporarily for older clients, but never
  route a return through the primary-file upload endpoint.
- A completed QLegal result becomes visible as `vN` only after both result storage
  and version promotion commit. If promotion is pending or conflicted, display
  that exact state and retain the downloadable verified copy.

## Verification and rollout

1. Add the database migration and shared contracts, then deploy compatible DMS
   and QLegal backends. Do not enable the batch UI before the migration and both
   contracts are live. Keep existing single-file requests readable and finishable.
2. Test one batch with two files, distinct categories, and out-of-order returns:
   each becomes its own v2/current. Test a later replacement of File 1 becoming
   File 1 v3 while File 2 stays v2. Test an original source and a DMS-signed source.
3. Test partial completion, duplicate/replayed events, conflicting event sequences,
   retries after download/storage failure, uncertain review creation, result ID
   mismatch, wrong account/record/file, wrong checksum, malformed/oversized PDFs,
   unauthorized content access, and a source changed during a pending request.
   Include QLegal tests for per-file status/result fields and `batchId` idempotency
   and lookup, plus a DMS locking race test for submission versus replacement and
   return promotion. Verify historical single-file requests still complete.
4. Verify that neither a QLegal return nor a batch failure changes unrelated files,
   copies signatures, grants extra access, or silently advances approval.
5. Run an end-to-end staging round trip with an existing single-file record and a
   new multi-file record before production rollout. Confirm the DMS callback URL,
   provider-bound bearer key, QLegal API credential, and private storage access in
   the deployed environments without logging secret values.

Relevant implementation areas: `packages/contracts/src/modules/v1/notarizations/`,
`packages/db/src/schema.ts` and migrations, `apps/backend/src/modules/v1/integrations/`
(`notarizations.controller.ts`, `notarizations.service.ts`, `qlegal-client.service.ts`,
`notarization-worker.service.ts`), `apps/backend/src/modules/v1/records/`, and
`apps/web/features/records/components/record-notarizations.tsx` plus record detail
and edit views.
