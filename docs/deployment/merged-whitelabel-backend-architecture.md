# Merged White-Label Backend Architecture

This backend serves two e-notarization white-label platforms from one NestJS process
and one merged PostgreSQL database:

- `qlegal`
- `notarioph`

The design is not "one shared app account with two skins." It is one shared backend
with platform-scoped app memberships and explicitly shared person-level capability
records.

## Mental Model

Use three identity layers:

| Layer | Main tables | Meaning | Shared across platforms? |
| --- | --- | --- | --- |
| Platform | `platforms` | White-label tenant registry, currently `qlegal` and `notarioph`. | Reference data only |
| Global person | `global_profiles`, `global_profile_accounts` | One real human identity, linked by Google provider account first and normalized email second. | Yes |
| Platform user | `users`, `sessions`, `accounts` | The person's membership and auth surface on one platform. | No, one row per platform |

A real user can therefore have:

- one `global_profiles` row;
- one `users` row for QLegal;
- one `users` row for NotarioPH;
- separate platform profile/workspace/business rows for each white label.

## Platform Resolution

The active platform is inferred per request in `packages/auth/src/platform-context.ts`.
Resolution order is:

1. explicit `x-qlegal-platform-id` header;
2. `Origin`;
3. `Referer`;
4. `X-Forwarded-Host` or `Host`;
5. short-lived `qlegal.platform_id` cookie;
6. fallback `qlegal`.

Host names containing `notario` resolve to `notarioph`; host names containing
`qlegal` resolve to `qlegal`.

The backend auth middleware in `apps/backend/src/config/auth.config.ts` resolves the
browser-visible auth origin from trusted request headers, chooses a Better Auth
instance for that origin, and runs Better Auth inside the resolved platform context.
This is why both public domains can proxy to the same backend process while OAuth
callbacks still return to the correct white-label host.

## Authentication Flow

Better Auth is configured in `packages/auth/src/config.ts` with Drizzle tables:

- `users`
- `sessions`
- `accounts`
- `verifications`

Those auth rows are tenant-aware:

- `users.platform_id`
- `sessions.platform_id`
- `accounts.platform_id`
- `users.global_profile_id`

The adapter wrapper in `packages/auth/src/tenant-auth-adapter.ts` scopes user email
lookups and account lookups by the current platform. This prevents an auth lookup on
NotarioPH from accidentally returning the QLegal platform user.

On user creation:

1. Better Auth resolves the active platform.
2. `ensureGlobalProfileForAuthUser` creates or reuses a global profile.
3. The new `users` row is stamped with `platform_id` and `global_profile_id`.
4. Google/provider accounts are linked into `global_profile_accounts`.

On session creation:

1. Better Auth resolves the active platform.
2. `ensurePlatformUserForAuthSession` checks whether the auth user belongs to that
   platform.
3. If the user signed in through an account that exists on the other platform, the
   backend creates or reuses the destination platform `users` row, attaches it to the
   same global profile, and copies provider/password account links into the
   destination platform-scoped `accounts` table.
4. The session is stamped with the destination `platform_id`.

This lets the same human sign in to both brands with the same Google account while
keeping platform app state separate.

## Session Context

For non-auth API routes, `SessionContextMiddleware` resolves a request context via
`SessionContextService`.

The context includes:

- `platformId`
- `userId`
- `sessionId`
- effective app role
- active workspace type (`personal` or `firm`)
- active sub-org id
- same-platform sub-org ids
- compliance audit access flag

`SessionContextService` rejects cross-platform sessions. If a cookie/session points
to a QLegal `users` row but the request platform resolves to `notarioph`, the request
gets no app session context and protected routes fail closed.

Workspace resolution in `apps/backend/src/common/session/resolve-user-workspace.ts`
also filters profile and sub-org rows by platform. Personal workspaces are created
on the active platform, not copied from the sibling platform.

## Shared Global Data

Only person-level state that is intentionally reusable lives at the global profile
level:

| Shared data | Main tables | Notes |
| --- | --- | --- |
| Identity/KYC capability | `global_profile_identity_statuses` | Can satisfy KYC checks for either platform through `users.global_profile_id`. |
| ENP capability | `global_profile_enp_statuses` | Active ENP capability can project into the current platform, but not copy foreign firm/workspace membership. |
| Person Qredit wallet | `global_profile_qredit_wallets`, `global_profile_qredit_ledger` | Person-level balance shared across QLegal and NotarioPH. Ledger records keep `source_platform_id`. |
| Provider account identity | `global_profile_accounts` | Provider identity links one real account to one global profile. Prefer this over email. |

`resolveGlobalCapabilities` reads identity and ENP capability through the active
platform user's `global_profile_id`.

`AuthProfileService.projectGlobalEnpCapability` uses global ENP state to ensure the
active platform has a local ENP profile and a local personal sub-org. It may copy
notarial profile/certificate details from a sibling ENP profile, but it creates a new
platform-local `sub_orgs` row and does not copy firm membership.

Qredit debit/credit paths resolve `users.global_profile_id` and mutate
`global_profile_qredit_wallets`. Platform/sub-org token inventories remain
platform-scoped.

## Platform-Owned Data

Business data belongs to one platform unless there is an explicit global-profile
table. Common platform-owned roots include:

| Area | Main platform-owned tables |
| --- | --- |
| Platform memberships | `users`, `sessions`, `accounts` |
| Profiles/workspaces | `client_profiles`, `enp_profiles`, `sub_orgs` |
| Documents/reviews | `document_review_requests`, child rows through the review request |
| Appointments/live sessions | `appointments`, child rows through appointment/session room parents |
| QuickSign | `quicksign_projects`, child rows through the project |
| Direct messages | `dm_conversations`, child messages through conversation |
| Platform token inventory | `platform_token_wallets`, `platform_token_supply_requests`, `platform_token_ledger` |
| External integration tokens | e.g. `doconchain_api_tokens` |

The usual rule is:

- root business rows carry `platform_id`;
- child rows are scoped by joining to their platform-owned parent;
- sub-org references must resolve to a same-platform `sub_orgs` row;
- file access must be proven through a same-platform parent record or same-platform
  sub-org path.

Do not infer access from a bare `user_id`, `sub_org_id`, document id, appointment id,
QuickSign id, or file id. Join to a platform-owned parent or add
`platform_id = ctx.platformId`.

## What Is Not Shared

These must stay isolated between QLegal and NotarioPH:

- uploaded documents and file access paths;
- document review requests and approvals;
- appointments, session rooms, LiveKit meetings, and notarial session data;
- QuickSign projects and signing queues;
- sub-orgs, firm membership, secretary membership, and active workspace;
- direct messages;
- platform/sub-org token warehouses;
- platform admin operations;
- DocOnChain platform/sub-org credentials unless a future explicit sharing table says
  otherwise.

Example: if a person is an active ENP globally, NotarioPH can project an ENP profile
for them. That does not allow the NotarioPH user to approve a QLegal document review,
join a QLegal appointment, or use a QLegal firm sub-org.

## Database Invariants

Keep these invariants true:

- One real provider identity maps to exactly one `global_profiles` row through
  `global_profile_accounts`.
- A platform has at most one active `users` row for a global profile.
- A platform has at most one active `users` row for a normalized email, unless an
  exception is deliberately documented.
- Provider account lookups are platform-scoped in `accounts`, while provider identity
  ownership is global in `global_profile_accounts`.
- A row with `platform_id` must be created from `ctx.platformId` or the resolved auth
  platform, not from user input.
- Child rows without `platform_id` must be read through a parent that has already been
  scoped to `ctx.platformId`.

Useful duplicate audits are documented in `AGENTS.md` and should be run before and
after merge/import work.

## Request Handling Checklist For AI Agents

When adding or reviewing backend code:

1. Identify whether the data is global person state or platform-owned business state.
2. For platform-owned creation, stamp `platform_id` from session/auth context.
3. For platform-owned reads or mutations, require `platform_id = ctx.platformId` or a
   same-platform parent join.
4. Never copy `sub_org_id`, firm membership, documents, appointments, or messages
   between platforms as part of global capability projection.
5. Use `global_profile_id` only for explicitly shared capabilities: identity/KYC, ENP
   capability, provider identity, and person Qredits.
6. Treat email as a fallback identity link. Prefer provider identity when linking a
   global person.
7. Keep auth/OAuth URLs same-origin for the browser platform and keep cookies
   host-only unless a product decision explicitly requires cross-subdomain cookies.
