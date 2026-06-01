# BE-03 — Contracts: schemas + contract router

**Story:** S-01 + S-02 · **Tags:** GF-16, GF-26
**Skill:** `orpc-contracts` · **Agent:** `backend-developer`
**Depends on:** BE-01 · **Blocks:** BE-05, BE-06, FE-02

## Goal
Define the oRPC contract for the compliance-audit surface. Mirror
`packages/contracts/src/modules/v1/admin/admin.contract.ts` + `admin.schema.ts`.

## New files
- `packages/contracts/src/modules/v1/compliance-audit/compliance-audit.schema.ts`
- `packages/contracts/src/modules/v1/compliance-audit/compliance-audit.contract.ts`

## Schemas (`compliance-audit.schema.ts`)
Reuse `../shared/enums.js` (`ScStatusEnum`, `ActTypeEnum`). Co-locate inferred types.

```ts
export const ComplianceDateRangeSchema = z.object({ from: z.string().optional(), to: z.string().optional() })

export const CommissionRecordSchema = z.object({
  enpUserId: z.string(), enpName: z.string(), email: z.string(),
  npnCommissionNo: z.string().nullable(), commissionValidUntil: z.string().nullable(),
  ptrNo: z.string().nullable(), ibpNo: z.string().nullable(), notaryAddress: z.string().nullable(),
  commissionStatus: z.enum(["active", "expired", "suspended"]),
})
export const EnbSummarySchema = z.object({
  enpUserId: z.string(), enpName: z.string(), bookNo: z.string(),
  actCount: z.number().int(), firstActAt: z.string().nullable(), lastActAt: z.string().nullable(),
})
export const NotarizedDocumentSchema = z.object({
  id: z.string(), enpUserId: z.string(), enpName: z.string(),
  actNumber: z.string(), actType: ActTypeEnum, title: z.string(),
  bookNo: z.string().nullable(), pageNo: z.string().nullable(),
  executedAt: z.string(), scStatus: ScStatusEnum, hasDocument: z.boolean(),
})
export const AvRecordingSchema = z.object({
  id: z.string(), sessionId: z.string().nullable(), appointmentId: z.string().nullable(),
  enpUserId: z.string().nullable(), sha256: z.string(), sizeBytes: z.number(),
  mime: z.string(), createdAt: z.string(),
})

export const ComplianceListFilterSchema = z.object({
  enpUserId: z.string().optional(), bookNo: z.string().optional(),
  scStatus: ScStatusEnum.optional(), dateRange: ComplianceDateRangeSchema.optional(),
  limit: z.number().int().min(1).max(200).default(50), offset: z.number().int().min(0).default(0),
})
export const IdParamSchema = z.object({ id: z.string().min(1) })

export const ComplianceExportRequestSchema = z.object({
  dataset: z.enum(["commission_records", "enb", "notarized_documents", "av_recordings"]),
  format: z.enum(["csv", "json"]),
  filter: ComplianceListFilterSchema.omit({ limit: true, offset: true }).optional(),
})
export const ComplianceExportResultSchema = z.object({
  exportId: z.string(), fileObjectId: z.string().nullable(), downloadUrl: z.string().nullable(),
  exportSha256: z.string(), chainHeadHash: z.string().nullable(),
  manifestSignature: z.string().nullable(), rowCount: z.number().int(),
})

export const AccessLogEntrySchema = z.object({
  id: z.string(), actorUserId: z.string(), actorRole: z.string().nullable(),
  action: z.string(), targetType: z.string().nullable(), targetId: z.string().nullable(),
  prevHash: z.string().nullable(), rowHash: z.string(), occurredAt: z.string(),
})
export const ChainVerifyResultSchema = z.object({
  intact: z.boolean(), checkedRows: z.number().int(), firstBrokenRowId: z.string().nullable(),
})
// export z.infer types for all of the above
```

## Contract (`compliance-audit.contract.ts`)
Mirror `adminContract`. Routes under `/compliance`, tag `["Compliance Audit"]`.
```ts
export const complianceAuditContract = {
  // S-01 reads
  listCommissionRecords: oc.route({ method:"GET", path:"/compliance/commission-records", tags:["Compliance Audit"], summary:"List ENP commission records (read-only, GF-26)" }).input(ComplianceListFilterSchema).output(z.array(CommissionRecordSchema)),
  listEnbs:               oc.route({ method:"GET", path:"/compliance/enbs", tags:["Compliance Audit"], summary:"List Electronic Notarial Books" }).input(ComplianceListFilterSchema).output(z.array(EnbSummarySchema)),
  listNotarizedDocuments: oc.route({ method:"GET", path:"/compliance/documents", tags:["Compliance Audit"], summary:"List notarized documents" }).input(ComplianceListFilterSchema).output(z.array(NotarizedDocumentSchema)),
  getNotarizedDocument:   oc.route({ method:"GET", path:"/compliance/documents/{id}", tags:["Compliance Audit"], summary:"View a notarized document (logged)" }).input(IdParamSchema).output(NotarizedDocumentSchema),
  listAvRecordings:       oc.route({ method:"GET", path:"/compliance/recordings", tags:["Compliance Audit"], summary:"List AV recordings" }).input(ComplianceListFilterSchema).output(z.array(AvRecordingSchema)),
  getAvRecordingUrl:      oc.route({ method:"GET", path:"/compliance/recordings/{id}/url", tags:["Compliance Audit"], summary:"Signed URL for an AV recording (logged)" }).input(IdParamSchema).output(z.object({ url: z.string(), expiresAt: z.string() })),
  // S-02 export + trail
  createExport:    oc.route({ method:"POST", path:"/compliance/exports", tags:["Compliance Audit"], summary:"Export audit records (tamper-evident, GF-16)" }).input(ComplianceExportRequestSchema).output(ComplianceExportResultSchema),
  listMyAccessLog: oc.route({ method:"GET", path:"/compliance/access-log", tags:["Compliance Audit"], summary:"My own access trail" }).input(z.object({ limit: z.number().int().min(1).max(200).default(50), offset: z.number().int().min(0).default(0) })).output(z.array(AccessLogEntrySchema)),
  verifyChain:     oc.route({ method:"GET", path:"/compliance/access-log/verify", tags:["Compliance Audit"], summary:"Verify access-log hash-chain integrity" }).output(ChainVerifyResultSchema),
}
```

## Wire-up
- `packages/contracts/src/modules/v1/v1.contract.ts`: import `complianceAuditContract`,
  add `complianceAudit: complianceAuditContract,` to the router (near `admin:`).
- `packages/contracts/src/index.ts`: re-export inferred types used by web
  (`CommissionRecord`, `EnbSummary`, `NotarizedDocument`, `AvRecording`,
  `ComplianceExportResult`, `AccessLogEntry`, `ChainVerifyResult`, filter inputs).

## Acceptance criteria
- [ ] Files compile; `v1Contract` includes `complianceAudit`.
- [ ] Inferred types exported from `@repo/contracts`.
- [ ] Every route has `summary` + `tags:["Compliance Audit"]`.
- [ ] `pnpm typecheck` passes in `packages/contracts`.
