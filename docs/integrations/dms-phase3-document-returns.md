# DMS Phase 3: final PDF returns

Implementation date: November 14, 2026. NPH branch: `dev`.

## Completed-project recovery (November 17, 2026)

A real completed handoff exposed two issues: the review pointed to a placeholder
project while another completed project in the same appointment owned the signed
PDF, and the return validators rejected the provider's encrypted signed export.
The backend PDF/certificate jobs share a resolver limited to the same
source document, ENP and appointment. It prefers a completed project with a stored
final artifact and never substitutes a project from another appointment.

PDF validation now inspects the page tree with encryption ignored, without
decrypting, re-saving or altering the bytes. DMS retains its size, checksum and
page-count checks. Certificate transport uses the same preservation rule. An
encrypted PDF may still require its original password for viewing or OCR.

The actual record `b8882e62-a166-4e0d-bd1b-1ac1112921d5` was recovered through the
corrected local DMS receiver connected to its existing database/storage. It now
has signed PDF version 2 (`9c3f9ee1-1e65-4b6f-a984-4918280e0146`), with version 1
preserved. NPH received the committed receipt through the hosted endpoint on
replay. Download verification matched all 634,470 bytes by SHA-256 and confirmed
that encryption and the signature byte range were preserved.

The certificate API returned no PDF using either ENP or organization credentials;
certificate delivery remains pending. Deploy the updated NPH backend and
DMS receiver to make these fixes permanent for future returns. The deployed DMS
receiver rejected the first new encrypted upload with HTTP 400; successful
recovery/replay does not establish that the hosted code has been upgraded.

## Built-in backend scheduler (November 17, 2026)

The existing PartnerDocumentsCron runs independent status, signed-PDF and
certificate jobs every ten seconds inside the normal NPH backend. No additional
port, process, command or confirmation screen is needed. The standalone sender
scripts and dms:return command have been removed. Signing callbacks,
notarization and the legacy partner return job remain unchanged.

The signed PDF becomes eligible once its completed project has a stored final
artifact. Its existing durable queue handles snapshots, delivery and retries.
Status JSON uses the existing status outbox and receiver. Certificate delivery
starts after DMS acknowledges the signed PDF and uses the same DMS_API_KEY.
The certificate is a separate attachment on the original DMS record; the signed
PDF remains the current source version. Neither PDF is re-saved.

Certificate retries and receipts are stored in partner_document_certificate_returns.
Exact certificate snapshots use existing private file storage, not a local cache.
Database leases prevent competing workers from owning a job. DMS receipt replay
makes retries after restart idempotent. An unavailable provider certificate
retries after one minute; delivery failures back off up to thirty minutes.
No substitute certificate is generated. Conflicting deliveries are held.

Apply the additive migration
packages/db/src/migrations/20261117120000_partner_certificate_returns.sql to
each target NPH database before deploying this backend build. It has already
been applied to the database configured in this checkout. Normal NPH database,
storage and signing-provider settings remain required. No extra integration key
or scheduler environment setting is required. This session has not deployed the
new scheduler to the hosted backend.

Manual verification registered the actual Nest cron jobs with no NPH HTTP listener.
The jobs delivered a marked sample PDF and sample certificate to DMS. Certificate
snapshot recovery after restart and duplicate receipt replay succeeded. The
provider certificate response was substituted with a marked sample for this check;
real provider issuance remains unverified. No automated test suite was run.

This extends Phase 2 `/partner/documents/rms` submissions. The legacy partner
return format remains separate. Final PDF detection uses the completed QuickSign
project linked to the submitted review file and its stored notarized artifact.
The PDF is copied byte-for-byte to a private immutable return snapshot; parsing
validates the PDF without saving, decrypting, stamping, or recompressing it.

## Shared DMS credential (November 17, 2026)

Both signed-PDF and certificate returns now use the existing `DMS_API_KEY`.
The receiver requires `records:edit` and accepts the existing records CRUD key.
Separate status/return API keys and HMAC secrets are no longer used. HTTPS and
the existing bearer API key authenticate requests. Record/submission identity, linked-account checks and duplicate
protection are unchanged. The record ID, not the key name, selects the destination.
The November 16 receive-only key setup below is historical and superseded.

Only these integration settings are needed in NPH (normal database, storage and
signing-provider configuration is still required by NPH itself):

```dotenv
DMS_BASE_URL=https://digiplus.quanbyit.com
DMS_API_BASE_URL=https://digiplus.quanbyit.com/api/v1
DMS_NOTARIO_WEB_URL=https://stg-notarioph.quanbyit.com
DMS_NOTARIO_RETURN_URL=https://digiplus.quanbyit.com/api/v1/integrations/notario/document-returns
DMS_API_KEY=<existing-DMS-records-key>
```

Deploy the updated RMS receiver and NPH build together. Normal backend startup automatically registers the jobs. The old receiver requires
HMAC headers and will reject this updated bearer-only sender. No production
deployment was performed as part of the local verification.

November 17 local verification used record `603bfb70-770c-4cb2-be0f-92d8bd3eb03f`
and marked sample PDFs, with no HMAC headers or callback secrets. The signed PDF
was imported as version 2, and the separate certificate was attached to the same
record. Downloaded bytes matched all expected checksums, a lost-receipt replay
returned the same certificate UID, and the status event was processed into the
record's `notario_details`. Missing bearer credentials returned 401; a mismatched
record identity returned 400. Backend builds passed (DMS typechecker: zero issues).
No real notarization or provider-issued certificate was generated in this check.

## Automatic status JSON

The backend scheduler calls the existing status service every ten seconds. It observes NPH's review/handoff state and queues JSON only when status changes. No signing or notarization callbacks are modified.

The status endpoint is derived from DMS_API_BASE_URL as
/integrations/notario/status-events. The payload contains the record,
submission and original version IDs, NPH document/user and linked account IDs,
checksum, status, sequence number, event ID and timestamps. Supported statuses
are action_required, in_progress, notarized, rejected, cancelled and expired.
This is lifecycle synchronization, not a mirror of every internal NPH field or
individual signer event. DMS persists the JSON in its inbox, then its existing
worker updates the submission and the record's notario_details. Duplicate and
out-of-order events cannot overwrite newer state. Failed delivery uses the
existing bounded retry queue (eight attempts); exhausted events need recovery.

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
Authorization: Bearer <DMS_API_KEY>
```

The key must include `records:edit`; additional records permissions are allowed.
DMS verifies file size, SHA-256 and the original submission identity. Replays
keep their delivery/event IDs and are idempotent. HTTPS is required outside
loopback development. No HMAC headers or additional secrets are required.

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
2. Configure NPH `DMS_NOTARIO_RETURN_URL`, `DMS_API_BASE_URL`,
   `DMS_API_KEY`.
   The API key remains server-only. No separate signing secret is required.
3. Configure the DMS receiver to accept the existing records API key. Missing sender
   configuration leaves prepared deliveries queued and sends no HTTP request.
4. Restart the backend, then perform an authorized completed-document walkthrough.
   Confirm the exact SHA-256, one new uploaded PDF version, preserved original,
   duplicate receipt after a lost acknowledgement, and lifecycle holds.

The additive migration was applied to the configured NPH database on November 14,
2026 after verifying its Phase 2 schema. All 18 return-table columns and the six
table indexes (including primary keys) were verified. No schema push was run.

No automated test suites were added or run, per the user's instruction.

### Local transport verification — November 16, 2026

Configured the receiver on `localhost:3777` in the DMS `DIGI-PLUS-NEW` checkout,
using its `digi_plus` database, a dedicated receive-only API key and a shared
signing secret in ignored environment files. DMS's allowed hosts include the
port. Fixed its multipart limit to accept the required two-part request while
retaining the one-file/one-field limits.

A clearly marked synthetic fixture was left in draft, then given a completed
state and a stored final PDF solely to exercise the transport. The worker sent
nothing in draft and automatically returned the ready PDF without confirmation.
DMS preserved version 1 and made version 2 current. Downloaded bytes matched
both expected SHA-256 hashes. Replaying the HTTP delivery returned the same
receipt/version and did not create version 3. Extra multipart fields were rejected
with HTTP 400, and an invalid signature with HTTP 401.

The review fixture is titled `INTEGRATION VERIFICATION - NOT A LEGAL NOTARIZATION`
and has DMS record ID `d0458eba-f981-4d98-a5d5-200dfb4a894f`. Its receipt has delivery
ID `3d186c7e-6b92-4976-8678-8f5b617468af` and version ID
`b6536bb3-99aa-49e7-9bf0-fe17e6d00537`. DMS recorded the successful PDF receipt;
its separate OCR job failed. OCR is not required for storing or returning the PDF.
No genuine signing/notarization ceremony was performed or verified.

Historical verification used a local receiver and standalone watcher. The watcher is now replaced by the built-in scheduler.
Their PIDs are in `.cache/dms-return-server.pid` and `.cache/return-worker.pid`;
logs are alongside them. These processes do not automatically survive a reboot.
Restart the watcher with the command above. Production activation and a genuine
notarization walkthrough remain separate from this local transport verification.
