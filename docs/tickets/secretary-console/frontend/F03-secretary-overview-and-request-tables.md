# F03 Secretary Overview And Request Tables

## Goal

Build the secretary overview and request-monitoring screens for assigned ENP appointments, document review requests, and QuickSign/notarization progress.

## Files To Create Or Modify

- Create `apps/web/features/secretary/api/secretary.hooks.ts`
- Create `apps/web/features/secretary/components/secretary-enp-filter.tsx`
- Create `apps/web/features/secretary/components/secretary-overview-content.tsx`
- Create `apps/web/features/secretary/components/secretary-requests-content.tsx`
- Create `apps/web/features/secretary/components/secretary-readonly-detail-sheet.tsx`
- Modify `apps/web/app/(secretary)/secretary/page.tsx`
- Create `apps/web/app/(secretary)/secretary/requests/page.tsx`

## Requirements

- Load `nextjs-app-router`, `tailwind-shadcn`, `tanstack-query-orpc`, `vercel-react-best-practices`, and `testing-strategies` before implementation.
- Use secretary endpoints from B03.
- Show overview metrics across all assigned ENPs by default.
- Include an ENP filter with:
  - `All assigned ENPs`
  - one option for each assigned ENP
- Show request sections or tabs for:
  - appointments
  - document review requests
  - QuickSign/notarization progress
- Each table must show status, title/document, client, ENP, key dates, and latest progress fields returned by the API.
- Tables must support pagination and available status/date filters.
- Row actions must be read-only:
  - view details
  - message client when a connected client id is present
- Do not render approve, reject, quote, schedule, start session, sign, notarize, or registry edit controls.
- Include loading, empty, error, and forbidden states.

## Implementation Notes

- Use existing table/card density from admin and compliance pages rather than ENP workflow cards.
- Put shared secretary hooks in `apps/web/features/secretary/api/secretary.hooks.ts`.
- Keep row model types near the component or hook that uses them; do not add a type-only file in `apps/`.
- The detail sheet should display record metadata only and should not fetch or reveal secret document credentials.
- Message buttons should pass a client user id to the message flow added in F05; before F05 exists, render the button disabled with a clear tooltip or hide it until the hook is available.
- Use badges for statuses and consistent date formatting.

## Tests Or Verification

Run:

```bash
pnpm --filter @repo/web test -- secretary
pnpm --filter @repo/web typecheck
pnpm lint
```

Manual verification:

- A secretary with multiple assigned ENPs can switch between all and one ENP.
- Appointment, document review, and QuickSign rows change with the ENP filter.
- Empty state appears when no assigned ENP records exist.
- No operational action controls are visible.

## Done Criteria

- `/secretary` and `/secretary/requests` render read-only monitoring data.
- ENP filter scopes all request tables.
- Secretary cannot initiate operational actions from these screens.
- Relevant changes are committed with a focused message such as `feat: implement F03 secretary request tables`.
