# Scaling correctness

Horizontal scale (more than one Nest backend process) requires shared state for
rate limits, Socket.IO fan-out, and cron single-runners.

## Redis gate

| Setting | Behavior |
|---------|----------|
| `REDIS_URL` unset | Process-local rate limits, default Socket.IO adapter, local cron locks (single replica only) |
| `REDIS_URL` set | Redis sliding-window rate limits, Redis Socket.IO adapter, Redis cron locks |

Local `pnpm dev` does **not** require Redis. Staging/production **must** set
`REDIS_URL` before running more than one backend replica.

Example:

```bash
REDIS_URL=redis://127.0.0.1:6379/0
```

Optional local Redis (Compose):

```bash
docker compose up -d redis
```

## What Redis enables

1. **Distributed rate limiting** — `SlidingWindowRateLimitService` uses a Redis
   sorted-set sliding window (`rl:*` keys). Without Redis, each replica has its
   own Map (effective limit ≈ N × configured).
2. **Socket.IO** — `@socket.io/redis-adapter` so `emit` reaches clients on any
   replica. Without Redis, rooms are process-local.
3. **Cron locks** — `DistributedLockService` (`lock:cron:*`) so only one replica
   runs settlement, refund sync, reapers, etc. per tick.

## Database pool vs replicas

| Variable | Default | Notes |
|----------|---------|-------|
| `DATABASE_POOL_MAX` | `5` | Max `pg` clients **per Nest process** |

Safe upper bound:

```text
replicas × DATABASE_POOL_MAX  ≤  Postgres max_connections − reserve
```

Reserve capacity for migrations, admin tools, and the ENB backup pool. Watch
`qlegal_db_pool_waiting` on `/api/v1/metrics`; sustained waiters mean the pool
is too small or replicas are too high.

Example for `max_connections=100`, reserve `20`, 4 backend replicas:

```text
DATABASE_POOL_MAX = floor((100 - 20) / 4) = 20
```

Prefer starting lower (5–10) and raising only if pool wait metrics climb under load.

## Resource limits and autoscaling

This app repo does not own AWS ASG/ECS task sizing (see turbo-infrastructure).
In Compose / host deploys, set explicit limits before multi-replica:

```yaml
# sketch — adjust to host capacity
deploy:
  resources:
    limits:
      cpus: "1.0"
      memory: 1024M
    reservations:
      cpus: "0.25"
      memory: 512M
```

Autoscaling checklist when replicas > 1:

- [ ] `REDIS_URL` required and healthy
- [ ] ALB/target group health check = `/api/v1/health/ready`
- [ ] Container liveness = `/api/v1/health/live`
- [ ] `DATABASE_POOL_MAX` sized for max replica count
- [ ] Sticky sessions **not** required when Redis Socket.IO adapter is active
- [ ] Abort alerts from `OBSERVABILITY.md` wired (error rate, p95, pool waiting)

## Validation

```bash
# Unit
pnpm --filter @repo/backend test -- sliding-window-rate-limit distributed-lock payment-intent-settlement.cron

# With Redis (two backends)
REDIS_URL=redis://127.0.0.1:6379/0 PORT=3200 pnpm --filter @repo/backend start &
REDIS_URL=redis://127.0.0.1:6379/0 PORT=3081 pnpm --filter @repo/backend start &
# Confirm only one cron owner logs settlement/refund work per hour
# Confirm rate limits are shared across ports
```
