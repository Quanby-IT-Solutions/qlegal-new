# FE-01 — `(compliance)` route group, guard & shell

**Story:** S-01 shell · **Tags:** GF-16, GF-26
**Skill:** `nextjs-app-router`, `better-auth`, `tailwind-shadcn` · **Agent:** `web-frontend-developer`
**Depends on:** BE-01 · **Blocks:** FE-03, FE-04, FE-05

## Goal
SC/compliance console shell: a route group + a layout that gates on the **grant**
(`profile.complianceAuditAccess === true` OR `role === "admin"`), not a role.
Mirror `apps/web/app/(admin)/layout.tsx`.

## Files
- `apps/web/app/(compliance)/layout.tsx`
- `apps/web/app/(compliance)/compliance/page.tsx` (dashboard → FE-03)
- `apps/web/app/(compliance)/compliance/commission-records/page.tsx`
- `apps/web/app/(compliance)/compliance/enbs/page.tsx`
- `apps/web/app/(compliance)/compliance/documents/page.tsx`
- `apps/web/app/(compliance)/compliance/recordings/page.tsx`
- `apps/web/app/(compliance)/compliance/exports/page.tsx`
- `apps/web/app/(compliance)/compliance/access-log/page.tsx`
- `apps/web/features/compliance-audit/components/compliance-forbidden.tsx`
- `apps/web/features/compliance-audit/components/compliance-header.tsx`

## Layout / guard (mirror admin layout)
```tsx
const auth = await resolveProtectedSession()
if (auth.kind === "unauthenticated") redirect("/")
// ...recoverable + mfa checks as in (admin)/layout.tsx...
const profile = await loadDashboardProfile()
const allowed = profile?.role === "admin" || profile?.complianceAuditAccess === true
if (!allowed) return <ComplianceForbidden />
```
> Requires BE-01 §4: `UserProfile.complianceAuditAccess` exposed on `/profile/me`.

`page.tsx` files are thin — render the feature content component (FE-03/04/05).
No business logic in `app/` (CLAUDE.md).

## Header
`compliance-header.tsx`: title "Compliance Audit — Data Sharing" + nav to the 7
routes. Banner: "Access under the Electronic Notarization Data Sharing Guidelines
(GF-16, GF-26). All access is logged." Mirror `admin-header.tsx`; `size-*` icons.

## Acceptance criteria
- [ ] Granted user OR admin → shell renders; everyone else → `ComplianceForbidden`.
- [ ] All 7 routes exist + render a placeholder content component.
- [ ] No business logic in `app/`; no barrel files.
- [ ] `pnpm lint` passes.
