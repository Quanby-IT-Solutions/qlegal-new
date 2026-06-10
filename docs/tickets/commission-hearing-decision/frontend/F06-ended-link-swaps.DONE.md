# F06 — frontend: swap "Open hearing lobby" → "View hearing outcome" when ended

**Layer:** web
**Depends on:** F02, B03 (`hearingStatus`/`commission` on app schema)

## Problem

After a hearing ends/decides, the applicant dashboard banner and the schedule form still show
"Open hearing lobby". They should link to the notice page instead.

## Reference

"Open hearing lobby" links live in:
- `apps/web/features/enp-commission-application/components/commission-summary-hearing-notice.tsx`
- `apps/web/features/enp-commission-application/components/commission-summary-hearing-schedule-form.tsx` (~line 132)
- `commission-hearing-lobby-content.tsx` ended branch
- `apps/web/features/dashboard/components/dashboard-content.tsx` (~line 569, reuses the notice component)

## Files

- **Edit:** `commission-summary-hearing-notice.tsx`
- **Edit:** `commission-summary-hearing-schedule-form.tsx`
- **Edit:** `commission-hearing-lobby-content.tsx`

## Implementation

1. Surface hearing status to the banner: the `summaryHearing` payload / application now carries
   `hearingStatus` (B03). When `hearingStatus === "ended"` (or app status is approved/rejected),
   render a "View hearing outcome" link to `/commission-hearings/{roomId}/notice` instead of the
   lobby link.
2. Schedule form: when decided, show "View hearing outcome" + (if approved) render the certificate (F04).
3. Lobby content: when status is `ended`, replace join UI with a "View hearing outcome" redirect/link.
   (Fixing `commission-summary-hearing-notice.tsx` covers the dashboard banner automatically.)

## Acceptance criteria

- [ ] Ended/decided hearings show "View hearing outcome" → notice page everywhere the lobby link was.
- [ ] Scheduled (not-yet-ended) hearings still link to the lobby.
- [ ] `pnpm lint && pnpm typecheck` clean.

## Commit

`feat(commission-hearing): swap ended-hearing links to notice page [F06]`
