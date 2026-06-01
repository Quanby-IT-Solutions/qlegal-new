# FE-04 — ENBs, notarized documents & AV recordings pages

**Story:** S-01 · **Tags:** GF-16, GF-26
**Skill:** `nextjs-app-router`, `tailwind-shadcn`, `tanstack-query-orpc` · **Agent:** `web-frontend-developer`
**Depends on:** FE-01, FE-02 · **Blocks:** none

## Goal
Read-only browse/drill-down for the three notarial datasets. Every "open" hits a
logged backend endpoint (S-02 trail).

## New files
- `apps/web/features/compliance-audit/components/enbs-content.tsx`
- `apps/web/features/compliance-audit/components/notarized-documents-content.tsx`
- `apps/web/features/compliance-audit/components/av-recordings-content.tsx`

## ENBs
- `useEnbsQuery(filter)` → table: ENP name, book no, act count, first/last act.
- Row click → documents view filtered by `(enpUserId, bookNo)`
  (`/compliance/documents?enpUserId=...&bookNo=...` or shared filter state).

## Notarized documents
- `useNotarizedDocumentsQuery(filter)`; filters: ENP, bookNo, scStatus, date range.
- Columns: act number, type, title, book/page, executed-at, SC status badge, has-document.
- Detail open → `useNotarizedDocumentQuery(id)` in dialog/drawer (backend logs
  `view_document`); link to notarized PDF if `hasDocument`.

## AV recordings
- `useAvRecordingsQuery(filter)` → table: id, ENP, session/appointment, size, mime,
  sha256 (truncated), created-at.
- "Play/Open" → `useAvRecordingUrlMutation` (lazy, logs `view_recording`), open signed
  URL (video element / new tab). Show `sha256` for integrity attestation.
- Copy: "Opening a recording is logged."

## Acceptance criteria
- [ ] Three tables load real data with pagination + filters.
- [ ] ENB → documents drill-down carries `enpUserId`+`bookNo`.
- [ ] Opening a document/recording produces an access-log entry (verify on FE-05).
- [ ] Recording playback uses lazily-fetched signed URL; sha256 shown.
- [ ] Read-only; `size-*`; loading/empty/error states; `pnpm lint` passes.
