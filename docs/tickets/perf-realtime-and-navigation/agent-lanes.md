# Three-agent lanes (no overlapping files)

Yes — three Cursor agents can run **at the same time on the current branch**. They must not `git checkout` / create branches. Isolation is **file ownership**, not git branches.

Tickets inside a lane stay **sequential**. Lanes are **parallel**.

Stay on whatever branch you already have (e.g. `f/notario.ph-latest`). Give each agent this file plus `plan.md` and only that lane’s ticket list.

```
current branch (one worktree)
  Agent A  MFA + edge     (email-mfa, proxy, nginx)
  Agent B  navigation     (auth-profile, layouts, loading.tsx)
  Agent C  live updates   (signers, list/TLPE, ws, hooks)
```

Three git branches are **optional** (only if you later use worktrees). Default: **do not change branches**.

---

## Agent A — MFA + edge

**Prompt stub:** “You own only Agent A in `docs/tickets/perf-realtime-and-navigation/agent-lanes.md`. Stay on the current git branch — do not checkout or create a branch. Do PERF-1, then PERF-2, then PERF-12. Do not edit files in the Do-not-touch list. Do not `git add -A` or commit unless I ask.”

| Order | Ticket |
|-------|--------|
| 1 | `backend/perf-1-cheap-mfa-status.md` |
| 2 | `frontend/perf-2-proxy-mfa-no-false-challenge.md` |
| 3 | `frontend/perf-12-edge-api-direct-to-nest.md` |
| Optional last | `backend/perf-13-optional-redis-socket-adapter.md` |

**Owns (edit only these)**

- `apps/backend/src/modules/v1/email-mfa/**`
- `packages/contracts/src/modules/v1/email-mfa/**`
- `apps/backend/src/common/session/session-context.middleware.ts` (only if PERF-1 needs a cheap MFA skip)
- `apps/web/proxy.ts` / `apps/web/proxy-app-gates.ts` / `apps/web/proxy-app-gates.test.ts`
- `apps/web/features/auth/server/load-email-mfa-status.ts`
- `docker/nginx/staging-edge.conf`
- `docker-compose.production.yml` / `docker-compose.staging.yml` (comments / `/api` routing notes only)
- `apps/web/next.config.ts` (comments only, per PERF-12)
- Optional: `SCALING.md`, `docs/deployment/production-env-contract.md` (PERF-13)

**Do not touch:** `app/**/layout.tsx`, `auth-profile/**`, `features/appointments/**`, `services/ws/**`, `meeting-signers.service.ts`

**Why isolated:** MFA proxy is the false `/mfa` bug. Nginx `/api` is unrelated to profile or WS cache.

---

## Agent B — Navigation / profile

**Prompt stub:** “You own only Agent B in `docs/tickets/perf-realtime-and-navigation/agent-lanes.md`. Stay on the current git branch — do not checkout or create a branch. Do PERF-3 → PERF-4 → PERF-5 → PERF-6. Do not `git add -A` or commit unless I ask.”

| Order | Ticket |
|-------|--------|
| 1 | `backend/perf-3-slim-session-bootstrap.md` |
| 2 | `backend/perf-4-move-profile-side-effects-off-hot-path.md` |
| 3 | `frontend/perf-5-unblock-layout-navigation.md` |
| 4 | `frontend/perf-6-route-loading-skeletons.md` |

**Owns**

- `packages/contracts/src/modules/v1/auth-profile/**`
- `apps/backend/src/modules/v1/auth-profile/**`
- `apps/web/features/dashboard/server/**`
- `apps/web/features/dashboard/api/dashboard.hooks.ts` (only if bootstrap `initialData` needs it)
- `apps/web/features/navigation/components/site-nav-server.tsx`
- `apps/web/app/(site)/layout.tsx`, `app/(admin)/layout.tsx`, `app/(secretary)/layout.tsx`, `app/(warehouse)/layout.tsx`
- Thin `app/(site)/**/page.tsx` that only exist to `await loadDashboardProfile()`
- **New files only:** `app/(site)/loading.tsx`, `app/(admin)/loading.tsx`, `app/(secretary)/loading.tsx` (and warehouse if needed)
- `apps/web/core/components/firm-theme-applier.tsx` only if PERF-5 says so

**Do not touch:** `proxy-app-gates.ts`, `email-mfa/**`, `invalidateQueries` call sites, `ws-client.ts`, `meeting-signers.service.ts`, `appointments.service.ts`, nginx

**Keep:** layout MFA redirect is `mfa?.mfaVerified === false` only (Agent A’s proxy is the timeout fix).

**Why isolated:** All `/profile/me` side effects and layout waterfalls live here. New `loading.tsx` files do not collide with Agent A/C.

---

## Agent C — Live updates (lists, meeting, WS)

**Prompt stub:** “You own only Agent C in `docs/tickets/perf-realtime-and-navigation/agent-lanes.md`. Stay on the current git branch — do not checkout or create a branch. Do PERF-10 → PERF-11 → PERF-7 → PERF-8 → PERF-9. Do not `git add -A` or commit unless I ask.”

Backend first so poll handlers get cheaper even before the UI stops polling.

| Order | Ticket |
|-------|--------|
| 1 | `backend/perf-10-cheap-meeting-signer-reads.md` |
| 2 | `backend/perf-11-stop-tlpe-force-on-appointment-list.md` |
| 3 | `frontend/perf-7-scoped-realtime-cache.md` |
| 4 | `frontend/perf-8-websocket-reliability.md` |
| 5 | `frontend/perf-9-poll-only-when-disconnected.md` |

**Owns**

- `apps/backend/src/modules/v1/sessions/meeting-signers.service.ts` (+ specs)
- `apps/backend/src/modules/v1/appointments/appointments.service.ts` (list / TLPE list-path only) + `apps/backend/src/services/tlpe/**` if the list path uses them
- `apps/web/services/ws/**`
- `apps/web/features/realtime/**`
- `apps/web/features/appointments/api/**`, `components/appointments-content.tsx`, `appointment-meeting-content.tsx`, `appointment-meeting-route-entry.tsx`, `meeting/**` poll/WS wiring
- `apps/web/features/messages/**` (invalidateQueries / context only — **not** `app/(site)/messages/page.tsx`)
- `apps/web/features/document-review/**` (same)
- Other `invalidateQueries()` production call sites listed in PERF-7 (`quicksign.hooks.ts`, `enp-commission-application.hooks.ts`, etc.)

**Do not touch:** `proxy-app-gates.ts`, `email-mfa/**`, `auth-profile/**`, `app/**/layout.tsx`, `app/**/page.tsx`, nginx

**Why 7→8→9 stay in one agent:** they all edit `ws-client.ts`, `appointments.hooks.ts`, and `meeting.hooks.ts`. Splitting those across agents **will** conflict.

---

## What not to parallelize

| Pair | Why |
|------|-----|
| PERF-1 then PERF-2 | Same MFA story; 2 uses 1’s `enabled` contract |
| PERF-3 then PERF-4 | Same `auth-profile.service.ts` |
| PERF-4 then PERF-5 | 5 consumes bootstrap + lighter `/profile/me` |
| PERF-7, PERF-8, PERF-9 | Shared `ws-client` + appointment hooks |
| Two agents on `packages/contracts/src/index.ts` | Don’t touch `index.ts` unless the ticket’s own module file is not already exported |

`v1.contract.ts` already wires `authProfile` and `emailMfa`. Prefer adding procedures **inside** those contract files so agents do not both edit `v1.contract.ts`.

---

## Git / Cursor setup (same branch)

Default: **one branch, one folder, three agents.** Do not switch branches.

1. Leave git on the branch you already use.
2. Start three agents in this workspace. Each gets only its lane prompt from above.
3. Each agent edits **only its Owns list**. If it needs a file outside that list, it stops.
4. **Do not commit in parallel.** Shared worktree + three `git commit`s will race. Either:
   - agents only write files and you commit when a ticket is done, or
   - you tell **one** agent at a time to commit its own files (`git add` those paths only).
5. Agents must not: `git checkout`, `git switch`, `git pull --rebase`, `git add -A`, `pnpm format:fix` at repo root, or edit `pnpm-lock.yaml`.
6. After all three finish, one typecheck/test pass on the combined diff.

Optional later: git worktrees + three branches. Not required and not the default.

---

## After all three finish

Re-run the checklist in `order-of-execution.md`. If ownership was respected, there should be no merge step — everything is already on the current branch.
