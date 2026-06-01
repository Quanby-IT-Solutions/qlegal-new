# BE-05 — Read endpoints (commission, ENBs, documents, AV recordings)

**Story:** S-01 · **Tags:** GF-16, GF-26
**Skill:** `orpc-contracts`, `nestjs-framework`, `drizzle-postgres` · **Agent:** `backend-developer`
**Depends on:** BE-03, BE-04 · **Blocks:** FE-03, FE-04

## Goal
Implement the read-only controller + service, gated by `ComplianceAccessGuard`
(BE-01). Every read appends an access-log entry via `ComplianceAccessLogService`.

## New files
- `apps/backend/src/modules/v1/compliance-audit/compliance-audit.controller.ts`
- `apps/backend/src/modules/v1/compliance-audit/compliance-audit.service.ts`

## Controller (mirror `admin.controller.ts`, but guard not roles)
```ts
@Controller()
@UseGuards(QlegalSessionGuard, ComplianceAccessGuard)
export class ComplianceAuditController {
  constructor(
    private readonly service: ComplianceAuditService,
    private readonly accessLog: ComplianceAccessLogService,
  ) {}

  @Implement(v1.complianceAudit.listCommissionRecords)
  async listCommissionRecords(@Req() req: Request, @Session() session: UserSession) {
    return implement(v1.complianceAudit.listCommissionRecords).handler(async ({ input }) => {
      const actorUserId = session.user?.id
      if (!actorUserId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
      const actorRole = req.qlegalSessionContext?.role ?? null
      await this.accessLog.append({ actorUserId, actorRole, action: "list_query", targetType: "enp_profile", context: { dataset: "commission_records", filter: input } })
      return this.service.listCommissionRecords(input)
    })
  }
  // repeat per route; detail/url routes use action "view_document"/"view_recording" with targetId.
}
```
> Pull `actorRole` from `req.qlegalSessionContext.role` (set by SessionContextService).

## Service data sources (Drizzle)
Use `db` from `@/common/database/database.client`; tables from `@repo/db/schema`.
1. **Commission records** ← `enpProfiles` ⋈ `users`. Derive `commissionStatus`:
   `active` if `commissionValidUntil > now`; `expired` if past; `suspended` if
   `certificateStatus = "revoked"`. (Mirror logic used by admin registry oversight.)
   Filters: `enpUserId`, `limit/offset`.
2. **ENBs** ← `registryActs` `GROUP BY (enpUserId, bookNo)` → `actCount`,
   `min/max(executedAt)`; ⋈ `users` for `enpName`; skip null `bookNo`; filter `enpUserId`/`bookNo`.
3. **Notarized documents** ← `registryActs` → `NotarizedDocumentSchema`;
   `hasDocument = documentUrl != null`. Filters: `enpUserId`, `bookNo`, `scStatus`,
   `dateRange` on `executedAt`. `getNotarizedDocument(id)` → single row.
4. **AV recordings** ← `fileObjects` where `purpose = "session_recording"` and
   `deletedAt is null`. Surface `sessionId`/`appointmentId`/`enpUserId` via joins if
   FKs exist (check schema; map `ownerUserId`→`enpUserId` where applicable).
   `getAvRecordingUrl(id)`: produce a signed URL via the existing file-serving path
   (`grep -rn "signed.*url\|presign\|getDownloadUrl" apps/backend/src/modules/v1/files apps/backend/src/services`). Reuse. Log `view_recording`.

## Access scope
- Grant holders get **global** read (SC auditors need cross-org). Per-org scoping
  is deferred (README "Out of scope"). Do NOT silently scope — global is intended here.
- Read-only: the controller exposes only GET reads + the export POST (BE-06). No
  writes to `enpProfiles`/`registryActs`/`fileObjects`.

## Acceptance criteria
- [ ] All `v1.complianceAudit` read routes implemented, contract-valid.
- [ ] Each read writes exactly one access-log row (verify via `listMyAccessLog`).
- [ ] `ComplianceAccessGuard` enforced — non-admin, non-granted users get 403.
- [ ] ENB grouping → one row per `(enpUserId, bookNo)` with correct counts.
- [ ] AV recording URL works + logs `view_recording`.
- [ ] Module-level JSDoc cites GF-16, GF-26 + "Electronic Notarization Data Sharing Guidelines".
- [ ] `pnpm typecheck` + `pnpm lint` pass.
