# FE-04 — Admin UI to manage filter terms (optional)

**Layer:** Frontend / Next.js
**Package:** `apps/web`
**Depends on:** BE-05
**Priority:** Low (ship BE/FE core first)
**Skills:** `nextjs-app-router`, `tailwind-shadcn`, `tanstack-query-orpc`

## Goal

Admin page to list, search, add, edit, toggle, and delete filter terms — so non-engineers manage the word list.

## Implementation

- New feature folder `apps/web/features/content-filter/` (api hooks, components).
- Route under the existing admin area in `apps/web/app/` (match where other admin pages live — search for an admin route group).
- Hooks in `features/content-filter/api/filter-terms.hooks.ts` wrapping BE-05 procedures (`list`, `create`, `update`, `setActive`, `delete`) with TanStack Query + cache invalidation (mirror the pattern in web-rules.md).
- Components: a data table (term, language, category, action, active toggle), an add/edit dialog (shadcn `Dialog` + form), filter-by-category/language, search box.

## Acceptance criteria

- [ ] Page reachable only by admins (route guarded; non-admins redirected/403).
- [ ] List with search + filters; create/edit dialog validates against BE-05 enums.
- [ ] Toggle active flips `isActive`; deleting removes the term; mutations invalidate the list query.
- [ ] After a change, sending a message reflects it (end-to-end with BE-05 `refresh()`).
- [ ] `pnpm typecheck` + lint pass; `size-*` for square icons.

## Notes

- Reuse existing admin table/dialog patterns in the codebase rather than inventing new ones.
- This unblocks ops to expand Bisaya/Ilocano coverage over time without engineering.
