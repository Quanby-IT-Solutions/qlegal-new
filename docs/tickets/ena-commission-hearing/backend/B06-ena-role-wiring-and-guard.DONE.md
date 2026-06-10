# B06 — Backend: `ena` role wiring + guard

**Layer:** backend
**Depends on:** B01

## Goal

Make a user with `platformRole = "ena"` resolve to `ctx.role === "ena"`, and provide a guard that
restricts hearing host endpoints to ENA only.

## Files to create / modify

- **Modify** `apps/backend/src/common/session/qlegal-session.types.ts` — add `"ena"` to the
  `QlegalRole` union.
- **Modify** `apps/backend/src/modules/v1/auth-profile/lib/effective-app-role.ts`
  - Add `"ena"` to `EffectiveAppRole`.
  - In `effectiveAppRole`, return `"ena"` when `platformRole === "ena"` (place the check alongside the
    other platform-role branches, before the enp/client profile checks).
  - Propagate through `qlegalRoleFromProfiles`.
- **Create** `apps/backend/src/modules/v1/commission-hearings/lib/assert-ena.ts`
  - `assertEnaRole(ctx)` → throws `ORPCError("FORBIDDEN")` unless `ctx.role === "ena"`.
  - **`ena` only** — generic `admin`/`super_admin` must NOT pass (per decision).

## Implementation notes

- Match the existing role-resolution pattern; don't break `admin`/`super_admin`/`sub_org_admin`/`enp`/
  `client` resolution.
- The guard helper lives under the commission-hearings module since it's specific to it.

## Acceptance criteria

- A user with `platform_role = "ena"` resolves to `ctx.role === "ena"`.
- `assertEnaRole` rejects every non-`ena` role, including `admin` and `super_admin`.
- Existing role behavior unchanged; `pnpm --filter backend typecheck` passes.

## Commit

`feat(commission-hearing): wire ena role and host guard [B06]`
