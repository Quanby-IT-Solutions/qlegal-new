# Local setup for Notario.PH by Qlegal signing

Follow this sequence on a fresh empty Postgres. `drizzle-kit migrate` fails on an empty database (QUA-544: non-commutative migrations, 6 conflicts across 4 migrations). Do not edit migration files. Do not merge `origin/dev`.

## Do not point tests at the working database

**Never set `SIGNING_REPLACE_TEST_DATABASE_URL`, or any other test database URL, to `qlegal_local`.** The concurrency specs drop and recreate their tables. Those specs stay skipped unless `SIGNING_REPLACE_TEST_DATABASE_URL` is a loopback database named `qlegal_qua522` and `DATABASE_URL` is that same database.

## Copy-paste sequence

```bash
git checkout qsign/qua-503
pnpm --filter @repo/contracts --filter @repo/qsign-contracts --filter @repo/signing --filter @repo/signing-ui build

psql -h 127.0.0.1 -U postgres -d postgres -c "CREATE DATABASE qlegal_local;"
export DATABASE_URL='postgres://postgres@127.0.0.1:5432/qlegal_local'
export DEV_ADMIN_PASSWORD='choose-a-local-admin-password'
pnpm --filter @repo/db exec drizzle-kit push --force   # not db:migrate (QUA-544)
pnpm --filter @repo/db seed

psql "$DATABASE_URL" -c "INSERT INTO platform_module_flags (id, appointments_enabled, notarize_enabled) VALUES ('singleton', true, true) ON CONFLICT (id) DO UPDATE SET appointments_enabled = true, notarize_enabled = true;"
psql "$DATABASE_URL" -c "UPDATE enp_profiles SET identity_status='verified', identity_verified_at=NOW(), hyperverge_dedupe_uid='local-enp-face', hyperverge_dedupe_enrolled_at=NOW() WHERE user_id='seed-user-enp-lawyer'; UPDATE client_profiles SET identity_status='verified', identity_verified_at=NOW(), hyperverge_dedupe_uid='local-principal-face', hyperverge_dedupe_enrolled_at=NOW() WHERE user_id='seed-user-principal-one'; UPDATE users SET kyc_bypass=true WHERE id IN ('seed-user-enp-lawyer','seed-user-principal-one');"

pnpm --filter @repo/db seed:qsign-local

cp apps/web/.env.example apps/web/.env
printf '\nNEXT_PUBLIC_SESSION_VPN_DETECTION_ENABLED=false\n' >> apps/web/.env

# Meeting only. `livekit-server --dev` listens on ws://127.0.0.1:7880
# and uses API key devkey / secret secret. Local only.
export NODE_ENV=development PORT=3080
export CORS_ORIGINS='http://localhost:3001'
export BETTER_AUTH_SECRET="$(openssl rand -base64 48)"
export BETTER_AUTH_URL='http://localhost:3001'
export BETTER_AUTH_TRUSTED_ORIGINS='http://localhost:3001'
export DOCUMENT_SIGNING_PROVIDER=qsign
export SIGNING_TRUST_ANCHORS_BUNDLE=quanby-signing-ca
# Local only. These skips are not for staging or production.
export SESSION_DEV_RELAX_IDENTITY=true SESSION_DEV_RELAX_CLIENT_HYPERVERGE=true SESSION_DEV_RELAX_LOCATION=true SESSION_DEV_RELAX_PROXIMITY=true
export SESSION_VPN_DETECTION_ENABLED=false
export SESSION_DEV_LIVENESS_BYPASS_EMAILS='lawyer@qlegal.local,principal1@qlegal.local'
export LIVEKIT_URL='ws://127.0.0.1:7880' LIVEKIT_API_KEY=devkey LIVEKIT_API_SECRET=secret
export BACKEND_PUBLIC_URL='http://127.0.0.1:3080'
export LOCAL_DISK_SIGNING_SECRET="$(openssl rand -base64 32)"
# Leave S3_* unset so Nest uses local disk. Optional override:
# export LOCAL_FILE_STORAGE_DIR=/absolute/path/to/storage

pnpm --filter @repo/backend dev
```

In another shell, with the same `DATABASE_URL` only if you need it there:

```bash
NODE_OPTIONS=--max-old-space-size=6144 pnpm --filter web dev
```

`NODE_OPTIONS` is optional. On a small machine Next's dev compile can run out of memory without it.

`GET http://127.0.0.1:3080/api/v1/health/live` is the liveness route.

## What each step is for

`pnpm --filter @repo/contracts --filter @repo/qsign-contracts --filter @repo/signing --filter @repo/signing-ui build` rebuilds workspace packages after checkout. A stale `packages/contracts/dist` breaks the web build because `completeQsignSignatureRequestFromSignerFlow` is missing from the published entry.

`DEV_ADMIN_PASSWORD` (at least 8 characters; the sequence uses `choose-a-local-admin-password`) has to be exported before the first `pnpm --filter @repo/db seed`. Seed exits 1 without it. Do not commit the value. `qlegal_local` is an approved local seed name. Seed refuses any host other than `localhost`, `127.0.0.1`, `::1`, or `postgres`.

Without the `platform_module_flags` row, `appointments_enabled` stays false and `/appointments` shows maintenance. The insert turns appointments and notarize on.

### Accounts

Seeded accounts have email MFA on. The code is not emailed. Nest prints it as `[dev-otp] purpose=login_mfa ... otp=######`. Signing step-up uses the same log line with its own `purpose`.

| Who       | Email                     | Password                                          |
| --------- | ------------------------- | ------------------------------------------------- |
| ENP       | `lawyer@qlegal.local`     | `ENP_PASSWORD` in `packages/db/src/seed.ts`       |
| Principal | `principal1@qlegal.local` | `PRINCIPAL_PASSWORD` in `packages/db/src/seed.ts` |
| Admin     | `admin@qlegal.local`      | the `DEV_ADMIN_PASSWORD` you exported             |

The ENP firm is `Reyes Notarial Office` (`seed-sub-org-enp-lawyer`). The ENP display name is Atty. Elena Reyes.

### Identity gates

The identity SQL marks the ENP and principal verified (`identity_status`, `identity_verified_at`, `hyperverge_dedupe_uid`, `hyperverge_dedupe_enrolled_at`) and sets `users.kyc_bypass`. Columns are `enp_profiles` / `client_profiles` for the identity fields and `users.kyc_bypass` for the bypass.

These environment variables are local-only. Do not set them in staging or production.

| Variable                                    | Local value                                   |
| ------------------------------------------- | --------------------------------------------- |
| `SESSION_DEV_RELAX_IDENTITY`                | `true`                                        |
| `SESSION_DEV_RELAX_CLIENT_HYPERVERGE`       | `true`                                        |
| `SESSION_DEV_RELAX_LOCATION`                | `true`                                        |
| `SESSION_DEV_RELAX_PROXIMITY`               | `true`                                        |
| `SESSION_VPN_DETECTION_ENABLED`             | `false`                                       |
| `SESSION_DEV_LIVENESS_BYPASS_EMAILS`        | `lawyer@qlegal.local,principal1@qlegal.local` |
| `NEXT_PUBLIC_SESSION_VPN_DETECTION_ENABLED` | `false` in `apps/web/.env`                    |

`SESSION_DEV_RELAX_IDENTITY` is read only when `NODE_ENV` is `development`. The liveness bypass list is the same.

`SESSION_DEV_RELAX_LOCATION=true` skips the lobby geocoder, including `verifyLocation`, only when `NODE_ENV` is exactly `development`. Production, test, staging, blank, and unset ignore the flag, so the location service is still called. No web flag is required. The sequence above sets both.

`seed:qsign-local` sets `users.terms_accepted_at` for `lawyer@qlegal.local` and `principal1@qlegal.local` with a JS `Date`, so the first login does not stop on `/platform-entry`. It also stores an approved commission certificate for `seed-user-enp-lawyer`, which is what the ENP shell checks before it shows **Commission certificate required**.

### Signing rows

`pnpm --filter @repo/db seed:qsign-local` replaces hand-written signing SQL. It refuses a non-local database and refuses `NODE_ENV=production`. It uses a JS `Date` for timestamps and leaves `quicksign_projects.plot_completed_at` null so placement still runs.

It creates the registry acts by calling `reserveEnbEntriesForPaidQuote`, the same function a paid quote uses. It does not insert `registry_acts` with its own SQL. It also stores a 1×1 PNG as the ENP ledger signature so the certificate can embed ink. That image is not a key.

It creates:

- an in-person appointment `a1111111-1111-4111-8111-111111111111` (`kind=quicksign`, `session_mode=in_person`) linked by `quicksign_projects.appointment_id`. Session location and presence routes require a UUID, so this id is a UUID.
- QuickSign project `local-qsign-project` (`signing_provider=qsign`, `pending_signatures`) for `lawyer@qlegal.local` and `principal1@qlegal.local`
- document review `local-qsign-review` (`status=approved`, `approved_path=quicksign`) and its file row
- meeting appointment `a2222222-2222-4222-8222-222222222222` (`kind=standard`, `session_mode=remote`) plus `meeting_signature_requests` for both appointments
- a one-page PDF on local disk at `apps/backend/.local-storage/qlegal-documents/seed-sub-org-enp-lawyer/local-qsign/deed.pdf`

Run it after `pnpm --filter @repo/db seed`. If you set `LOCAL_FILE_STORAGE_DIR`, export it before this script and before Nest so both use the same directory.

Open `/ien-session` as the ENP to place fields. The meeting screen for `a2222222-2222-4222-8222-222222222222` opens the same ceremony beside the video when `signing_provider` is `qsign`.

DocuSign and DocOnChain keep the existing pop-up. `document-actions.qsign-plot.test.tsx` covers that branch (`keeps the pop-up plotter for a legacy meeting document`). To see it in this database, set `quicksign_projects.signing_provider` to `doconchain` or `docusign` on a project you are not using for the qsign ceremony. Local disk stays the only local storage option.

### Local disk storage

Leave `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` unset. Nest then stores files on disk and `getSignedGetUrl` returns an HTTP URL, not `file://`.

| Variable                    | Local example             | What it is                                                                                                                                                                                                                               |
| --------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BACKEND_PUBLIC_URL`        | `http://127.0.0.1:3080`   | Origin the browser uses to call Nest. The disk adapter builds `{BACKEND_PUBLIC_URL}/api/v1/files/local-object?token=…`.                                                                                                                  |
| `LOCAL_DISK_SIGNING_SECRET` | `openssl rand -base64 32` | HMAC key for that token. Never log it. The dev-only default `dev-only-local-disk-signing-key` is used only when `NODE_ENV` is exactly `development` and this variable is unset. Test, production, staging, blank, and unset fail closed. |
| `LOCAL_FILE_STORAGE_DIR`    | unset                     | Optional disk root. Default is `apps/backend/.local-storage` when Nest is started from that package.                                                                                                                                     |

The route checks the HMAC with a constant-time compare, rejects a tampered or expired token, and refuses `..`, absolute paths, NUL bytes, and a symlink that leaves the storage root. The response sets the file content type and `Cache-Control: private, no-store`. S3 and other object storage are unchanged.

The web app on port 3001 is allowed by `CORS_ORIGINS`, so pdf.js can fetch the file from port 3080.

### ENP certificate

The ENP `.p12` and passphrase are collected in the ceremony and passed only to `completeSigning`. They are not environment variables and they are not stored. Generate the file outside the repo and do not commit it:

```bash
mkdir -p /tmp/qlegal-enp-cert
openssl req -x509 -newkey rsa:2048 \
  -keyout /tmp/qlegal-enp-cert/enp.key \
  -out /tmp/qlegal-enp-cert/enp.crt \
  -days 1 -nodes \
  -subj "/CN=Local ENP/O=Quanby Solutions, Inc."
openssl pkcs12 -export \
  -out /tmp/qlegal-enp-cert/enp.p12 \
  -inkey /tmp/qlegal-enp-cert/enp.key \
  -in /tmp/qlegal-enp-cert/enp.crt \
  -passout pass:choose-a-local-passphrase
```

In the ENP ceremony, choose that `.p12` and type the passphrase. The fields clear after the completion request.

### Backend variables Nest requires

`apps/backend/src/config/env.config.ts` refuses to boot when any of these is missing:

| Variable                      | Local example                                                                                        |
| ----------------------------- | ---------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                | `postgres://postgres@127.0.0.1:5432/qlegal_local`                                                    |
| `CORS_ORIGINS`                | `http://localhost:3001`                                                                              |
| `BETTER_AUTH_SECRET`          | output of `openssl rand -base64 48` (at least 32 characters; `@repo/auth` rejects placeholder words) |
| `BETTER_AUTH_TRUSTED_ORIGINS` | `http://localhost:3001`                                                                              |

Also set `PORT=3080`, `BETTER_AUTH_URL=http://localhost:3001`, `DOCUMENT_SIGNING_PROVIDER=qsign`, and `SIGNING_TRUST_ANCHORS_BUNDLE=quanby-signing-ca`. `NODE_ENV=development` keeps the dev identity skips available.

`LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` are only needed for the meeting room. Start `livekit-server --dev` first.

`QsignSigningService` injects `FilesService` as a value import. A type-only import is erased by the Nest SWC build.

### Web environment

`apps/web/.env.example` already sets:

```bash
NEXT_PUBLIC_APP_URL=http://localhost:3001
NEXT_PUBLIC_API_BASE_URL=http://localhost:3001/api
NEXT_PUBLIC_API_VERSION=v1
NEXT_PUBLIC_BRAND=qlegal
BACKEND_PROXY_ORIGIN=http://127.0.0.1:3080
```

The sequence appends `NEXT_PUBLIC_SESSION_VPN_DETECTION_ENABLED=false`.

`NEXT_PUBLIC_APP_URL` is required for `next build`. An unset value throws `Invalid URL` while rendering pages, including `/_not-found`. Page-data collection still needs `BETTER_AUTH_SECRET` and `BETTER_AUTH_TRUSTED_ORIGINS`.

The dev server listens on port 3001 and proxies `/api` to `BACKEND_PROXY_ORIGIN`.

## Signing once both processes are up

1. Sign in as `lawyer@qlegal.local` or `principal1@qlegal.local`. Read the password from `packages/db/src/seed.ts`. Read the login code from the Nest `[dev-otp]` line.
2. Open `/ien-session` for project `local-qsign-project`, or the meeting for `a2222222-2222-4222-8222-222222222222`.
3. The ceremony shows **I accept the terms of use of Notario.PH by Qlegal, operated by Quanby Solutions, Inc.** and assent version `notario-ph-by-qlegal-assent-v1`.
4. While another signer is still pending, the ENP sees **Waiting for signers** and cannot sign their fields.
5. The ENP uploads `/tmp/qlegal-enp-cert/enp.p12` and the passphrase only on **Complete signature**. A step-up prompt is labeled **Email code**. The code is the `[dev-otp]` line, not an email. The retry uses the same assent id.
6. DocuSign and DocOnChain documents still open the existing signing pop-up.
