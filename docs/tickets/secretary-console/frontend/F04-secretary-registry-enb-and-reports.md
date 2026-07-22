# F04 Secretary Registry ENB And Reports

## Goal

Build the secretary registry, ENB access, analytics, and report screens for assigned ENPs.

## Files To Create Or Modify

- Create `apps/web/app/(secretary)/secretary/registry/page.tsx`
- Create `apps/web/app/(secretary)/secretary/enb-access/page.tsx`
- Create `apps/web/app/(secretary)/secretary/reports/page.tsx`
- Create `apps/web/features/secretary/components/secretary-registry-content.tsx`
- Create `apps/web/features/secretary/components/secretary-enb-access-content.tsx`
- Create `apps/web/features/secretary/components/secretary-reports-content.tsx`
- Modify `apps/web/features/secretary/api/secretary.hooks.ts`
- Reuse `apps/web/features/secretary/components/secretary-enp-filter.tsx`

## Requirements

- Load `nextjs-app-router`, `tailwind-shadcn`, `tanstack-query-orpc`, `vercel-react-best-practices`, and `testing-strategies` before implementation.
- Use secretary endpoints from B03.
- Registry page must show assigned ENP registry/notarial book records with:
  - act number
  - act type
  - title
  - ENP
  - book number
  - page number
  - SC status
  - executed date
  - document availability flag
- ENB access page must show assigned ENP ENB access and certified true copy requests with:
  - requester
  - ENP
  - request type
  - request mode
  - certified true copy flag
  - outcome
  - requested date
- Reports page must show:
  - request volume by status
  - activity by ENP
  - date-bucketed volume
  - completion/notarization progress summary where returned by the API
- Every table and report must respect the selected ENP filter.
- Do not expose sealed PDF downloads, document passwords, signing links, or private file object URLs unless the secretary API explicitly returns a safe capability.
- Do not render grant/refuse ENB access, registry edit, or document action buttons.

## Implementation Notes

- Match compliance/admin report density and avoid marketing-style layout.
- Use restrained cards only for repeated metrics and chart panels.
- Use a consistent filter bar across Registry, ENB Access, and Reports.
- Keep charts simple and source-backed; avoid fabricating values in the UI.
- If the API returns no report buckets, show a real empty state instead of mock data.
- Use existing shared states for loading/error/empty where available.

## Tests Or Verification

Run:

```bash
pnpm --filter @repo/web test -- secretary
pnpm --filter @repo/web typecheck
pnpm lint
```

Manual verification:

- Registry rows are assignment-scoped.
- ENB access rows are assignment-scoped.
- Reports change when the ENP filter changes.
- No sensitive file/download/signing capabilities appear unless returned explicitly by the secretary API.
- No ENB decision or registry edit controls appear.

## Done Criteria

- `/secretary/registry`, `/secretary/enb-access`, and `/secretary/reports` are implemented.
- All surfaces are read-only and assignment-scoped.
- Report visuals are populated only from API data.
- Relevant changes are committed with a focused message such as `feat: implement F04 secretary registry reports`.
