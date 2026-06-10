# F07 — frontend: admin detail decision panel + certificate

**Layer:** web
**Depends on:** F01, F03, F04

## Problem

The ENA should also be able to view/act on the decision from the application detail page, and see the
issued certificate there.

## Reference

`apps/web/features/admin/components/admin-commission-application-detail-content.tsx` — applicant info,
requirements checklist, "Open hearing" link (~line 92), status badge (supports approved/rejected).
List: `admin-commission-applications-content.tsx`.

## Files

- **Edit:** `apps/web/features/admin/components/admin-commission-application-detail-content.tsx`
- **Edit:** `apps/web/features/admin/components/admin-commission-applications-content.tsx`
- **Edit:** `apps/web/services/ws/ws-client.ts` (add `commission-hearing:decided` event)

## Implementation

1. Detail page: when the hearing is `ended` and not yet decided, mount
   `CommissionHearingDecisionPanel`; when approved, render `CommissionHearingCommissionCertificate`;
   when rejected, show the reason. "Open hearing" link → notice page when ended.
2. List: add an "Outcome" indicator/column (approved/rejected/pending); optional link to notice.
3. Add `commission-hearing:decided` to `ws-client.ts` (interface + forward) and refetch on receipt so
   the detail/list update live after a grant/deny.

## Acceptance criteria

- [ ] ENA can grant/deny from the detail page; certificate shows when approved.
- [ ] List reflects outcome; `commission-hearing:decided` updates views live.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): admin detail decision + certificate [F07]`
