# FE-02 — Query/mutation hooks

**Story:** S-01 + S-02 · **Tags:** GF-16, GF-26
**Skill:** `tanstack-query-orpc` · **Agent:** `web-frontend-developer`
**Depends on:** BE-03 · **Blocks:** FE-03, FE-04, FE-05

## Goal
Typed TanStack Query hooks for every compliance endpoint. Mirror
`apps/web/features/admin/api/admin.hooks.ts` (`orpc as any` shim, `orpcClient` for
mutations, `.queryOptions`/`.key()`).

## New file
- `apps/web/features/compliance-audit/api/compliance-audit.hooks.ts`

## Hooks
```ts
useCommissionRecordsQuery(filter)     // api.complianceAudit.listCommissionRecords
useEnbsQuery(filter)                  // api.complianceAudit.listEnbs
useNotarizedDocumentsQuery(filter)    // api.complianceAudit.listNotarizedDocuments
useNotarizedDocumentQuery(id)         // api.complianceAudit.getNotarizedDocument
useAvRecordingsQuery(filter)          // api.complianceAudit.listAvRecordings
useAvRecordingUrlMutation()           // lazy GET on click -> getAvRecordingUrl (logged)
useMyAccessLogQuery({limit, offset})  // api.complianceAudit.listMyAccessLog
useVerifyChainQuery()                 // api.complianceAudit.verifyChain (manual/refetch)
useCreateExportMutation()             // api.complianceAudit.createExport
```

## Patterns
- Import types from `@repo/contracts` (`CommissionRecord`, `EnbSummary`,
  `NotarizedDocument`, `AvRecording`, `AccessLogEntry`, `ChainVerifyResult`,
  `ComplianceExportResult`).
- Queries `staleTime: 30 * 1000`.
- `useCreateExportMutation` `onSuccess` → invalidate `api.complianceAudit.listMyAccessLog.key()`
  (export adds an access-log row).
- `useAvRecordingUrlMutation` wraps `orpcClient.complianceAudit.getAvRecordingUrl({ id })`
  so it only fires (and logs) on open.
- `useVerifyChainQuery`: `enabled:false` + manual `refetch`, expose a trigger.

## Acceptance criteria
- [ ] All hooks typed end-to-end (no `any` beyond the established shim).
- [ ] Export mutation invalidates the access-log query.
- [ ] `pnpm typecheck` passes in `apps/web`.
