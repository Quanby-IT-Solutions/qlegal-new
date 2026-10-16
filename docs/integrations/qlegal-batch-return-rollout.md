# QLegal batch return rollout

The local implementation spans QLegal (`C:/2026/qlegal-new`) and DMS
(`C:/2026/RMS`). It uses authenticated polling for automatic return. The optional
metadata callback transport from the design plan is not implemented.

## Contracts

- DMS: `POST /api/v1/records/{recordId}/notarizations/batches` accepts
  `{batchId, items: [{requestId, source: {kind, id}}], note?, sessionMode?}`.
  Only one selected source per logical document is allowed, up to 100 files and
  25 MB total, also subject to the existing per-file transfer limit.
- QLegal: `POST /api/v1/document-review-requests` accepts `dmsBatchId` and
  per-file `dmsReference` and `dmsMetadata` (DMS category, subtype, and notarial-act
  hints). An optional `Idempotency-Key` must match `dmsBatchId`.
  Client ID plus batch ID is unique. Identical replays return the original review;
  changed inputs conflict. Review and file rows are committed together.
- QLegal recovery: `GET /api/v1/document-review-requests/by-dms-batch/{batchId}`
  is scoped to the authenticated client.
- Each review file has `notarizedResult` containing `status`, `fileId`,
  `appointmentId`, `completedAt`, `checksumSha256`, and `sizeBytes`. These result
  fields are separate from the original uploaded file's size and identity. A
  result is pending until the exact completed project's archived artifact exists.
- Download: `GET /api/v1/document-review-requests/{reviewId}/dms-results/{fileId}/content`
  verifies review access, exact file association, byte length, and digest.

DMS checks all file references before accepting a batch response. It stores each
verified result privately, then promotes it separately. Promotion writes an
independent source artifact and the next source-version number for that document,
preserving earlier versions and signing history. It does not approve or sign the
new bytes. Existing single-file handoffs retain their previous behavior.

Promotion uses the sender's current DMS access and version-upload permissions;
the worker receives no general record-edit permission. A temporary failure stays
pending and is polled again. If the submitted source changed, the verified copy
remains downloadable and promotion is marked conflicted. Conflict resolution needs
operator review; the worker never overwrites a newer source. Manual replacement
through staged intake is blocked while that document's batch return is pending.

## Deployment order

1. In the **QLegal database**, run `docs/sql/qlegal-batch-support.sql`, then deploy
   the QLegal backend. The earlier `qlegal-dms-reference.sql` alone is insufficient.
2. In the **DMS database**, apply the existing delegated-connection/RLS prerequisites,
   then run `docs/sql/dms-qlegal-batches.sql` once. This is the same migration as
   `C:/2026/RMS/packages/db/src/migrations/20261016140000_qlegal_batches/migration.sql`.
3. Deploy the DMS backend and web app with `QLEGAL_BATCH_ENABLED=false`. Existing
   `QLEGAL_*` credentials, linked accounts, private storage, and a working
   `WORKER_DATABASE_URL` with the `rmis_worker` role are still required.
4. Verify record-scoped RLS, worker access, concurrent replacement/promotion, and
   a genuine two-file notarization in staging. Local unit tests do not establish
   these deployment properties. No live database migration or genuine notarial
   act was performed while adding this implementation.
5. Set **DMS backend** `QLEGAL_BATCH_ENABLED=true` and restart it. The batch control
   then appears in the record's notarization section. Do not enable before both
   deployments and the staging checks pass.

The DMS worker checks jobs every five seconds and normally polls a pending review
every five minutes. A timeout during review creation recovers by batch ID before
any further POST. An uncertain individual upload is held rather than blindly
uploaded again. Failed batch jobs can be retried from their existing request
history; retrying wakes the batch job instead of creating an independent review.
