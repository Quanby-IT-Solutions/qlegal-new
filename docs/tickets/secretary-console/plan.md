# Secretary Console Implementation Plan

## Feature Goal

Implement a superadmin-managed `secretary` role whose users can monitor assigned ENPs' notarization work, analytics, reports, tables, registry, ENB access requests, and connected-client messages from a separate read-only `/secretary` console.

## Architecture Summary

Secretaries are platform operator accounts authenticated with email/password, not Google OAuth onboarding users. Superadmins create secretary accounts, receive a generated temporary password, and manage many-to-many secretary-to-ENP assignments.

Secretary access is enforced server-side from active ENP assignments. The secretary console uses dedicated read-only APIs and UI surfaces instead of reusing ENP action-heavy pages. The only secretary write permission is direct messaging as themselves, limited to clients connected to assigned ENPs through existing notarization records.

## Frontend Ticket List

- `frontend/F01-secretary-auth-routing-navigation.md`
- `frontend/F02-superadmin-secretary-management-ui.md`
- `frontend/F03-secretary-overview-and-request-tables.md`
- `frontend/F04-secretary-registry-enb-and-reports.md`
- `frontend/F05-secretary-messages.md`

## Backend Ticket List

- `backend/B01-secretary-role-schema-and-session.md`
- `backend/B02-superadmin-secretary-management-api.md`
- `backend/B03-secretary-monitoring-api.md`
- `backend/B04-secretary-messaging-permissions.md`
- `backend/B05-secretary-audit-and-test-hardening.md`

## Implementation Order

1. `backend/B01-secretary-role-schema-and-session.md`
2. `backend/B02-superadmin-secretary-management-api.md`
3. `frontend/F01-secretary-auth-routing-navigation.md`
4. `frontend/F02-superadmin-secretary-management-ui.md`
5. `backend/B03-secretary-monitoring-api.md`
6. `frontend/F03-secretary-overview-and-request-tables.md`
7. `frontend/F04-secretary-registry-enb-and-reports.md`
8. `backend/B04-secretary-messaging-permissions.md`
9. `frontend/F05-secretary-messages.md`
10. `backend/B05-secretary-audit-and-test-hardening.md`

## Backend Scope

### `backend/B01-secretary-role-schema-and-session.md`

Add the platform role and assignment model.

Likely files:

- `packages/db/src/schema.ts`
- `packages/db/src/migrations/*_secretary_role_assignments/migration.sql`
- `packages/contracts/src/modules/v1/shared/enums.ts`
- `packages/contracts/src/modules/v1/auth-profile/auth-profile.schema.ts`
- `apps/backend/src/common/session/qlegal-session.types.ts`
- `apps/backend/src/common/session/session-context.service.ts`
- `apps/backend/src/modules/v1/auth-profile/lib/effective-app-role.ts`
- `apps/backend/src/modules/v1/auth-profile/lib/effective-app-role.spec.ts`
- `apps/web/features/navigation/nav-config.ts`
- `apps/web/features/auth/lib/admin-role.ts`

Requirements:

- Extend `users.platform_role` type to include `secretary`.
- Add `secretary_enp_assignments` with secretary user, ENP user, active/deactivated timestamps, actor metadata, and indexes.
- Add `secretary` to API role/session schemas.
- Keep secretary separate from `admin`, `super_admin`, `sub_org_admin`, `enp`, and `client`.
- Secretaries must not satisfy existing admin-role checks unless a helper explicitly includes secretary.

### `backend/B02-superadmin-secretary-management-api.md`

Add superadmin-only secretary account and assignment management.

Likely files:

- `packages/contracts/src/modules/v1/admin/admin.schema.ts`
- `packages/contracts/src/modules/v1/admin/admin.contract.ts`
- `apps/backend/src/modules/v1/admin/admin.controller.ts`
- `apps/backend/src/modules/v1/admin/admin.service.ts`
- `apps/backend/src/modules/v1/admin/admin.service.spec.ts`

Requirements:

- Add endpoints to list secretary accounts and assignment state.
- Add endpoint to create a secretary with name/email and return a generated temporary password once.
- Add endpoint to deactivate a secretary account.
- Add endpoints to assign and unassign ENPs.
- Require `super_admin` for every secretary-management mutation.
- Prevent assigning non-ENP users as monitored ENPs.
- Prevent assigning non-secretary users as secretaries.
- Audit create, deactivate, assign, and unassign events.

### `backend/B03-secretary-monitoring-api.md`

Add secretary read-only data APIs.

Likely files:

- `packages/contracts/src/modules/v1/secretary/secretary.schema.ts`
- `packages/contracts/src/modules/v1/secretary/secretary.contract.ts`
- `packages/contracts/src/modules/v1/v1.contract.ts`
- `packages/contracts/src/index.ts`
- `apps/backend/src/modules/v1/secretary/secretary.module.ts`
- `apps/backend/src/modules/v1/secretary/secretary.controller.ts`
- `apps/backend/src/modules/v1/secretary/secretary.service.ts`
- `apps/backend/src/modules/v1/secretary/secretary.service.spec.ts`
- `apps/backend/src/modules/v1/app.module.ts`

Requirements:

- Add secretary overview metrics for all assigned ENPs and optional single-ENP filter.
- Add read-only lists for appointments, document review requests, QuickSign/notarization progress, ENB access requests, and registry acts.
- Support pagination, status filters, date filters, and ENP filters where applicable.
- Return only rows tied to active secretary assignments.
- Include enough row metadata for frontend tables without exposing write-only secrets.
- Do not expose mutation endpoints in the secretary contract.

### `backend/B04-secretary-messaging-permissions.md`

Restrict secretary direct messaging to connected clients.

Likely files:

- `packages/contracts/src/modules/v1/messages/messages.schema.ts`
- `apps/backend/src/modules/v1/messages/messages.service.ts`
- `apps/backend/src/modules/v1/messages/messages.service.spec.ts`
- `apps/web/features/messages/api/messages.hooks.ts`

Requirements:

- Add `Secretary` as a public DM peer role label.
- Secretary peer search must return only clients connected to assigned ENPs.
- Secretary open-conversation must reject unrelated clients.
- Secretary send-message must remain participant-based after conversation creation.
- Client conversations must display the secretary account as the sender.
- Existing ENP, client, admin, and system DM behavior must remain unchanged.

### `backend/B05-secretary-audit-and-test-hardening.md`

Close permission gaps and add cross-feature regression coverage.

Likely files:

- `apps/backend/src/shared/guards/role.guard.ts`
- `apps/backend/src/modules/v1/admin/admin.controller.ts`
- `apps/backend/src/modules/v1/secretary/secretary.controller.ts`
- `apps/backend/src/modules/v1/secretary/secretary.service.spec.ts`
- `apps/backend/src/modules/v1/messages/messages.service.spec.ts`
- `apps/backend/src/modules/v1/admin/admin.service.spec.ts`

Requirements:

- Verify secretary cannot access admin-only endpoints.
- Verify secretary cannot call ENP operational mutation endpoints.
- Verify assigned ENP filtering cannot be bypassed by request input.
- Verify assignment changes affect secretary data access immediately.
- Verify audit events are written for superadmin secretary-management actions.

## Frontend Scope

### `frontend/F01-secretary-auth-routing-navigation.md`

Add secretary routing and shell.

Likely files:

- `apps/web/features/auth/lib/navigate-after-auth.ts`
- `apps/web/features/auth/lib/post-login-redirect.ts`
- `apps/web/features/navigation/nav-config.ts`
- `apps/web/app/(secretary)/layout.tsx`
- `apps/web/app/(secretary)/secretary/page.tsx`
- `apps/web/features/secretary/components/secretary-sidebar-shell.tsx`
- `apps/web/features/secretary/components/secretary-forbidden.tsx`

Requirements:

- Route secretary users to `/secretary` after sign-in.
- Add separate secretary layout and sidebar.
- Show Overview, Requests, ENB Access, Registry, Reports, and Messages navigation.
- Block non-secretaries from `/secretary`.
- Do not treat secretary as admin in existing admin route helpers.

### `frontend/F02-superadmin-secretary-management-ui.md`

Add superadmin UI for account creation and assignments.

Likely files:

- `apps/web/app/(admin)/admin/secretaries/page.tsx`
- `apps/web/features/admin/api/admin.hooks.ts`
- `apps/web/features/admin/components/admin-secretaries-content.tsx`
- `apps/web/features/admin/components/create-secretary-dialog.tsx`
- `apps/web/features/admin/components/secretary-enp-assignment-dialog.tsx`
- `apps/web/features/navigation/nav-config.ts`

Requirements:

- Add an admin nav item visible only to `super_admin`.
- Create secretary form asks for name and email.
- Show generated temporary password once after successful creation.
- Provide assignment management for one or more ENPs.
- Provide deactivate action for secretary accounts.
- Do not show secretary management to `admin`, `sub_org_admin`, `enp`, or `client`.

### `frontend/F03-secretary-overview-and-request-tables.md`

Build secretary overview and primary request tables.

Likely files:

- `apps/web/features/secretary/api/secretary.hooks.ts`
- `apps/web/features/secretary/components/secretary-overview-content.tsx`
- `apps/web/features/secretary/components/secretary-requests-content.tsx`
- `apps/web/app/(secretary)/secretary/requests/page.tsx`

Requirements:

- Show overview metrics across assigned ENPs.
- Add ENP filter that defaults to all assigned ENPs.
- Show appointment bookings, document review requests, and QuickSign/notarization progress.
- Use read-only row actions only, such as view details and message client.
- Display empty, loading, error, and forbidden states.

### `frontend/F04-secretary-registry-enb-and-reports.md`

Build registry, ENB access, analytics, and report surfaces.

Likely files:

- `apps/web/app/(secretary)/secretary/registry/page.tsx`
- `apps/web/app/(secretary)/secretary/enb-access/page.tsx`
- `apps/web/app/(secretary)/secretary/reports/page.tsx`
- `apps/web/features/secretary/components/secretary-registry-content.tsx`
- `apps/web/features/secretary/components/secretary-enb-access-content.tsx`
- `apps/web/features/secretary/components/secretary-reports-content.tsx`

Requirements:

- Show registry/notarial book records for assigned ENPs.
- Show ENB access and certified true copy requests for assigned ENPs.
- Show report cards/charts for request volume, statuses, completion, and activity by ENP.
- Keep every table read-only.
- Do not expose sealed PDF or sensitive file downloads unless the backend secretary API explicitly returns a safe view URL or download capability.

### `frontend/F05-secretary-messages.md`

Add secretary-safe messaging entry points.

Likely files:

- `apps/web/app/(secretary)/secretary/messages/page.tsx`
- `apps/web/features/messages/components/messages-view.tsx`
- `apps/web/features/messages/components/messages-new-chat-dialog.tsx`
- `apps/web/features/messages/components/messages-details-panel.tsx`
- `apps/web/features/secretary/components/secretary-message-client-button.tsx`

Requirements:

- Reuse the existing messages UI where possible.
- Secretary new-chat search must use backend-filtered connected-client search.
- Add message-client buttons from secretary tables when a connected client is present.
- Show peer role label as `Client` for clients and `Secretary` for secretary accounts.
- Preserve existing client/ENP/admin messaging behavior.

## Acceptance Criteria

- Superadmin can create a secretary account with name and email.
- Backend returns a generated temporary password only in the create response.
- Secretary can sign in with email/password and lands at `/secretary`.
- Secretary can monitor multiple assigned ENPs and filter by ENP.
- Secretary sees appointments, document review requests, QuickSign/notarization progress, ENB access requests, registry records, analytics, and reports only for assigned ENPs.
- Secretary cannot access admin-only pages or admin-only APIs.
- Secretary cannot call ENP operational mutation endpoints.
- Secretary can open and send DMs only with connected clients.
- Secretary DMs appear as the secretary's own account.
- Superadmin assignment changes immediately affect secretary visibility.
- Existing admin, ENP, client, compliance, and direct-message behavior remains unchanged.

## Verification Commands

Run these after the relevant ticket batches:

```bash
pnpm --filter @repo/contracts test
pnpm --filter @repo/backend test -- secretary
pnpm --filter @repo/backend test -- messages
pnpm --filter @repo/backend test -- admin
pnpm --filter @repo/web test -- secretary
pnpm --filter @repo/web test -- messages
pnpm --filter @repo/web typecheck
pnpm --filter @repo/backend typecheck
pnpm lint
```

Run database verification after schema changes:

```bash
pnpm db:generate
pnpm db:push
```

Manual verification:

- Sign in as superadmin and create a secretary.
- Sign in as the secretary with the generated password.
- Confirm `/secretary` loads assigned ENP data only.
- Confirm unassigned ENP data does not appear by changing request filters.
- Confirm secretary can message a connected client.
- Confirm secretary cannot find or message an unrelated client.
- Confirm secretary cannot approve/reject/quote/schedule/start/sign/notarize/grant/refuse from the UI or API.

## Commit Policy

- Commit automatically after each coherent ticket or file-change batch.
- Stage only files changed for the completed ticket or batch.
- Use a focused commit message that names the implemented ticket, such as `feat: implement B01 matchmaking schema`.
- Do not include unrelated dirty work in the commit.
