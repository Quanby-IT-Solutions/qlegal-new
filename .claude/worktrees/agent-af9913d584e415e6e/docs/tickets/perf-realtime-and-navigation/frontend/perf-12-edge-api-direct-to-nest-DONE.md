# PERF-12 Frontend/Edge: Send `/api` Straight To Nest

**Agent lane:** A (`agent-lanes.md`) — after PERF-1 and PERF-2.

## Goal

In Docker staging/production, browser `/api/*` goes `nginx /` → **Next.js rewrite** → Nest. That extra Node hop sits on every navigation fetch (session, MFA, bootstrap) and every poll. `/socket.io` already bypasses Next because Next long-polling returns 400. `/api` should match that pattern.

## Files

- Modify: `docker/nginx/staging-edge.conf`
- Modify: `apps/web/next.config.ts` comments only if production no longer relies on rewrites for `/api` (keep rewrites for **local** `pnpm dev` / `pnpm start` without nginx)
- Modify: `docker-compose.production.yml` / `docker-compose.staging.yml` comments if they describe the hop
- Do **not** change `NEXT_PUBLIC_API_BASE_URL` to a separate API host unless cookies/CORS are already same-site. Prefer same-origin `https://<app>/api` with nginx splitting.

## Steps

- [ ] Add `location /api/` (after the existing deny for metrics/docs/internal) `proxy_pass` to `qlegal_backend`, HTTP/1.1, standard forwarded headers. No buffering tricks required for REST; do not steal `/socket.io`.
- [ ] Keep auth-class `limit_req` on `/api/v1/auth|email-mfa|email-verification` but those locations must also `proxy_pass` **backend**, not `qlegal_web`. Today they go to Next.
- [ ] `location /` continues to Next for pages only.
- [ ] Leave Next `rewrites()` for local dev (browser → Next `:3001` → Nest). Production edge must not depend on them for `/api`.
- [ ] Confirm MFA/session cookies still attach (same host). No CORS change if still same-origin.
- [ ] Note in ticket: RSC server fetches should keep `INTERNAL_API_BASE_URL=http://backend:3100/api` (already in compose) so Next SSR does not loop through the public URL.

## Verification

On a compose stack (or nginx unit test if you have one):

```bash
# From the edge: API must not hit the web container
curl -sI http://127.0.0.1:3001/api/v1/health/ready
```

Expect Nest health, not a Next 404/HTML. Socket.IO still upgrades.

## Out of scope

- Redis (PERF-13).
- Changing cookie domain.

## Commit And Rename

```bash
git add docker/nginx/staging-edge.conf docker-compose.production.yml docker-compose.staging.yml apps/web/next.config.ts
git commit -m "$(cat <<'EOF'
fix: proxy production api to nest at the edge

EOF
)"
```
