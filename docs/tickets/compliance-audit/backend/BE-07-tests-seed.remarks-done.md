# BE-07 — Backend tests + seed

**Story:** S-01 + S-02 · **Tags:** GF-16, GF-26
**Skill:** `testing-strategies` · **Agent:** `backend-developer`
**Depends on:** BE-01, BE-04, BE-05, BE-06 · **Blocks:** none

## Goal
Cover the security- and audit-critical paths. Mirror existing `*.spec.ts` style.

## New test files
- `apps/backend/src/shared/guards/compliance-access.guard.spec.ts`
- `apps/backend/src/modules/v1/compliance-audit/access-log.service.spec.ts`
- `apps/backend/src/modules/v1/compliance-audit/compliance-audit.controller.spec.ts`
- `apps/backend/src/modules/v1/compliance-audit/compliance-export.service.spec.ts`

## Must-cover

### Guard (`compliance-access.guard.spec.ts`)
- [ ] No session → 403.
- [ ] `role:"admin"` → allow (even without flag).
- [ ] `complianceAuditAccess:true` (non-admin) → allow.
- [ ] Plain `client`/`enp`/`sub_org_admin` without flag → 403.

### Hash chain (`access-log.service.spec.ts`)
- [ ] Canonical JSON key-order independent.
- [ ] Genesis `prevHash=null`; second row `prevHash == first.rowHash`.
- [ ] `verify()` → `intact:true` clean; `intact:false` + row id after tamper.
- [ ] Two quick `append()` → linear chain (no shared `prevHash`).

### Authorization + logging (`compliance-audit.controller.spec.ts`)
- [ ] Each read route appends exactly one access-log entry (mock service).
- [ ] No mutation route besides `createExport`.
- [ ] `actorRole` recorded from session context.

### Export (`compliance-export.service.spec.ts`)
- [ ] CSV escaping (commas/quotes/newlines, RFC 4180).
- [ ] `exportSha256` == sha256 of bytes.
- [ ] Manifest binds `chainHeadHash`; signature present iff key set.
- [ ] Export appends `export` action to the chain.

## Optional seed
Seed a granted compliance user + a few commission records, one ENB with acts, a
notarized document, a recording — for local FE dev (else FE-06 fixtures cover it).

## Acceptance criteria
- [ ] New specs pass (`pnpm --filter backend test` or repo test script).
- [ ] Coverage includes guard-deny, chain-tamper-detect, export-hash.
