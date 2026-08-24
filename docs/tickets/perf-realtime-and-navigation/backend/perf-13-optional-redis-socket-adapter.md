# PERF-13 Backend (Optional): Redis Socket.IO Adapter

**Agent lane:** A (`agent-lanes.md`) — optional last ticket. Skip unless replicas > 1.

**Optional.** Do this only when running **more than one** Nest replica. Single-replica compose/PM2 does not need Redis for correctness. Do **not** fail production boot if `REDIS_URL` is unset.

## Goal

Socket.IO rooms are process-local without `@socket.io/redis-adapter`. HTTP mutations handled on replica A never emit to clients connected to replica B, so live UI waits for polls. `SCALING.md` already describes the gate.

## Files

- Existing: `apps/backend/src/common/websocket/redis-io.adapter.ts`
- Existing: `apps/backend/src/bootstrap.ts` (already uses Redis adapter when `REDIS_URL` is set)
- Modify: `SCALING.md` and/or `docs/deployment/production-env-contract.md` to mark `REDIS_URL` as **required for replica count > 1**, optional otherwise
- Modify: `docker-compose.production.yml` comments only — do not add a hard `:?must be set` on `REDIS_URL`

## Steps

- [ ] Confirm current code path: trim `REDIS_URL` → `RedisIoAdapter`; else process-local `IoAdapter`. No behavior change required unless adapter connect errors crash boot — prefer log + local adapter over crash.
- [ ] Ops checklist: `REDIS_URL` set, Redis reachable from all Nest tasks, no sticky sessions required when adapter is on.
- [ ] Document how to verify: two backend ports, connect a client to each, emit from an HTTP handler on one, receive on the other.
- [ ] Optional compose profile for Redis if not already in `docker-compose.yml`.

## Verification

```bash
pnpm --filter @repo/backend typecheck
```

Manual (only if staging has two replicas): confirm `Using Redis-backed Socket.IO adapter` in logs; signing event reaches the other instance’s client.

## Out of scope

- Making Redis mandatory for single-node deploys.
- Rate-limit Redis migration (already documented in `SCALING.md`).

## Commit And Rename

```bash
git add SCALING.md docs/deployment/production-env-contract.md docker-compose.production.yml docker-compose.staging.yml
git commit -m "$(cat <<'EOF'
docs: optional redis for multi replica websocket

EOF
)"
```
