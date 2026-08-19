# Performance Realtime And Navigation — Order Of Execution

Read `plan.md` first (especially the false-MFA section). After a ticket is verified, rename `perf-N-...md` to `perf-N-...-DONE.md`.

## Three Cursor agents (preferred)

You can run **3 agents in parallel on the current branch** (no checkout). File ownership is exclusive per lane — see **`agent-lanes.md`**.

| Agent | Lane | Tickets (in order *inside* the lane) |
|-------|------|--------------------------------------|
| **A** | MFA + edge | PERF-1 → PERF-2 → PERF-12 (optional PERF-13) |
| **B** | Navigation | PERF-3 → PERF-4 → PERF-5 → PERF-6 |
| **C** | Live updates | PERF-10 → PERF-11 → PERF-7 → PERF-8 → PERF-9 |

Do **not** give two agents PERF-7/8/9 (same hooks/ws files) or PERF-3/4 (same profile service).

---

## Single-agent fallback (waves)

If only one agent is running, use this global order instead:

## Wave 1 — False MFA (do this first)

1. `backend/perf-1-cheap-mfa-status.md`
   - Status payload is explicit (`enabled` + `mfaVerified`). Endpoint stays cheap under load.
   - Commit: `fix: keep mfa status cheap and explicit`

2. `frontend/perf-2-proxy-mfa-no-false-challenge.md`
   - Proxy redirects to `/mfa` only when MFA is enabled and this session is unverified. Timeout/5xx must not show the OTP page.
   - Commit: `fix: stop proxy sending logged-in users to mfa on timeout`

## Wave 2 — Navigation

3. `backend/perf-3-slim-session-bootstrap.md`
   - Tiny bootstrap/session read for layouts (role, terms, module flags) without side effects.
   - Commit: `feat: add slim session bootstrap for navigation`

4. `backend/perf-4-move-profile-side-effects-off-hot-path.md`
   - `/profile/me` (or remaining full profile) no longer claims invites, ALTERs, or SC-syncs on GET.
   - Commit: `fix: remove side effects from profile me hot path`

5. `frontend/perf-5-unblock-layout-navigation.md`
   - Layouts use slim bootstrap; admin/secretary fetch in parallel; pages stop extra `/profile/me` on every click.
   - Commit: `fix: stop blocking page clicks on full profile me`

6. `frontend/perf-6-route-loading-skeletons.md`
   - Add `(site)` / admin / secretary `loading.tsx` so the next page paints immediately.
   - Commit: `feat: add route loading skeletons for authenticated shells`

## Wave 3 — Live UI

7. `frontend/perf-7-scoped-realtime-cache.md`
   - Replace bare `invalidateQueries()` with scoped keys or `setQueryData` from WS payloads.
   - Commit: `fix: scope realtime cache invalidation`

8. `frontend/perf-8-websocket-reliability.md`
   - Websocket-first transport, slash alignment, meeting-page socket lease, visible join failures.
   - Commit: `fix: make session websocket connect reliably`

9. `frontend/perf-9-poll-only-when-disconnected.md`
   - Stop 12s/5s background polls while the socket is connected.
   - Commit: `fix: poll lists only when websocket is down`

## Wave 4 — Poll backends

10. `backend/perf-10-cheap-meeting-signer-reads.md`
    - Meeting signer GET is DB-only; DocOnChain sync is not on the poll path.
    - Commit: `fix: keep meeting signer list off doconchain polls`

11. `backend/perf-11-stop-tlpe-force-on-appointment-list.md`
    - `appointment.list` does not `force` TLPE `/sync`.
    - Commit: `fix: stop forcing tlpe sync on appointment list`

## Wave 5 — Edge hop

12. `frontend/perf-12-edge-api-direct-to-nest.md`
    - Production nginx sends `/api` to Nest; Next is not in the API hot path.
    - Commit: `fix: proxy production api to nest at the edge`

## Optional (replicas > 1 only)

13. `backend/perf-13-optional-redis-socket-adapter.md`
    - Document/verify `REDIS_URL` for Socket.IO fan-out. Do not make Redis a boot requirement for single replica.
    - Commit: `docs: optional redis for multi replica websocket`

## Completion checklist

- [ ] Logged-in MFA-off user: kill/delay `/email/mfa/status` in DevTools → still **not** sent to `/mfa`.
- [ ] Dashboard → Appointments → Messages: skeleton appears immediately; no multi-second freeze.
- [ ] Two browsers in one meeting: signer/chat/status update without waiting for the 5s poll.
- [ ] Appointments list “Join meeting” appears from WS (or reconnect poll), not only after 12s.
- [ ] All tickets except PERF-13 renamed `-DONE` (PERF-13 only if ops wants multi-replica).
- [ ] `pnpm --filter @repo/contracts typecheck`
- [ ] `pnpm --filter @repo/backend typecheck` and targeted tests
- [ ] `pnpm --filter @repo/web typecheck` and `pnpm --filter @repo/web test -- proxy-app-gates`
