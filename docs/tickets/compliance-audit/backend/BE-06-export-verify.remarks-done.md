# BE-06 — Export service (CSV/JSON + manifest + signing) + verify endpoint

**Story:** S-02 · **Tags:** GF-16, GF-26
**Skill:** `orpc-contracts`, `nestjs-framework`, `security-hardening` · **Agent:** `backend-developer`
**Depends on:** BE-02, BE-04, BE-05 · **Blocks:** FE-05

## Goal
Generate standard-format exports (CSV, JSON) of any dataset with a tamper-evident,
signed manifest, persist a `compliance_exports` record, log the export into the access
chain, and expose chain-verify.

## New file
- `apps/backend/src/modules/v1/compliance-audit/compliance-export.service.ts`

## Env
Add `COMPLIANCE_EXPORT_SIGNING_KEY` to backend env validation
(`apps/backend/src/config/env.config.ts`, follow existing pattern) + `.env.example`.
Optional in dev (skip signature if unset); required in prod (fail fast).

## `createExport` flow
1. Resolve rows by `dataset` using the **same** query methods as BE-05
   (`ComplianceAuditService`), filter-only (unpaginated). Reuse — no duplicate SQL.
2. Serialize:
   - `json`: `JSON.stringify(rows, null, 2)`
   - `csv`: RFC-4180 (quote/escape commas, quotes, newlines). Small local helper or
     reuse an existing csv util (`grep -rn "toCsv\|csv" apps/backend/src`).
3. `exportSha256 = sha256(bytes)`.
4. `chainHeadHash = await accessLog.headHash()`.
5. `manifest = { actorUserId, dataset, format, generatedAt, rowCount, filter, exportSha256, chainHeadHash }`;
   `manifestSignature = HMAC-SHA256(COMPLIANCE_EXPORT_SIGNING_KEY, canonicalJson(manifest))` (null if no key in dev).
6. Persist artifact as a `file_objects` row with `purpose:"compliance_export"`,
   `sha256: exportSha256`, correct `mime` (`text/csv` | `application/json`). Reuse the
   existing file-create/upload path (`grep -rn "insert(fileObjects)\|FilesService" apps/backend/src`).
7. Insert `compliance_exports` row (fileObjectId, exportSha256, chainHeadHash, manifest, manifestSignature, rowCount, filter, dataset, format, actorUserId).
8. `await accessLog.append({ actorUserId, actorRole, action:"export", targetType:"compliance_export", targetId: exportId, context:{ dataset, format, rowCount, exportSha256 } })`.
9. Return `ComplianceExportResultSchema` incl. signed `downloadUrl`.

## Controller additions (in BE-05 controller)
```ts
@Implement(v1.complianceAudit.createExport)     // POST /compliance/exports
@Implement(v1.complianceAudit.listMyAccessLog)  // GET  /compliance/access-log -> accessLog.listForActor
@Implement(v1.complianceAudit.verifyChain)      // GET  /compliance/access-log/verify -> accessLog.verify, then append action "verify_chain"
```

## Admissibility guarantees (document in JSDoc)
- Export bytes hashed → later byte change detectable.
- Manifest binds export to the chain head at export time → proves trail state.
- HMAC signature → only the key-holding server could have produced it.
- The export event is itself appended to the chain → exporting is auditable (S-02).

## Acceptance criteria
- [ ] CSV + JSON for all 4 datasets; downloadable via returned URL.
- [ ] `compliance_exports` row persisted with `exportSha256`, `chainHeadHash`, `manifest`.
- [ ] Export appends one `export` row; `verifyChain` → `intact:true` after.
- [ ] Re-downloading + re-hashing matches `exportSha256`.
- [ ] Tampering a logged row → `verifyChain` `intact:false` + broken row id.
- [ ] Missing signing key fails fast in prod; dev allows null signature.
- [ ] `pnpm typecheck` + `pnpm lint` pass.
