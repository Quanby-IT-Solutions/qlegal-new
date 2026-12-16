# Production / Staging Host `.env` Contract

`docker-compose.production.yml` and `docker-compose.staging.yml` never read the host's ambient
environment directly. `scripts/deploy/vps-compose-deploy.sh` runs
`docker compose --env-file .env -f <compose file> up`, so **every `${VAR}` referenced inside a
service's `environment:` block only reaches the container if it is also declared in the host
`.env` file at `APP_DIR` (`/opt/qlegal-new/.env`)** — a var missing from a service's `environment:`
list is never passed through, even if it happens to be set in the shell or in `.env`.

This doc is the enforcement side of that contract: it lists every variable the host `.env` must
provide, and CFG-7's cross-check test
(`apps/backend/src/config/production-env-contract.spec.ts`) fails the build if a variable the
backend schema requires in production is neither wired into the compose file nor listed here as an
accepted exception.

## 1. Compose-level substitutions (not app env vars)

Resolved by Docker Compose itself before the container ever starts — required for image pulls,
independent of anything `apps/backend`'s env schema validates.

- `ECR_REGISTRY` — e.g. `123456789012.dkr.ecr.ap-southeast-1.amazonaws.com`
- `ECR_REPOSITORY_WEB`, `ECR_REPOSITORY_BACKEND` — ECR repo names
- `IMAGE_TAG` — prefer an immutable tag (commit SHA) over `latest` for rollback/debugging

## 2. Schema-required in production

These fail `apps/backend/src/config/env.config.ts`'s fail-fast validation (`backend` **and**
`file-scan-worker`, since the worker imports the same schema even though it doesn't use every
field) whenever `NODE_ENV=production`. Missing any of these is a boot-time crash, not a silent
degradation.

- `DATABASE_URL`
- `CORS_ORIGINS`
- `BETTER_AUTH_SECRET`
- `BETTER_AUTH_TRUSTED_ORIGINS`
- `COMPLIANCE_EXPORT_SIGNING_KEY` — HMAC key for compliance export manifests
- `DATA_ENCRYPTION_KEY` — envelope-encryption key for stored integration secrets (base64/hex/raw
  32 bytes — see `apps/backend/src/common/security/envelope-encryption.ts`)
- `SC_NPN_LOOKUP_HASH_SECRET` — HMAC key (32+ characters) for the NPN/Roll pair hash in
  "Verify NPN with Supreme Court" audit rows (T-007)

`BETTER_AUTH_URL` is enforced the same way but by `packages/auth/src/config.ts`
(`assertProductionOAuthConfig`) rather than the zod schema — required, must be `https://`.

## 3. Compose-required (hard-fails at container start, not app boot)

- `FILE_SCAN_OPERATOR_EMAIL` — declared as `${FILE_SCAN_OPERATOR_EMAIL:?FILE_SCAN_OPERATOR_EMAIL must be set}`
  in `file-scan-worker`; Compose itself refuses to start the container if unset.

## 4. Operationally required, schema-optional

Not enforced by zod (so the app _boots_ without them), but production has no viable fallback —
without these, storage silently degrades to a local disk path inside an ephemeral container.

- `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET_NAME`,
  `S3_FORCE_PATH_STYLE` — object storage for documents, KYC images, session recordings, and the
  landing-page demo video. `LOCAL_FILE_STORAGE_DIR` (the schema's local-disk fallback) is a dev-only
  escape hatch and must never be relied on in production/staging.

## 5. Feature-flag / integration secrets (pass through only if the feature is live)

Everything else declared in a service's `environment:` block — `GOOGLE_CLIENT_ID`/`SECRET`, `APPLE_CLIENT_ID`/`SECRET` (Sign in with Apple; off unless both set. `APPLE_CLIENT_ID` = `com.quanbyit.qlegal`; `APPLE_CLIENT_SECRET` = ES256 JWT signed with the Sign in with Apple key, `iss` `CJFB43H22U`, `sub` `com.quanbyit.qlegal`, `aud` `https://appleid.apple.com`, max 6 months, rotate before expiry; never commit the key or JWT),
`GOOGLE_CALENDAR_REDIRECT_URI` (optional; defaults to `PUBLIC_APP_URL` plus
`/api/v1/integrations/google-calendar/callback`),
`GOOGLE_MAPS_API_KEY`, `NEXT_PUBLIC_GA_MEASUREMENT_ID`, `PROXYCHECK_API_KEY`, `DOCONCHAIN_*`,
`TLPE_*`, `HYPERVERGE_*`, `METRICS_SCRAPE_TOKEN` (EDG-2), `REDIS_URL`, `LMS_INTEGRATION_*`, etc. —
is optional at the schema level. Leave unset (or `:-` defaulted) to disable that integration; the
app degrades that one feature rather than refusing to boot.

Transactional email should use Resend in staging/production:

- `RESEND_API_KEY` — secret API key from Resend.
- `RESEND_FROM_EMAIL` — sender on a Resend-verified domain, for example
  `"Quanby Legal <noreply@quanbyit.com>"`.

When `RESEND_API_KEY` is set, the backend chooses the Resend adapter before SMTP. If it is unset,
the backend falls back to `EMAIL_*` SMTP settings or the console adapter.

`NEXT_PUBLIC_GA_MEASUREMENT_ID` must be the GA4 web stream measurement ID, for example
`G-XQEGCRZNQ2`. If the web image is built outside the VPS compose flow, pass the same variable to
that image build as well as to the runtime container; public Next.js values can be baked into the
client bundle during build.

Sentry error reporting + tracing (all schema-optional; unset DSN disables the SDK entirely):

- `SENTRY_DSN` — backend + file-scan-worker DSN (runtime, `qlegal-backend` project).
- `SENTRY_ENVIRONMENT` — `staging` or `production`; compose defaults match the file.
- `SENTRY_TRACES_SAMPLE_RATE` — tracing fraction, compose-defaulted to `0.1`.
- `NEXT_PUBLIC_SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_ENVIRONMENT` — **build-time** for the web image
  (baked into the bundle like `NEXT_PUBLIC_GA_MEASUREMENT_ID`); the compose entries are
  documentation of what the image was built with.
- `SENTRY_AUTH_TOKEN` — **build-time only**, never a runtime container var. On the PM2 staging
  host, export it in the deploy script's environment; for Docker image builds, pass it as a
  BuildKit secret (`--secret id=sentry_auth_token,env=SENTRY_AUTH_TOKEN`), together with
  `--build-arg SENTRY_RELEASE=$(git rev-parse HEAD)` and `SENTRY_ORG`. Without it, builds succeed
  and source-map upload is skipped.

## Keeping this contract honest

Whenever a new variable becomes required in production (a new non-optional zod field, or a new
`.refine(() => NODE_ENV !== "production" ...)` gate) in `apps/backend/src/config/env.config.ts`:

1. Add it to `docker-compose.production.yml` **and** `docker-compose.staging.yml` (both set
   `NODE_ENV=production`), on every service that imports the schema.
2. Add it to section 2 (or the relevant section) above.
3. Add it to the fixture in `apps/backend/src/config/production-env-contract.spec.ts` so the
   cross-check test actually exercises it.

Cloud-side secret storage/rotation for this `.env` file (e.g. moving it into SSM Parameter Store
proper instead of a host file) is tracked separately and out of scope here.
