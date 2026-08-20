# App Performance: Realtime Updates, Navigation, And False MFA

> **For agentic workers:** Prefer **3 parallel lanes** in `agent-lanes.md` (one Cursor agent per lane). Inside a lane, still one ticket at a time. If a single agent is running, use the wave order in `order-of-execution.md`. After a ticket is verified, rename it to `*-DONE.md`.

**Goal:** Make deployed page clicks and live session/list updates feel immediate, and stop sending already-signed-in users to `/mfa` when MFA is off or already verified.

**Architecture:** Keep Socket.IO and TanStack Query. Stop treating every WS ping as “refetch the world,” stop treating `/profile/me` as a session check, and stop treating MFA status timeouts as “MFA required.” Side effects (DocOnChain invites, Supreme Court commission sync, TLPE `/sync`) leave the click/poll path.

**Tech stack:** Next.js App Router, NestJS/oRPC, TanStack Query, Socket.IO, Drizzle/Postgres, Docker nginx edge.

---

## Why this is slow in production (not only in `next dev`)

### Navigation (clicking another page)

Every authenticated click currently blocks on:

1. Next `proxy.ts` → `GET /email/mfa/status` (**uncached**, 3s timeout in production).
2. Site/admin/secretary layout → `get-session` (1.5s timeout, up to 3 retries).
3. Layout → MFA status **again** (up to 8s) + `GET /profile/me`.
4. `/profile/me` is not a read. It claims invites, may `ALTER TABLE`, may call the Supreme Court API, and re-selects profiles many times.
5. Almost no `loading.tsx`, so the previous page stays frozen until that waterfall finishes.
6. Then a large client tree hydrates and fetches again (conversations unread badge, profile, appointments list).

Those layout fetches share the default **5-connection** Postgres pool with 5–12s polls. When the pool waits, session/MFA time out and navigation feels stuck.

### Live changes

Socket.IO exists, but most handlers call `queryClient.invalidateQueries()` with **no key**. The UI waits for a full HTTP refetch. Lists still poll every 5–12s. Meeting signer polls hit DocOnChain (8s throttle). `appointment.list` force-syncs TLPE. If the socket stays on long-polling or a replica has no Redis adapter, the user only sees the poll interval.

### False MFA screen (even when MFA is off / already logged in)

This is **not** “MFA randomly turned on.” It is the proxy **failing closed to `/mfa`**.

In `apps/web/proxy-app-gates.ts`:

- Non-OK MFA status → `redirect("/mfa")`
- `mfaVerified !== true` → `redirect("/mfa")`
- **Any fetch error or timeout** → `redirect("/mfa")`

Product MFA **defaults off**. Backend `getStatus` already returns `{ enabled: false, mfaVerified: true }` when MFA is not required. The layout only redirects when `mfaVerified === false`. The **proxy disagrees**: unknown/slow/503 is treated as “must complete MFA.”

So under load (pool waiters, Nest lag, 3s proxy timeout):

1. User is logged in, MFA disabled or already verified this session.
2. They click Dashboard → Appointments (or any protected route).
3. Proxy MFA fetch times out or 5xx.
4. Browser lands on `/mfa` even though they do not need a challenge.

Client `navigateToMfa` already **fails open into the app** if status cannot be read. The proxy does the opposite. That mismatch is the bug.

**Correct closed state on infrastructure failure:** do not show an OTP challenge. Let the RSC layout through (it already requires an explicit `mfaVerified === false`). API guards stay authoritative. Optional: 503/retry — never a fake MFA page.

This is related to EDG-6 (fail-closed proxy) but EDG-6’s “deny” must not mean “send them to `/mfa`.” Deny unknown **privilege**, not invent a challenge.

---

## Fix waves

| Wave | Theme | Tickets |
|------|--------|---------|
| 1 | Stop false MFA + make status cheap | PERF-1 (BE), PERF-2 (FE) |
| 2 | Unblock clicks: slim session, no side effects on `/profile/me` | PERF-3, PERF-4 (BE), PERF-5, PERF-6 (FE) |
| 3 | Realtime: apply events, don’t refetch everything | PERF-7, PERF-8, PERF-9 (FE) |
| 4 | Cheap poll backends | PERF-10, PERF-11 (BE) |
| 5 | Extra hop: `/api` through Next | PERF-12 (FE/edge) |
| Optional | Multi-replica Socket.IO | PERF-13 (BE, optional) |

---

## Ticket set

Implementation tickets live in `docs/tickets/perf-realtime-and-navigation/`.

**Backend**

1. `backend/perf-1-cheap-mfa-status.md`
2. `backend/perf-3-slim-session-bootstrap.md`
3. `backend/perf-4-move-profile-side-effects-off-hot-path.md`
4. `backend/perf-10-cheap-meeting-signer-reads.md`
5. `backend/perf-11-stop-tlpe-force-on-appointment-list.md`
6. `backend/perf-13-optional-redis-socket-adapter.md` *(optional, only if replicas > 1)*

**Frontend**

1. `frontend/perf-2-proxy-mfa-no-false-challenge.md`
2. `frontend/perf-5-unblock-layout-navigation.md`
3. `frontend/perf-6-route-loading-skeletons.md`
4. `frontend/perf-7-scoped-realtime-cache.md`
5. `frontend/perf-8-websocket-reliability.md`
6. `frontend/perf-9-poll-only-when-disconnected.md`
7. `frontend/perf-12-edge-api-direct-to-nest.md`

---

## Execution rules

- **3 agents:** `agent-lanes.md` — Agent A (MFA+edge), Agent B (navigation), Agent C (live). Stay on the **current branch**; do not checkout. Do not commit in parallel.
- **1 agent:** `order-of-execution.md` wave list.
- One commit per ticket. Do not mix backend and frontend unless the ticket says so (PERF-1/2 are a pair but still two commits).
- Preserve unrelated worktree changes (currently `apps/web/public/pdf.worker.min.mjs`).
- Do not set `REDIS_URL` as a required production boot check. PERF-13 is optional.
- Do not weaken API authorization. MFA **challenge** is only when status explicitly says MFA is enabled and this session is unverified.

---

## Success metrics (manual + metrics)

- Clicking between Dashboard / Appointments / Messages / Settings shows a skeleton immediately; p95 layout wait should drop from multi-second to well under 1s on a warm deploy.
- Logged-in user with MFA off never lands on `/mfa` because Nest was slow.
- Signing/status/chat updates apply from WS (or a scoped refetch) without dumping the whole QueryClient.
- `qlegal_db_pool_waiting` does not climb during idle tab polling.
- Optional: with two backend replicas and Redis, WS events reach clients on the other replica.
