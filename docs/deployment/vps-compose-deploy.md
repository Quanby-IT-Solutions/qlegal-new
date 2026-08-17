# VPS Deploy

The GitHub deploy workflows SSH into the VPS and call:

- `/root/deploy-staging.sh`
- `/root/deploy-prod.sh`

Keep those host scripts as thin wrappers around repo-owned scripts so deploy behavior is versioned and reviewable.

## PM2 Staging Wrapper

Use this for the current `stg-qlegal.quanbyai.com` Ubuntu worktree + PM2 deploy:

```bash
#!/usr/bin/env bash
set -euo pipefail

WORKTREE=/home/ubuntu/stg-qlegal.quanbyai.com/qlegal-new \
BRANCH=staging \
WEB_PROCESS=stg-qlegal-quanbyai-web \
API_PROCESS=stg-qlegal-quanbyai-api \
LOG_FILE=/var/log/stg-qlegal.quanbyai.com.log \
/home/ubuntu/stg-qlegal.quanbyai.com/qlegal-new/scripts/deploy/vps-pm2-deploy.sh
```

The PM2 script removes stale local artifacts before the deploy build:

```bash
rm -rf apps/web/.next apps/backend/dist .next .turbo .cache
```

It also runs Turbo with `--force`, so deploys do not restore stale `.next` output from Turbo cache:

```bash
pnpm turbo run build --filter=@repo/web --filter=@repo/backend --force
```

## Compose Staging Wrapper

```bash
#!/usr/bin/env bash
set -euo pipefail

cd /opt/qlegal-new
ENVIRONMENT=staging APP_DIR=/opt/qlegal-new GIT_REF=staging ./scripts/deploy/vps-compose-deploy.sh
```

## Compose Production Wrapper

```bash
#!/usr/bin/env bash
set -euo pipefail

cd /opt/qlegal-new
ENVIRONMENT=production APP_DIR=/opt/qlegal-new GIT_REF=production ./scripts/deploy/vps-compose-deploy.sh
```

## Why This Matters

Next.js build output is not reusable across deploys. If the VPS builds or runs from a long-lived working tree, stale `apps/web/.next`, `.turbo`, `.cache`, or `apps/backend/dist` can survive a redeploy and create confusing auth/session behavior.

The deploy scripts remove those folders before restarting processes or containers:

```bash
rm -rf apps/web/.next apps/backend/dist .next .turbo .cache
```

For Docker image deploys, prefer immutable `IMAGE_TAG` values such as the commit SHA. `latest` works, but it makes rollback/debugging harder because the tag can move.
