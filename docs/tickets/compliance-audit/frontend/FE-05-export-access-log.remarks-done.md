# FE-05 — Export UI + access-log page + chain-verify

**Story:** S-02 · **Tags:** GF-16, GF-26
**Skill:** `nextjs-app-router`, `tailwind-shadcn`, `tanstack-query-orpc` · **Agent:** `web-frontend-developer`
**Depends on:** FE-02, BE-06 · **Blocks:** none

## Goal
Export any dataset (CSV/JSON) and view the auditor's own tamper-evident access trail
with a live integrity check.

## New files
- `apps/web/features/compliance-audit/components/exports-content.tsx`
- `apps/web/features/compliance-audit/components/access-log-content.tsx`

## Exports
- Form: dataset (commission_records | enb | notarized_documents | av_recordings),
  format (csv | json), optional filter (ENP, date range).
- Submit → `useCreateExportMutation()`. On success show: row count, `exportSha256`
  (copyable), `chainHeadHash`, signature present/absent, **Download** button (`downloadUrl`).
- Copy: "Each export is hashed, bound to the current audit-trail head, and signed —
  self-verifying and admissible (GF-16, GF-26)."

## Access log
- **Integrity banner** `useVerifyChainQuery()`: "✓ Trail intact (N rows)" /
  "✗ Integrity FAILED — first broken row <id>", + manual "Re-verify".
- Table `useMyAccessLogQuery({limit, offset})`: occurred-at, action, target type/id,
  `rowHash` (truncated, copyable), `prevHash` (truncated). Paginate. Convey chain
  visually (monospace hashes, "← links to previous").

## Acceptance criteria
- [ ] Export → downloadable CSV/JSON; sha256 + chain head + signature shown.
- [ ] Creating an export adds an `export` row (visible after refresh).
- [ ] Access-log page shows the actor's own entries with hashes + integrity status.
- [ ] "Re-verify" re-runs `verifyChain`.
- [ ] `pnpm lint` + `pnpm typecheck` pass.
