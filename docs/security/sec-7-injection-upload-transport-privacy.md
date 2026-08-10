# SEC-7 / P6 sampled audit: injection, file upload, transport, and data privacy

**Assessment date:** 2026-08-10  
**Scope:** SEC-7 / P6 only: Area 4 (input validation and injection), Area 5 (file upload), Area 7 (API and transport), and Area 10 (data protection).  
**Method:** Read-only static source review. No application/configuration changes, runtime exploitation, cloud-console inspection, or dependency execution was performed.

## Scope, method, and sampling basis

This is a risk-based sample, not an exhaustive assertion about every reachable path. Selection started from every concrete risk site named by the ticket, then followed data one layer in each direction: contract to handler/service, upload controller to storage/download, public controller to response, and sensitive operation to audit persistence. The sample covers these trust boundaries:

| Area | Sample | Checks performed |
| --- | --- | --- |
| 4 — Injection | `packages/contracts/src/modules/v1/appointments/appointments.schema.ts`, the legal-template schemas, raw Drizzle SQL sites in appointments/verify/quicksign/registry/sessions/payments/ENB backup, all three `dangerouslySetInnerHTML` sites, `decrypt-doconchain-pdf.ts`, `document-conversion.service.ts`, and development `execSync` calls in `bootstrap.ts` | Schema constraints, SQL parameterization, HTML/CSS source provenance, shell/argument injection, executable selection, path construction, and SSRF candidates. |
| 5 — File upload | `files.controller.ts`, `files.service.ts`, `file-buckets.ts`, `document-storage-key.ts`, `file-storage.adapter.ts`, and the `fileObjects` schema | Transfer and per-purpose size limits, declared versus detected MIME, extension/path handling, scan-state enforcement, signed-URL expiry/ownership, and archive/parser exposure. |
| 7 — API/transport | `app.config.ts`, `swagger.config.ts`, `http-exception.filter.ts`, `metrics.controller.ts`, and `health.controller.ts` | Credentialed CORS, error disclosure, production documentation exposure, anonymous operational endpoints, caching, and readiness semantics. |
| 10 — Data protection | `audit.interceptor.ts`, admin/files/registry controller audit decorators, `hyperverge-kyc-logs.service.ts`, and representative `deletedAt` predicates in files/auth-profile/admin/messages/appointments | PII in durable logs, vendor-response handling, remote image retrieval, soft-delete filtering, and audit coverage for role changes/document access/admin overrides. |

## Findings

| ID | Severity | Area | Exact evidence | Finding | Required remediation |
| --- | --- | --- | --- | --- | --- |
| QL-INJ-001 | Low | 4 | `apps/backend/src/utils/decrypt-doconchain-pdf.ts:92-99` | qpdf is invoked without a shell, but the document password is placed in the child-process argument list and may be exposed through host process inspection or telemetry. | Prefer a qpdf password-file/file-descriptor facility where supported; otherwise restrict process visibility and redact command arguments from telemetry. |
| QL-FILE-001 | **High** | 5 | `apps/backend/src/modules/v1/files/files.controller.ts:38-48`; `apps/backend/src/modules/v1/files/files.service.ts:130-176`; `apps/backend/src/modules/v1/files/file-buckets.ts:64-118` | Upload acceptance trusts Multer's client-declared MIME and retains the client extension. No magic-byte detection or PDF/DOCX structural validation occurs before storage under a trusted content type. A disguised active, polyglot, or malformed file can enter document-processing paths. | Detect type from bytes, require agreement between detected type, allowlisted extension, and declared MIME, reject ambiguous/polyglot content, structurally validate PDF/DOCX, and use server-controlled storage names. |
| QL-FILE-002 | **High** | 5 | `apps/backend/src/modules/v1/files/files.service.ts:154-179,569-637`; `packages/db/src/schema.ts:247-253` | New files are marked `virusScanStatus: "pending"`, but signed-URL and streaming paths only test access/deletion and do not require `clean`. Pending, failed, skipped, or infected objects can be served. | Quarantine every new object and make all reads, downloads, conversions, previews, and downstream processors require `virusScanStatus === "clean"`; fail closed on scanner failure and isolate/delete infected objects. |
| QL-FILE-003 | Medium | 5 | `apps/backend/src/modules/v1/files/files.controller.ts:36-48`; `apps/backend/src/modules/v1/files/files.service.ts:136-138`; `apps/backend/src/modules/v1/files/file-buckets.ts:42-52` | All multipart routes permit the 4 GiB recording maximum before the service applies 10 MiB/50 MiB bucket limits. Rejected uploads can consume large temporary-disk and I/O capacity first. | Apply the smallest purpose-specific limit in the interceptor/streaming layer, reject oversized bodies before disk writes, and enforce aggregate temporary-storage quotas. |
| QL-TRANSPORT-001 | Medium | 7 | `apps/backend/src/config/swagger.config.ts:48-61`; `apps/backend/src/common/metrics/metrics.controller.ts:7-16` | Versioned OpenAPI/Scalar docs are always mounted and Prometheus metrics are explicitly anonymous. No source-level production or administrative/network gate protects either inventory/operational surface. | Disable docs in production or protect them with explicit admin/network policy; restrict metrics to an authenticated scrape identity or monitoring network. |
| QL-TRANSPORT-002 | Medium | 7 | `apps/backend/src/common/filters/http-exception.filter.ts:23-68` | The global filter copies every nonstandard property from an `HttpException` response into client-visible `error.details`, allowing call sites to leak internal identifiers or diagnostics. | Emit only an explicit allowlist of safe public error fields/codes; keep arbitrary metadata and serialization diagnostics server-side with redaction. |
| QL-PRIV-001 | Medium | 10 | `apps/backend/src/shared/interceptors/audit.interceptor.ts:42-52` | Durable audit payloads store `req.originalUrl`, including query strings. Tokens, emails, search terms, or document identifiers placed in queries are persisted without minimization. | Store the normalized route/path only; explicitly allowlist and redact any required query attributes and apply a defined retention period. |
| QL-PRIV-002 | Medium | 10 / SSRF | `apps/backend/src/services/hyperverge/hyperverge-kyc-logs.service.ts:15-50,92-110` | Arbitrary HTTP(S) image URLs found in a vendor KYC response are fetched with redirects/default networking and no host, address, content-type, byte, or time limit; response text is also embedded in thrown errors. This creates an SSRF/resource-amplification boundary and may propagate PII into logs. | Allowlist expected HTTPS hosts, reject private/link-local/reserved addresses after every DNS resolution and redirect, cap redirects/time/bytes, require an expected image type, and replace vendor body text with a redacted correlation ID/status. |
| QL-PRIV-003 | Medium | 10 | `apps/backend/src/modules/v1/admin/admin.controller.ts:55-85`; `apps/backend/src/modules/v1/files/files.controller.ts:238-268`; compare `apps/backend/src/modules/v1/registry/registry.controller.ts:169-302` | Audit coverage is opt-in and incomplete: sensitive role/compliance changes and document reads have no `@AuditEvent`, while file deletion and selected registry mutations do. The interceptor also always writes `targetId: null`, limiting forensic attribution. | Define a mandatory audit-event matrix for role/access changes, administrative overrides, and sensitive document reads/mutations; add resource IDs and outcomes without copying document/PII bodies, and test decorator coverage. |

Critical and High findings block release under the epic rubric. SEC-7 has no Critical finding and two open High findings: QL-FILE-001 and QL-FILE-002.

## Detailed remediation for High findings

### QL-FILE-001 — validate file content, not client metadata

1. Stream each upload into quarantine while calculating size and SHA-256; do not publish it under a normal object key yet.
2. Detect the type from magic bytes with a small, maintained allowlist. Require the detected type, submitted MIME, permitted purpose, and normalized extension to agree.
3. Parse PDFs with conservative limits and validate DOCX as the expected ZIP/OpenXML structure. Reject encrypted/unsupported, malformed, ambiguous, and polyglot inputs unless a business flow explicitly handles them.
4. Generate the stored filename and extension from the validated server-side type. Retain the original name only as escaped metadata, never as a path or response content type.
5. Add negative tests for renamed executables/HTML, MIME-extension disagreement, polyglots, malformed PDF/DOCX, traversal names, and oversized archives.

### QL-FILE-002 — make malware state a fail-closed serving invariant

1. Model scan transitions explicitly (`pending` → `clean` or `infected`/`failed`) and allow only the scanner identity to make them.
2. Centralize a `clean && deletedAt IS NULL` predicate in the file-access layer so signed URLs, streams, conversions, previews, AI ingestion, and workflow dereferences cannot bypass it.
3. Return a non-disclosing unavailable/processing response for pending or failed scans; never generate a signed URL first.
4. Place quarantine objects outside the normal serving prefix/bucket. Delete or isolate infected objects and expire stuck pending objects.
5. Test every read method (`getSignedDownloadUrl*`, `openDownloadStream*`, and downstream processors) against every scan state. Add monitoring for scanner failure and pending-age thresholds.

## Area evidence and positive assurance

### Area 4 — input validation and injection

The raw Drizzle template sample uses bound interpolations for user values, including verify search (`verify.service.ts:380,471-472`), email matching (`quicksign.service.ts:2062`; `sessions.service.ts:696`), payment transaction lookup (`payment-tlpe-webhook.service.ts:89-90`), and ENB conflict assignments (`enb-backup.service.ts:72-95`). The only sampled `sql.raw` path constructs array predicates in `appointments.service.ts:590-600`; its inputs are Zod enums at `appointments.schema.ts:552-557`, and quotes are additionally escaped. Replacing it with bound array predicates remains desirable defense in depth, but the sampled contract prevents arbitrary SQL text.

All native calls were inspected. qpdf and LibreOffice use `execFile` with argument arrays (`decrypt-doconchain-pdf.ts:84-101`; `document-conversion.service.ts:16-38`), isolated random temporary paths, timeouts, and cleanup. Development-only `execSync` interpolates the validated numeric application port or numeric PIDs and is gated by `NODE_ENV === "development"` (`bootstrap.ts:98-139`); no request value reaches those commands.

The three web HTML injection sites were inspected. FAQ and organization JSON-LD serialize static in-repo objects (`apps/web/features/home/faq.tsx:248-253`; `apps/web/features/home/contact.tsx:116-122`). The chart style generator interpolates component configuration (`apps/web/core/components/ui/chart.tsx:80-104`) and must remain restricted to trusted code-owned IDs/colors; no messages, chat, tickets, or template body was found routed into these sinks. React's ordinary rendering continues to escape those user-content surfaces.

**Positive assurance:** within the named sample, no exploitable SQL, command, or HTML injection path was established. Bound Drizzle parameters, enum contracts, shell-free native calls, isolated paths, and React escaping were present. QL-INJ-001 is argument-list secret exposure rather than command injection. The remote KYC fetch is recorded separately as QL-PRIV-002.

### Area 5 — file upload

Uploads require qLegal session context and relevant tenancy/role controls, use a random temporary basename, enforce a Multer ceiling and per-user rate limit, constrain bucket/purpose combinations, calculate SHA-256, construct tenant-prefixed keys, and unlink temporary files in `finally` (`files.controller.ts:38-89`; `files.service.ts:119-185`). Public download/delete routes apply `FileObjectTenancyGuard`, and ordinary user reads verify an active accessible record before signing or streaming (`files.controller.ts:238-268`; `files.service.ts:565-625`). S3 signing uses a caller-supplied bounded expiry (`file-storage.adapter.ts:145-148`); the public controller requests one hour (`files.controller.ts:248-250`).

`pdf-lib`, PizZip, and Docxtemplater processing is not directly exposed before the upload service stores the object; however, without content/scan enforcement the later parser boundary remains reachable. QL-FILE-001 remediation therefore includes structural/archive validation and decompression limits to address ZIP bombs, malformed OpenXML, XXE-like external references, and parser resource exhaustion.

**Positive assurance:** the sampled public file controller does not use the original filename as a local path, applies authenticated ownership/tenancy controls before public serving/deletion, scopes object keys by tenant, expires signed URLs, hashes uploads, and removes temporary files. These controls do not offset QL-FILE-001 through QL-FILE-003.

### Area 7 — API and transport

CORS uses an environment-derived origin list with credentials enabled rather than `*` (`apps/backend/src/config/app.config.ts:34-40`). The exception filter omits stack traces and returns a consistent status-based envelope (`http-exception.filter.ts:9-76`). Metrics disables caching (`metrics.controller.ts:11-16`); liveness is narrow, while readiness/aggregate health return 503 when dependencies fail (`health.controller.ts:15-39`).

**Positive assurance:** source-visible CORS is allowlist-based, errors are stack-free, metrics is non-cacheable, and readiness has correct failure semantics. TLS termination, HSTS, deployed origin values, and network reachability require deployment verification and are not asserted by this static pass. QL-TRANSPORT-001 and QL-TRANSPORT-002 remain open.

### Area 10 — data protection and privacy

Representative queries consistently exclude soft-deleted rows on ordinary file, user/profile, messaging, appointment, and administrative list paths; administrative restore/audit workflows intentionally inspect deleted records. The audit interceptor avoids request/response bodies, cookies, and authorization headers and records only actor/tenant/event metadata plus a path after success (`audit.interceptor.ts:24-52`). HyperVerge credentials come from validated environment configuration and are sent in headers; successful KYC payloads and generated base64 images are not explicitly logged (`hyperverge-kyc-logs.service.ts:53-113`).

**Positive assurance:** no direct logging of session cookies, HyperVerge keys, complete successful KYC payloads, government-ID bytes, or generated base64 selfies was found in the sampled files. Soft-delete filtering exists on sampled ordinary reads, and selected registry/file mutations are audited. Encryption at rest and lifecycle/retention are infrastructure/runtime properties and require owning-environment evidence; they are not claimed here. QL-PRIV-001 through QL-PRIV-003 remain open.

## G2 Criterion-4 mapping

The G2 checklist topics are `docs/ops/g2-launch-sign-off-checklist.md:74-78`. Topics not assessed by SEC-7 remain owned by their dedicated passes.

| Finding | G2 topic | Sign-off effect |
| --- | --- | --- |
| QL-INJ-001 | Secrets only in secret managers / GitHub Environments — not in repo | Related runtime secret-exposure hardening; does not indicate a committed secret. |
| QL-FILE-001, QL-FILE-002, QL-FILE-003 | PII at rest (RA 10173 alignment — infra + app minimization) | QL-FILE-001 and QL-FILE-002 block sign-off because sensitive uploads can be accepted/served without trustworthy validation and clean-scan enforcement. |
| QL-TRANSPORT-001, QL-TRANSPORT-002 | CORS and cookie settings match deployed URLs | CORS source configuration is positive; public operational surfaces and error-detail policy require remediation/verification. |
| QL-PRIV-001, QL-PRIV-002, QL-PRIV-003 | PII at rest (RA 10173 alignment — infra + app minimization) | Audit/KYC minimization, SSRF controls, retention, and forensic coverage remain open. |
| None from SEC-7 | Webhook HMAC / signature verification | Covered by SEC-5. |
| None from SEC-7 | Rate limits appropriate for launch | Covered by SEC-4; upload pre-transfer resource limits are tracked here as QL-FILE-003. |

## Handoff

This is the completed SEC-7/P6 source-audit artifact for Areas 4, 5, 7, and 10. It contains no global release verdict and no findings from authentication, authorization/IDOR, general rate limiting, payment/webhook business logic, secrets/infrastructure, or dependency passes. SEC-8 should synthesize these nine findings with the other dedicated pass reports, deduplicate shared causes, and apply the release rubric. `docs/security/pre-production-security-audit.md` remains reserved for that synthesis and was not modified by this ticket.
