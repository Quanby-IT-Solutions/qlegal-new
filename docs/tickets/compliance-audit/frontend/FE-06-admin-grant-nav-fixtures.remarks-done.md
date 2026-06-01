# FE-06 — Admin grant UI + nav + fixtures + polish

**Story:** S-01 + S-02 + Model B admin · **Tags:** GF-16, GF-26
**Skill:** `tailwind-shadcn`, `tanstack-query-orpc`, `web-design-guidelines` · **Agent:** `web-frontend-developer`
**Depends on:** BE-01 (grant API), FE-01..FE-05 · **Blocks:** none

## Goal
Let admins grant/revoke compliance access, surface the console in nav, add fixtures,
and run a design/a11y pass.

## Tasks
1. **Admin grant toggle** (the Model B control)
   - In `apps/web/features/admin/components/admin-users-content.tsx`, add a
     "Compliance access" toggle/badge per user.
   - New hook in `apps/web/features/admin/api/admin.hooks.ts`:
     `useSetComplianceAccessMutation()` → `orpcClient.admin.setComplianceAccess({ userId, granted })`,
     `onSuccess` invalidate `api.admin.listUsers.key()`.
   - Requires `AdminUser.complianceAuditAccess` in the contract (BE-01 §5) + listUsers returning it.
2. **Nav / entry**
   - Add a "Compliance Audit" entry for granted users + admins (find role/nav logic:
     `grep -rn "admin-sidebar\|role ===\|navItems" apps/web/features/navigation apps/web/core`).
   - Post-login: granted users may land on `/compliance` (optional; mirror admin redirect).
3. **Fixtures** (`apps/web/features/compliance-audit/lib/fixtures.ts`)
   - Mirror `features/admin/components/fixtures.ts`: sample commission records, one ENB
     with acts, notarized documents, AV recordings, access-log rows with believable
     hash chains (for empty-state/storybook).
4. **Polish / a11y** (`web-design-guidelines` skill)
   - Keyboard nav, focus states, table semantics, badge contrast, skeletons, empty/error
     states, `aria-label` on icon-only buttons. Confirm `size-*` (no `w-N h-N` dupes).

## Acceptance criteria
- [ ] Admin can grant/revoke compliance access from the users table; change persists + audited (BE-01).
- [ ] Granted users reach the console from nav (+ optional post-login redirect).
- [ ] Fixtures render all tables without a backend.
- [ ] `web-design-guidelines` review passes (no critical a11y issues).
- [ ] `pnpm lint && pnpm typecheck` clean.
