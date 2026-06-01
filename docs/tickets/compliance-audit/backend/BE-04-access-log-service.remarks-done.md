# BE-04 — Access-log service (hash chain) + module skeleton

**Story:** S-02 core · **Tags:** GF-16, GF-26
**Skill:** `nestjs-framework`, `security-hardening` · **Agent:** `backend-developer`
**Depends on:** BE-02, BE-03 · **Blocks:** BE-05, BE-06

## Goal
Create the module `modules/v1/compliance-audit/` and the hash-chain append/verify
service every read + export uses.

## New files
- `apps/backend/src/modules/v1/compliance-audit/compliance-audit.module.ts`
- `apps/backend/src/modules/v1/compliance-audit/access-log.service.ts`

## `access-log.service.ts`
```ts
import { Injectable } from "@nestjs/common"
import { createHash } from "node:crypto"
import { asc, desc, eq } from "drizzle-orm"
import { complianceAccessLog } from "@repo/db/schema"
import { db } from "@/common/database/database.client"

export type AccessAction =
  | "view_commission" | "view_enb" | "view_document"
  | "view_recording" | "list_query" | "export" | "verify_chain"

export interface AppendInput {
  actorUserId: string
  actorRole?: string | null
  action: AccessAction
  targetType?: string | null
  targetId?: string | null
  context?: Record<string, unknown> | null
}

/** Deterministic canonical JSON (stable key order) for hashing. */
function canonical(obj: unknown): string {
  if (obj === null || typeof obj !== "object") return JSON.stringify(obj)
  if (Array.isArray(obj)) return `[${obj.map(canonical).join(",")}]`
  const keys = Object.keys(obj as Record<string, unknown>).sort()
  return `{${keys.map(k => `${JSON.stringify(k)}:${canonical((obj as Record<string, unknown>)[k])}`).join(",")}}`
}

@Injectable()
export class ComplianceAccessLogService {
  async append(input: AppendInput): Promise<{ rowHash: string; prevHash: string | null }> {
    return db.transaction(async tx => {
      const [head] = await tx
        .select({ rowHash: complianceAccessLog.rowHash })
        .from(complianceAccessLog)
        .orderBy(desc(complianceAccessLog.occurredAt), desc(complianceAccessLog.id))
        .limit(1)
        .for("update")
      const prevHash = head?.rowHash ?? null
      const occurredAt = new Date()
      const core = {
        actorUserId: input.actorUserId, actorRole: input.actorRole ?? null,
        action: input.action, targetType: input.targetType ?? null,
        targetId: input.targetId ?? null, context: input.context ?? null,
        occurredAt: occurredAt.toISOString(),
      }
      const rowHash = createHash("sha256").update((prevHash ?? "") + canonical(core)).digest("hex")
      await tx.insert(complianceAccessLog).values({ ...core, prevHash, rowHash, occurredAt })
      return { rowHash, prevHash }
    })
  }

  async verify(): Promise<{ intact: boolean; checkedRows: number; firstBrokenRowId: string | null }> {
    const rows = await db.select().from(complianceAccessLog)
      .orderBy(asc(complianceAccessLog.occurredAt), asc(complianceAccessLog.id))
    let prev: string | null = null
    for (const r of rows) {
      const core = {
        actorUserId: r.actorUserId, actorRole: r.actorRole, action: r.action,
        targetType: r.targetType, targetId: r.targetId, context: r.context,
        occurredAt: r.occurredAt.toISOString(),
      }
      const expected = createHash("sha256").update((prev ?? "") + canonical(core)).digest("hex")
      if (r.prevHash !== prev || r.rowHash !== expected) {
        return { intact: false, checkedRows: rows.length, firstBrokenRowId: r.id }
      }
      prev = r.rowHash
    }
    return { intact: true, checkedRows: rows.length, firstBrokenRowId: null }
  }

  async listForActor(actorUserId: string, limit: number, offset: number) {
    return db.select().from(complianceAccessLog)
      .where(eq(complianceAccessLog.actorUserId, actorUserId))
      .orderBy(desc(complianceAccessLog.occurredAt)).limit(limit).offset(offset)
  }

  /** Current chain head rowHash (for binding exports). */
  async headHash(): Promise<string | null> {
    const [head] = await db.select({ rowHash: complianceAccessLog.rowHash })
      .from(complianceAccessLog)
      .orderBy(desc(complianceAccessLog.occurredAt), desc(complianceAccessLog.id)).limit(1)
    return head?.rowHash ?? null
  }
}
```
> Verify `db.transaction` + `.for("update")` exist in this Drizzle/postgres-js setup.
> If `.for("update")` is unavailable, use `tx.execute(sql\`SELECT pg_advisory_xact_lock(hashtext('compliance_access_log'))\`)` at the top of the txn instead. The unique `rowHash` also guards races.

## `compliance-audit.module.ts`
Mirror `admin/admin.module.ts`:
```ts
@Module({
  controllers: [ComplianceAuditController],   // BE-05
  providers: [ComplianceAccessLogService, ComplianceAuditService, ComplianceExportService], // BE-05/06
})
export class ComplianceAuditModule {}
```
Register in `apps/backend/src/modules/v1/v1.module.ts` (import + add to `imports`,
near `AdminModule`).

## Acceptance criteria
- [ ] `append()` transactional; concurrent appends → linear chain, no shared `prevHash`.
- [ ] `verify()` → `intact:true` on clean chain; pinpoints a hand-tampered row.
- [ ] Canonical JSON key-order independent (unit test in BE-07).
- [ ] Module registered; `pnpm dev:backend` boots.
