# Phase 3 — Intermediate Findings: File Upload Pipeline, PII Protection & Privacy

**Scope:** Audit Areas 5 & 10. Read-only. No files were created or modified.

---

## 1. Executive summary (Phase 3 scope only)

**Provisional verdict for Areas 5–10: NO-GO.** Two High findings and a cluster of Medium privacy gaps, all repo-fixable.

The upload path itself is well built — tenancy-scoped keys, per-bucket MIME allowlists and size caps, sanitised filenames, SHA-256 content hashing, and a genuinely thorough ownership predicate on download. The failures are on the other side of storage: a malware-scan column that is written but never read, three service methods that bypass the ownership predicate entirely, and an application that stores government-ID and notarised-document metadata with no application-level encryption and no retention or purge logic at all.

The single most consequential structural finding is that `virus_scan_status` is set to `"pending"` on every upload and never queried anywhere in the codebase. The control exists in the schema, is populated on write, and is completely inert on read — a scanning pipeline that was designed and never wired up. On a platform where clients upload documents that notaries then open, that is a stored-malware distribution path.

### Top 5 risks in this phase

1. **FILE-01** — `virusScanStatus` is never enforced before a file is served, streamed, emailed, or rendered.
2. **FILE-02** — `getSignedDownloadUrlById` / `openDownloadStreamById` / `readStoredFileBuffer` perform no ownership check; safety depends entirely on each caller.
3. **PII-01** — No application-level encryption for any PII column; no crypto/KMS helper exists in the repo.
4. **PII-02** — No retention or purge logic anywhere; soft-delete sets one column on users and leaves every KYC row, document, and file object intact and queryable.
5. **PII-03** — `DOCONCHAIN_LOG_SENSITIVE=true` logs full bearer tokens at WARN level with no environment guard.

**External dependency / residual risk (non-blocking):** KYC selfies and ID images are not stored in this platform's S3 — `selfieFileId` / `idImageFileId` have no writer. Images are fetched on demand from Hyperverge. Encryption of the S3 bucket itself is a bucket-policy concern outside this repo.

---

## 2. Findings table

| ID | Sev | Area | File:Line | Issue | Fix | Conf |
|----|-----|------|-----------|-------|-----|------|
| FILE-01 | High | 5 | `files.service.ts:189`; `schema.ts:320-324` | `virusScanStatus` written as `"pending"`, never read on any serve path | Gate all read paths on `clean`/`skipped`; add a scan worker | High |
| FILE-02 | High | 5 | `files.service.ts:633-649, 674-684, 795-802, 804-818` | Four `…ById` methods skip the ownership predicate entirely | Require an explicit `TrustedCaller` marker or pass ctx; audit each call site | High |
| PII-01 | Medium | 10 | `packages/db/src/schema.ts` (whole file) | No application-level encryption of PII; no KMS/crypto module exists | Add an envelope-encryption helper for ID numbers and KYC payloads | High |
| PII-02 | Medium | 10 | `user-soft-delete.ts:10-13` | No purge/retention job; soft-delete touches only `users.deletedAt` | Add a retention cron; cascade `deletedAt` to dependent PII rows | High |
| PII-03 | Medium | 10 | `doconchain-adapter.service.ts:319-325` | Full bearer token logged at WARN when `DOCONCHAIN_LOG_SENSITIVE=true`; no env guard | Refuse the flag when `NODE_ENV === "production"` | High |
| PII-04 | Medium | 10 | `email-mfa.service.ts:179-183`; `email-verification.service.ts:95-99` | Plaintext OTP + email logged when `NODE_ENV !== "production"` — covers staging | Gate on `=== "development"`, or redact | High |
| PII-05 | Medium | 10 | `audit.interceptor.ts:42-53` | Audit rows record only `{path}`; `targetId` is hardcoded null | Capture `targetId` from params/response | High |
| PII-06 | Medium | 10 | `schema.ts:348`; `hyperverge-webhook.service.ts:130-141` | Full provider KYC payload persisted verbatim, unencrypted, unbounded | Store an allowlisted subset; encrypt the remainder | High |
| FILE-03 | Medium | 5 | `file-buckets.ts:76-103`; `files.service.ts:150-151` | MIME validated from client-declared Content-Type only; no magic-byte sniffing | Sniff the first bytes and cross-check against the declared type | High |
| FILE-04 | Medium | 5 | `files.service.ts:795-802` | `readStoredFileBuffer` loads whole objects into memory with no size ceiling | Re-check `sizeBytes` before buffering; cap at bucket max | High |
| FILE-05 | Medium | 5 | `files.controller.ts:36-48`; `file-buckets.ts:46-52` | Multer cap is 4 GB for every upload route; per-bucket caps apply only after full spool | Use per-route multer limits matching the target bucket | High |
| PII-07 | Low | 10 | `files.service.ts:828-842` | File soft-delete never removes the S3 object; bytes persist indefinitely | Enqueue object deletion after the retention window | High |
| PII-08 | Low | 10 | `session-liveness.service.ts:246-252` | KYC reference face image pulled into memory as a base64 data URL | Stream and discard; never build a data URL server-side | Medium |
| FILE-06 | Low | 5 | `file-storage.adapter.ts:226` | Disk adapter returns a fake URL from `getSignedGetUrl` | Throw instead, so misuse fails loudly in dev | High |
| PII-09 | Low | 10 | `compliance-export.service.ts:93-97` | Manifest signature silently null when the key is unset | Throw when unset | High |
| FILE-07 | Info | 5 | document-conversion / decrypt-doconchain-pdf | Temp files in shared `os.tmpdir()` with default permissions | Use `mkdtemp` with `0o700` consistently | High |

---

## 3. Detailed findings

### FILE-01 — Malware scan status is recorded but never enforced · High

The schema declares the control:

```ts
// packages/db/src/schema.ts:320-324
virusScanStatus: t
  .text("virus_scan_status")
  .notNull()
  .default("pending")
  .$type<"pending" | "clean" | "infected" | "skipped">(),
```

Every upload writes `"pending"` (`files.service.ts:189`). A repository-wide grep for `virusScanStatus` returns six hits — all writes, plus one test assertion. There is no reader, no scanning worker, and no queue.

Every serve path selects the row and streams it without consulting the column: `getActiveRecordForUser`, `openDownloadStream`, `getSignedDownloadUrl`, and the three `…ById` methods.

**Attack scenario.** A client registers a free account and uploads a malicious PDF through `POST /api/v1/files/for-notary`. The file is stored with `virusScanStatus: "pending"` and is immediately retrievable. The notary opens it from their review queue, and the platform has acted as the delivery channel.

**Fix.** Add a single gate in the ownership predicate so every caller inherits it:

```ts
const SERVABLE_SCAN_STATUSES = new Set(["clean", "skipped"])
if (!SERVABLE_SCAN_STATUSES.has(row.virusScanStatus)) {
  throw new UnprocessableEntityException(
    row.virusScanStatus === "infected"
      ? "This file failed malware scanning and cannot be accessed."
      : "This file is still being scanned. Try again shortly.")
}
```

Until a scanner exists, make an explicit written decision: set `"skipped"` on upload and accept the risk, or block serving. Leaving `"pending"` with no reader is the worst option.

### FILE-02 — Ownership-bypassing service methods · High

`FilesService` has two tiers. The checked tier resolves access through `getActiveRecordForUser` — a careful 140-line predicate. The unchecked tier does not:

```ts
// files.service.ts:633-649
async getSignedDownloadUrlById(fileId: string, expiresSeconds: number) {
  const [row] = await db.select().from(fileObjects)
    .where(and(eq(fileObjects.id, fileId), isNull(fileObjects.deletedAt))).limit(1)
  //          ↑ id + not-deleted. Nothing else.
  const url = await this.storage.getSignedGetUrl({ … })
  return { url, expiresInSeconds: expiresSeconds }
}
```

Same shape in `openDownloadStreamById`, `readStoredFileBuffer`, `pipeStoredFileToResponse`. All current call sites are guarded today, but the methods are latent hazards.

**Fix.** Make the bypass explicit:

```ts
export type TrustedInternalCaller = { readonly reason: string; readonly __trusted: unique symbol }
async getSignedDownloadUrlById(fileId: string, expiresSeconds: number, caller: TrustedInternalCaller) { … }
```

At minimum rename to `…ByIdUnchecked` and add a lint rule.

### PII-01 / PII-02 — No encryption at rest, no retention · Medium

No crypto/KMS helper exists in the repo. Every sensitive column is plaintext (government ID expiry, KYC provider payload, attorney credentials, names, addresses, emails, notarised documents in S3). Soft-delete sets exactly one column (`users.deletedAt`) and nothing cascades. No purge/retention logic of any kind exists.

### PII-03 / PII-04 — Secrets and OTPs in logs · Medium

Full DocOnChain bearer tokens are logged when `DOCONCHAIN_LOG_SENSITIVE=true` with no `NODE_ENV` guard. Both OTP services log the plaintext code alongside the user's email when `NODE_ENV !== "production"` (covers staging).

**Fix.** Gate sensitive logging on development only.

### FILE-03 / FILE-04 / FILE-05 — Upload validation gaps · Medium

MIME validation trusts the client-declared Content-Type with no magic-byte inspection. `readStoredFileBuffer` concatenates entire objects into memory with no ceiling. Multer is configured once with a 4 GB cap reused for all routes (including KYC at 10 MB bucket cap); per-bucket caps apply only after the full file is on disk. Direct conflict with RL-08 (nginx 1 MB default).

---

## 4. Positive assurance — what was verified as correct

| # | Control | Evidence |
|---|---------|----------|
| A1 | Storage keys are tenancy-bound and enforced at the adapter | `assertTenantKeyPrefix` on every write |
| A2 | Ownership predicate is thorough and correct | 140-line predicate covering sub-org, owner, appointment parties, guests, commission, review, DM |
| A3 | Presigned URLs are ownership-checked before signing on user-facing path | `getSignedDownloadUrl` calls `getActiveRecordForUser` first |
| A4 | Presigned URLs are GET-only and short-lived | 1 h user, 15 min compliance, 120 s AI; no PutObject presigning |
| A5 | Purpose↔bucket binding is enforced | `assertPurposeForBucket`; legal_template_upload requires dedicated endpoint |
| A6 | Form/query sub-org mismatch is rejected | Throws when body.sub_org_id !== query.sub_org_id |
| A7 | Filenames and keys are sanitised | `safeOriginalFileName` / `safePathSegment`; object ids are `randomUUID()` |
| A8 | Physical-object access rejects traversal | Strips leading slashes; rejects `..` |
| A9 | Content integrity is recorded | SHA-256 computed by streaming |
| A10 | Temp files are always cleaned up | `finally { unlink }` on every path |
| A11 | Production refuses to start without S3 | Throws when credentials absent and `NODE_ENV === "production"` |
| A12 | DM attachment upload verifies conversation membership | Enforces 10 MB cap independent of bucket ceiling |
| A13 | Commission-opposition upload validates hearing state | Derives sub-org from the application |
| A14 | Compliance access log is tamper-evident and append-only | Hash-chained under `pg_advisory_xact_lock`; no update/delete method |
| A15 | Compliance reads are logged with actor and role | Before streaming |
| A16 | Compliance exports are integrity-bound | `exportSha256` + `chainHeadHash`, HMAC-signed |
| A17 | KYC webhooks are HMAC-verified with constant-time comparison and are idempotent | `timingSafeEqual`; `idempotentSkip`; audit row for every outcome |
| A18 | KYC images are not persisted by this platform | `selfieFileId` / `idImageFileId` have no writer |
| A19 | Error responses do not leak internals | No stack, no SQL |
| A20 | No `console.*` in backend source | All logging through Nest Logger |
| A21 | Sensitive-value redaction exists and is the default | `formatBearerForLogs` truncates unless debug flag on |
| A22 | Admin mutations are audited | Role change, compliance grant, identity review, soft-delete, refunds, sub-org mutations |

---

## 5. Open questions carried into later phases

- **Phase 4:** notarized-pdf-delivery emails notarised PDFs — confirm payment→document-release ordering and whether FILE-01 lets an unscanned file reach an email attachment. DocOnChain sub-org credentials unencrypted (PII-01) and retrieved by admin endpoint.
- **Phase 5:** `pipeStoredFileToResponse` sets Content-Disposition from caller-supplied filename; `X-Qlegal-Document-Password` is a CORS-exposed header.
- **Phase 6:** `DOCONCHAIN_LOG_SENSITIVE`, OTP dev-logging guards, `COMPLIANCE_EXPORT_SIGNING_KEY` refine.
- **Cross-phase:** FILE-05's 4 GB multer ceiling and RL-08's 1 MB nginx default contradict each other — merge into one reconciliation item.

---

**Phase 3 complete.** No files were created or modified. Awaiting your review before starting Phase 4.
