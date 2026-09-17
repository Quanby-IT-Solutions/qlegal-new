# IEN Session Refactor

> **For agentic workers:** Work one ticket at a time. After a ticket is verified, commit only that ticket's changes with explicit paths, then rename the ticket to `*-DONE.md`. Do not include unrelated unstaged changes in the ticket commit.

**Goal:** Replace the user-facing QuickSign flow with a dedicated IEN Session route and UX for in-person electronic notarization.

**Architecture:** Treat this as a frontend-first rename and flow cleanup. Keep backend contracts, database tables, and persisted `quicksign_*` fields unchanged unless a later migration ticket explicitly owns that rename. The public route, visible copy, navigation, and IEN session behavior move from `/quicksign` to `/ien-session`.

**Tech stack:** Next.js App Router, React, Tailwind/shadcn UI, TanStack Query, oRPC client hooks.

---

## Ticket Set

Implementation tickets live in `docs/tickets/ien-session-refactor/frontend/`.

1. `ien-1-route-rename-and-redirect.md`
2. `ien-2-ien-only-entry-and-copy.md`
3. `ien-3-merge-initiate-signing-into-continue.md`
4. `ien-4-exit-to-appointments.md`
5. `ien-5-update-return-paths-guided-tours-and-links.md`
6. `ien-6-verification-and-quicksign-copy-cleanup.md`

## Global Rules

- Commit hygiene is mandatory for every ticket:
  - Run `git status --short` before starting.
  - Preserve unrelated unstaged changes.
  - Stage only explicit files owned by the current ticket.
  - Commit each completed ticket separately.
  - Do not mix ticket implementation with `*-DONE.md` renames from other tickets.
- Use `/ien-session` as the canonical public route.
- Treat `/ien-sesison` as a typo; do not implement the misspelled route unless product explicitly requests compatibility.
- Keep backend/API/database `quicksign` identifiers during this ticket set.
- No barrel files in `apps/`.
- Use `pnpm`, not npm or yarn.

## Target User Flow

1. ENP proceeds to IEN session from appointments or document review.
2. App navigates to `/ien-session`.
3. `/ien-session` restores the active IEN project/bootstrap.
4. The page shows IEN Session copy, not QuickSign copy.
5. ENP plots signature/date fields.
6. ENP clicks `Continue to send links`.
7. If the signing project is not ready, that click prepares/initiates it.
8. The flow sends signing links or displays the in-person handoff/status UI.
9. ENP clicks `Exit`.
10. App clears IEN session storage and navigates to `/appointments`.

## Out Of Scope

- Renaming database tables such as `quicksign_projects`.
- Renaming backend modules/controllers/services.
- Renaming oRPC contract namespaces.
- Changing DocOnChain or DocuSign vendor behavior beyond return URL/path handling.
- Redesigning REN or pre-signed notarization flows outside what is needed for IEN session compatibility.

## Completion Checklist

- [ ] `/ien-session` renders the IEN session page.
- [ ] `/quicksign` redirects to `/ien-session`.
- [ ] Proceeding from document review or appointments opens `/ien-session`.
- [ ] No valid IEN session at `/ien-session` redirects to `/appointments`.
- [ ] The old standalone QuickSign fixture wizard is not shown after Exit.
- [ ] `Continue to send links` handles signing-project initiation when needed.
- [ ] `Exit` redirects to `/appointments`.
- [ ] DocuSign return handling works at `/ien-session/docusign-return`.
- [ ] User-facing IEN pages do not show `QuickSign`.
- [ ] `pnpm --filter @repo/web typecheck`
- [ ] `pnpm --filter @repo/web test`

