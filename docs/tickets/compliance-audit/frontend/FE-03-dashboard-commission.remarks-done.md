# FE-03 — Dashboard + commission records page

**Story:** S-01 · **Tags:** GF-16, GF-26
**Skill:** `nextjs-app-router`, `tailwind-shadcn`, `tanstack-query-orpc` · **Agent:** `web-frontend-developer`
**Depends on:** FE-01, FE-02 · **Blocks:** none

## Goal
Auditor dashboard (entry + chain-integrity badge) + commission records table. Mirror
`admin-registry-oversight-content.tsx` / `admin-users-content.tsx` for table/badge style.

## New files
- `apps/web/features/compliance-audit/components/compliance-overview-content.tsx`
- `apps/web/features/compliance-audit/components/commission-records-content.tsx`

## Dashboard
- Cards/links to the 4 datasets + exports + access log.
- **Chain-integrity badge** via `useVerifyChainQuery()`: green "Trail intact (N rows)"
  or red "Trail integrity FAILED — broken at <id>". Visible proof of S-02.
- Banner citing authority (GF-16, GF-26; "All access is logged").

## Commission records
- `useCommissionRecordsQuery(filter)`; ENP search + pagination.
- Columns: ENP name, email, commission no, valid-until, PTR/IBP, status badge
  (active/expired/suspended — reuse mapping from `admin-registry-oversight-content.tsx`).
- Read-only (no actions). Loading/empty/error states.

## Acceptance criteria
- [ ] Dashboard shows live chain-integrity from `verifyChain`.
- [ ] Commission table loads real data, paginates, filters by ENP, status badges.
- [ ] No mutation controls. `size-*` icons; responsive; `pnpm lint` passes.
