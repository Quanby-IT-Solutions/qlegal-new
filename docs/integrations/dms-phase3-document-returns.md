# DMS Phase 3: final PDF returns

Implementation date: November 14, 2026. NPH branch: `dev`.

This extends Phase 2 `/partner/documents/rms` submissions. The legacy partner
return format remains separate. Final PDF detection uses the completed QuickSign
project linked to the submitted review file and its stored notarized artifact.
The PDF is copied byte-for-byte to a private immutable return snapshot; parsing
validates the PDF without saving, decrypting, stamping, or recompressing it.

## Frozen wire contract

`POST /api/v1/integrations/notario/document-returns` on the configured DMS host.
Multipart fields: `metadata` (one JSON string, at most 16 KiB UTF-8) and `file`
(one PDF, at most 30 MiB). See `packages/contracts/src/notario-phase3.ts` for
strict schemas. Metadata keys:

- `schemaVersion: 1`, `deliveryId` (UUID).
- `dmsDocumentId`, `dmsSubmissionId` (UUID), `dmsVersionId` (original source).
- `externalOrganizationId`, `externalUserId`, `connectionId`, `nphUserId`.
- `nphDocumentId` (Phase 2 handoff/receipt UUID).
- `nphArtifactId`, `nphArtifactVersion`, `checksumSha256`, `byteSize`.
- `notarizedAt`, `fileName` (PDF basename).
- Optional `referenceNumber`, `notaryName`, `completionType` (`notarized` or `stamped`).

NPH currently uses the handoff UUID as `nphArtifactId` and the final bytes'
lowercase SHA-256 as `nphArtifactVersion`. The version is an opaque immutable
string, not a sequential number. A corrected stored output with different bytes
creates a new version/job. A retry never changes metadata, bytes, or delivery ID.
The timestamp is the completed project's `completedAt`, not the polling time.

Headers:

```text
Authorization: Bearer <dedicated DMS credential>
X-Notario-Timestamp: <epoch seconds>
X-Notario-Signature: sha256=<lowercase HMAC-SHA256 hex>
X-Notario-Key-Id: v1
```

Sign the UTF-8 bytes of `timestamp + "." + exactMetadataJsonString` with the
separate return secret. DMS verifies the signature in constant time, permits
at most 300 seconds skew, and verifies the received file's size and SHA-256.
Do not parse/reserialize metadata before checking the signature. A retry keeps
its delivery ID and metadata but signs a fresh timestamp. The receiver credential
must have only `integrations:notario:receive`. NPH emits the optional configurable
`X-Notario-Key-Id` header, but the current DMS receiver ignores it. DMS supports
rotation by checking `NPH_RETURN_SIGNING_SECRET` and the optional
`NPH_RETURN_PREVIOUS_SIGNING_SECRET`; there is no receiver key-ID configuration
or matching requirement.

Only HTTP 200/201 with this strict receipt marks a return imported:

```json
{
	"status": "imported",
	"deliveryId": "<delivery UUID>",
	"dmsDocumentId": "<original record UID>",
	"dmsSubmissionId": "<Phase 2 UUID>",
	"dmsVersionId": "<new uploaded source version ID>",
	"documentUid": "<stored PDF UID>",
	"versionNumber": 2,
	"checksumSha256": "<verified final SHA-256>",
	"receivedAt": "2026-11-14T05:01:00.000Z"
}
```

NPH validates delivery/record/submission/checksum equality and that the returned
version differs from the original source. HTTP 202 never means imported. DMS
must commit the new uploaded source version and receipt before responding;
duplicate retries return that same receipt. DMS owns record lifecycle holds,
source-version ordering and local file validation/scanning rules.

## Persistence and recovery

`partner_document_returns` is the durable outbox; `partner_document_return_attempts`
retains attempts, interruptions, sanitized failures and manual retry requests.
Unique handoff/artifact-version and handoff/source-file constraints prevent
duplicate jobs. Metadata and snapshot location are committed before uploading
the snapshot, so an upload interrupted by a process crash is still tracked.
Preparation resumes at that same location and verifies exact bytes before
publishing the item. Referenced snapshots are retained with the submission;
temporary local files are removed in a `finally` block.

PostgreSQL row locks plus five-minute fenced leases coordinate workers even
without Redis. Expired leases are reclaimed with the same delivery identity.
Storage/network errors, 408, 429, 202 and 5xx retry with bounded exponential
backoff and `Retry-After` (up to 30 minutes), with ten attempts per retry cycle.
Other responses, malformed receipts, or byte mismatches require correction.
403/409/410/423 and revoked original connections become held. No automatic
release occurs. Response bodies, tokens and remote exception text are not logged.

The sender rechecks the exact original connection, partner key, organization,
external user, destination user, upload consent, key expiry and deleted-account
state before delivery. It never chooses an account by email. Only configured
HTTPS endpoints are accepted outside localhost development; redirects are rejected.

## Reconciliation API

All routes use the existing NPH integration API key with `notarization` scope,
restrict access to the handoff's own partner key, and require its original active
linked account. The route prefix follows the existing NPH API versioning.

| Method | Route                                                | Result                                                                                         |
| ------ | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| GET    | `/partner/documents/{id}/return-artifact`            | Latest immutable metadata, delivery status, attempts, next retry, safe error and saved receipt |
| GET    | `/partner/documents/{id}/returns/{deliveryId}`       | Specific immutable delivery manifest                                                           |
| GET    | `/partner/documents/{id}/returns/{deliveryId}/file`  | Exact private snapshot, checksum checked before streaming                                      |
| POST   | `/partner/documents/{id}/returns/{deliveryId}/retry` | Requeues a failed/held delivery using the same identity; rate limited                          |
| GET    | `/partner/documents/{id}/notarized-file`             | For Phase 2 submissions, the latest prepared snapshot with the same authorization checks       |

DMS reconciliation should retrieve the manifest and specific delivery file
(not an arbitrary URL), import through its regular duplicate-safe pipeline, and
request retry if NPH still lacks the committed receipt. NPH's next POST receives
DMS's saved receipt. An already imported delivery is not requeued. Failed
preparation resumes preparation; failed delivery reuses its ready snapshot.

## Rollout and verification

1. Review/apply `packages/db/src/migrations/20261114090000_partner_document_returns.sql`
   through the environment's schema rollout. It only adds the two Phase 3 tables.
2. Configure NPH `DMS_NOTARIO_RETURN_URL`, `DMS_NOTARIO_RETURN_SECRET`,
   `DMS_NOTARIO_RETURN_API_KEY`, and optional `DMS_NOTARIO_RETURN_KEY_ID` (default `v1`).
   The secret equals DMS `NPH_RETURN_SIGNING_SECRET`. Credentials remain server-only.
3. Configure the DMS receiver and dedicated receive scope. Missing sender
   configuration leaves prepared deliveries queued and sends no HTTP request.
4. Restart the backend, then perform an authorized completed-document walkthrough.
   Confirm the exact SHA-256, one new uploaded PDF version, preserved original,
   duplicate receipt after a lost acknowledgement, and lifecycle holds.

The additive migration was applied to the configured NPH database on November 14,
2026 after verifying its Phase 2 schema. All 18 return-table columns and the six
table indexes (including primary keys) were verified. No schema push was run.

No automated tests are added or run, per the user's instruction. Typechecking
does not replace the cross-system walkthrough. Live secrets, deployment and the
completed-document walkthrough remain activation steps.
