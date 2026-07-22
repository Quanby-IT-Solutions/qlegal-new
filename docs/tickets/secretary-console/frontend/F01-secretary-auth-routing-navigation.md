# F01 Secretary Auth Routing Navigation

## Goal

Add secretary-aware frontend routing, navigation, and layout so secretary users sign in with email/password and land in a separate `/secretary` console instead of admin, ENP, or client screens.

## Files To Create Or Modify

- Modify `apps/web/features/auth/lib/navigate-after-auth.ts`
- Modify `apps/web/features/auth/lib/post-login-redirect.ts`
- Modify `apps/web/features/navigation/nav-config.ts`
- Create `apps/web/app/(secretary)/layout.tsx`
- Create `apps/web/app/(secretary)/secretary/page.tsx`
- Create `apps/web/features/secretary/components/secretary-sidebar-shell.tsx`
- Create `apps/web/features/secretary/components/secretary-forbidden.tsx`
- Create `apps/web/features/secretary/components/secretary-overview-placeholder.tsx` if the full overview content is deferred to F03

## Requirements

- Load `nextjs-app-router`, `tailwind-shadcn`, `tanstack-query-orpc`, `vercel-react-best-practices`, and `testing-strategies` before implementation.
- Route users with `profile.role === "secretary"` to `/secretary` after sign-in.
- Do not treat `secretary` as an admin role in `isAdminRole()`.
- Add `secretary` to `SiteRole`.
- Add secretary navigation items:
  - Overview: `/secretary`
  - Requests: `/secretary/requests`
  - ENB Access: `/secretary/enb-access`
  - Registry: `/secretary/registry`
  - Reports: `/secretary/reports`
  - Messages: `/secretary/messages`
- Create a separate secretary route group and shell.
- Block non-secretary users from `(secretary)` routes.
- Do not expose admin nav items or ENP action nav items in the secretary shell.
- Keep existing admin, ENP, client, and witness routing unchanged.

## Implementation Notes

- Use existing admin/site sidebar patterns, but create secretary-specific components rather than putting secretary conditionals into ENP screens.
- The initial `/secretary` page may render a read-only overview placeholder or loading shell until F03 supplies data.
- Use existing `loadDashboardProfile` or the same server-side profile-loading pattern used by admin layout.
- For forbidden state, use a small dedicated `SecretaryForbidden` component with a clear title and a link to the correct home route.
- Use `size-*` Tailwind utilities for square icons.
- Do not create barrel files in `apps/`.

## Tests Or Verification

Run:

```bash
pnpm --filter @repo/web test -- auth
pnpm --filter @repo/web typecheck
pnpm lint
```

Manual verification:

- A secretary profile redirects to `/secretary`.
- An admin profile still redirects to `/admin`.
- An ENP/client profile still redirects to `/dashboard`.
- Non-secretary access to `/secretary` shows the forbidden state or redirects according to the existing route pattern.

## Done Criteria

- Secretary has a dedicated route shell and nav.
- Login routing handles secretary without changing other roles.
- Non-secretary users cannot use the secretary console.
- Relevant changes are committed with a focused message such as `feat: implement F01 secretary routing`.
