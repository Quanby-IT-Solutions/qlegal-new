# Local setup for Notario.PH by Qlegal signing

Follow this sequence on a fresh empty local Postgres from `notario-qsign`. `drizzle-kit migrate` fails on an empty database (QUA-544: non-commutative migrations, 6 conflicts across 4 migrations). Do not edit migration files. Apply the schema with `drizzle-kit push`, not migrate.

## Do not point tests at the working database

**Never set `SIGNING_REPLACE_TEST_DATABASE_URL`, or any other test database URL, to `qlegal_local`.** The concurrency specs drop and recreate their tables. Those specs stay skipped unless `SIGNING_REPLACE_TEST_DATABASE_URL` is a loopback database named `qlegal_qua522` and `DATABASE_URL` is that same database. `turbo run test` and `turbo run test:cov` pass that URL, `DATABASE_URL`, and the other Postgres test URL variables through to the task.

The T-012 single-plot spec (`apps/backend/src/modules/v1/sessions/lib/qsign-ien-single-plot.postgres.spec.ts`) stays skipped unless `T012_TEST_DATABASE_URL` is set. It must be a loopback URL to a dedicated, disposable database whose name ends in `_test`, with its search_path on the `t012_spec` schema. The spec refuses `q-legal-new` and `qlegal_local`, creates and drops every table inside `t012_spec`, and checks that the app's database client is on that database and schema before any test runs. `turbo run test` and `turbo run test:cov` pass `T012_TEST_DATABASE_URL` through as well.

```bash
psql -h 127.0.0.1 -U postgres -d postgres -c "CREATE DATABASE qlegal_t012_test;"
T012_TEST_DATABASE_URL='postgres://postgres@127.0.0.1:5432/qlegal_t012_test?options=-c%20search_path%3Dt012_spec' \
  pnpm --filter @repo/backend exec node scripts/run-jest.cjs src/modules/v1/sessions/lib/qsign-ien-single-plot.postgres.spec.ts
psql -h 127.0.0.1 -U postgres -d postgres -c "DROP DATABASE qlegal_t012_test;"
```

## Copy-paste sequence

```bash
git fetch origin
git checkout notario-qsign && git pull --ff-only
pnpm --filter @repo/contracts --filter @repo/qsign-contracts --filter @repo/signing --filter @repo/signing-ui build

# Local only. Drops the working database if it already exists, then creates it empty.
psql -h 127.0.0.1 -U postgres -d postgres -c "DROP DATABASE IF EXISTS qlegal_local WITH (FORCE);"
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

# Meeting only. Install LiveKit server 1.10.1, then start it. See "LiveKit" below.
# `livekit-server --dev` listens on ws://127.0.0.1:7880
# and uses API key devkey / secret secret. Local only.
# Do not export NODE_ENV here. A shell-wide NODE_ENV=development breaks
# `next build` prerender of /_global-error. The backend command below sets it.
export PORT=3080
export CORS_ORIGINS='http://localhost:3001'
export BETTER_AUTH_SECRET="$(openssl rand -base64 48)"
export BETTER_AUTH_URL='http://localhost:3001'
export BETTER_AUTH_TRUSTED_ORIGINS='http://localhost:3001'
export DOCUMENT_SIGNING_PROVIDER=qsign
export SIGNING_TRUST_ANCHORS_BUNDLE=quanby-signing-ca
# Local CA outside the repo. SIGNING_TRUST_ANCHORS_PEM is the PEM text, not a path.
mkdir -p /tmp/qlegal-enp-cert
openssl req -x509 -newkey rsa:2048 -sha256 -days 30 -nodes \
  -keyout /tmp/qlegal-enp-cert/ca.key \
  -out /tmp/qlegal-enp-cert/ca.crt \
  -subj "/CN=Local Quanby Signing CA/O=Quanby Solutions, Inc./C=PH" \
  -addext "basicConstraints=critical,CA:TRUE" \
  -addext "keyUsage=critical,keyCertSign,cRLSign"
openssl req -newkey rsa:2048 -nodes \
  -keyout /tmp/qlegal-enp-cert/enp.key \
  -out /tmp/qlegal-enp-cert/enp.csr \
  -subj "/CN=Local ENP/O=Quanby Solutions, Inc./C=PH"
openssl x509 -req -in /tmp/qlegal-enp-cert/enp.csr \
  -CA /tmp/qlegal-enp-cert/ca.crt -CAkey /tmp/qlegal-enp-cert/ca.key \
  -CAcreateserial -days 1 -sha256 \
  -out /tmp/qlegal-enp-cert/enp.crt \
  -extfile <(printf '%s\n' "basicConstraints=CA:FALSE" "keyUsage=critical,digitalSignature,nonRepudiation")
openssl pkcs12 -export \
  -out /tmp/qlegal-enp-cert/enp.p12 \
  -inkey /tmp/qlegal-enp-cert/enp.key \
  -in /tmp/qlegal-enp-cert/enp.crt \
  -certfile /tmp/qlegal-enp-cert/ca.crt \
  -passout pass:choose-a-local-passphrase
export SIGNING_TRUST_ANCHORS_PEM="$(cat /tmp/qlegal-enp-cert/ca.crt)"
# Local only. These skips are not for staging or production.
export SESSION_DEV_RELAX_IDENTITY=true SESSION_DEV_RELAX_CLIENT_HYPERVERGE=true SESSION_DEV_RELAX_LOCATION=true SESSION_DEV_RELAX_PROXIMITY=true
export SESSION_VPN_DETECTION_ENABLED=false
export SESSION_DEV_LIVENESS_BYPASS_EMAILS='lawyer@qlegal.local,principal1@qlegal.local'
export LIVEKIT_URL='ws://127.0.0.1:7880' LIVEKIT_API_KEY=devkey LIVEKIT_API_SECRET=secret
export BACKEND_PUBLIC_URL='http://127.0.0.1:3080'
export LOCAL_DISK_SIGNING_SECRET="$(openssl rand -base64 32)"
# Leave S3_* unset so Nest uses local disk. Optional override:
# export LOCAL_FILE_STORAGE_DIR=/absolute/path/to/storage

NODE_ENV=development pnpm --filter @repo/backend dev
```

In another shell, with the same `DATABASE_URL` only if you need it there:

```bash
# QUA-549. Copies gitignored pdf.js 5.4.296 into apps/web/public.
# `pnpm --filter web dev` also runs this from predev. Starting `next dev`
# without it leaves the plot page on "Loading document…".
pnpm --filter web sync:signing-pdf-worker
NODE_OPTIONS=--max-old-space-size=6144 pnpm --filter web dev
```

`NODE_OPTIONS` is optional for `pnpm --filter web dev`. On a small machine Next's dev compile can run out of memory without it.

### Plot page stays on "Loading document…" (QUA-549)

The plotter uses pdf.js 5.4.296 from `@repo/signing-ui`, not the app's pdf.js 6.x. Webpack cannot wrap that build (`Object.defineProperty called on non-object`), so `apps/web/lib/pdfjs-dist-browser.mjs` loads `/pdfjs-5.4.296.min.mjs` with `webpackIgnore`, and the worker is `/pdf.worker-5.4.296.min.mjs`. Both files are gitignored. `apps/web/scripts/sync-signing-ui-pdf-worker.mjs` copies them from signing-ui's `pdfjs-dist@5.4.296` into `apps/web/public/`.

`pnpm --filter web dev` and `pnpm --filter web build` run that script from `predev` and `prebuild`. A checkout that starts `next dev` directly, or a `public/` directory that never ran the script, has no module for the browser to import, and the plot page stays on "Loading document…". The alias in `apps/web/next.config.ts` (`Pdfjs5296BrowserBuild`) is already on `notario-qsign` (commit `3dc28c1`, still present at `20aef89`). Run `pnpm --filter web sync:signing-pdf-worker` and restart the dev server. The script exits 1 if signing-ui's pdf.js is not exactly 5.4.296. Use the webpack dev script (`pnpm --filter web dev`), not `dev:turbopack`: the alias is a webpack plugin.

`apps/web`'s `build` script runs `node --max-old-space-size=6144 ./node_modules/next/dist/bin/next build --webpack`. That flag is on the Next process itself, so it overrides `NODE_OPTIONS` for the build. Raising `NODE_OPTIONS` does not raise the web build heap. Leave the script at 6144.

`GET http://127.0.0.1:3080/api/v1/health/live` is the liveness route.

## QSign remote provider

`DOCUMENT_SIGNING_PROVIDER=qsign-remote` stamps new quicksign projects and meeting signature requests as `qsign`, the same row value as `qsign`. Boot requires `QSIGN_API_BASE_URL` (an https URL) and the client certificate, client key, and CA, each as PEM text or the matching `_FILE` path (`QSIGN_API_CLIENT_CERT_PEM` / `QSIGN_API_CLIENT_CERT_PEM_FILE`, `QSIGN_API_CLIENT_KEY_PEM` / `QSIGN_API_CLIENT_KEY_PEM_FILE`, `QSIGN_API_CA_PEM` / `QSIGN_API_CA_PEM_FILE`). The in-process `SIGNING_SEAL_*`, `SIGNING_CA_*`, and `SIGNING_ENP_CUSTODY_KEK` variables stay optional so the process can roll back to `qsign`. This switch does not call QSign API.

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

The same seed fills the notarial certificate fields the server requires before an ENP can notarize: roll number and roll date, NPN and commission expiry, PTR number, place, and date, IBP number, date, and chapter (`Makati Chapter`), MCLE status `practicing` with number, period, and date, business address, commission area, and ULAS compliance `N/A`. `pnpm --filter @repo/db seed` writes the same fields on a fresh database.

### Signing rows

`pnpm --filter @repo/db seed:qsign-local` replaces hand-written signing SQL. It refuses a non-local database and refuses `NODE_ENV=production`. It uses a JS `Date` for timestamps and leaves `quicksign_projects.plot_completed_at` null so placement still runs.

It creates the registry acts by calling `reserveEnbEntriesForPaidQuote`, the same function a paid quote uses. It does not insert `registry_acts` with its own SQL. It also stores a 1×1 PNG as the ENP ledger signature so the certificate can embed ink. That image is not a key.

It creates:

- an in-person appointment `a1111111-1111-4111-8111-111111111111` (`kind=quicksign`, `session_mode=in_person`) linked by `quicksign_projects.appointment_id`. Session location and presence routes require a UUID, so this id is a UUID.
- QuickSign project `local-qsign-project` (`signing_provider=qsign`, `pending_signatures`) for `lawyer@qlegal.local` and `principal1@qlegal.local`
- document review `local-qsign-review` (`status=approved`, `approved_path=quicksign`) and its file row
- meeting appointment `a2222222-2222-4222-8222-222222222222` (`kind=standard`, `session_mode=remote`) plus `meeting_signature_requests` for both appointments. Its `workspace_sub_org_id` is `seed-sub-org-principal-one`, the principal's personal workspace. The ENP firm (`seed-sub-org-enp-lawyer`) is not a workspace the principal can use, and joining the meeting with that firm id returns 403 from `assertSameFirmOrIndependent`.
- a three-page PDF, generated with pdf-lib when the seed runs, at `apps/backend/.local-storage/qlegal-documents/seed-sub-org-enp-lawyer/local-qsign/deed.pdf`. The bytes are not committed.

Run it after `pnpm --filter @repo/db seed`. If you set `LOCAL_FILE_STORAGE_DIR`, export it before this script and before Nest so both use the same directory.

Open `/ien-session` as the ENP to place fields. The meeting screen for `a2222222-2222-4222-8222-222222222222` opens the same ceremony beside the video when `signing_provider` is `qsign`.

DocuSign and DocOnChain keep the existing pop-up. `document-actions.qsign-plot.test.tsx` covers that branch (`keeps the pop-up plotter for a legacy meeting document`). To see it in this database, set `quicksign_projects.signing_provider` to `doconchain` or `docusign` on a project you are not using for the qsign ceremony. Local disk stays the only local storage option.

### Local disk storage

Leave `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` unset. Nest then stores files on disk and `getSignedGetUrl` returns an HTTP URL, not `file://`.

| Variable                    | Local example             | What it is                                                                                                                                                                                                                                                                                                           |
| --------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BACKEND_PUBLIC_URL`        | `http://127.0.0.1:3080`   | Origin the browser uses to call Nest. The disk adapter builds `{BACKEND_PUBLIC_URL}/api/v1/files/local-object?token=…`.                                                                                                                                                                                              |
| `LOCAL_DISK_SIGNING_SECRET` | `openssl rand -base64 32` | HMAC key for that token. Never log it. The dev-only default `dev-only-local-disk-signing-key` is used only when the raw `process.env.NODE_ENV` is exactly `development` and this variable is unset. The parsed env default of `development` does not count. Test, production, staging, blank, and unset fail closed. |
| `LOCAL_FILE_STORAGE_DIR`    | unset                     | Optional disk root. Default is `apps/backend/.local-storage` when Nest is started from that package.                                                                                                                                                                                                                 |

The route checks the HMAC with a constant-time compare, rejects a tampered or expired token, and refuses `..`, absolute paths, NUL bytes, and a symlink that leaves the storage root. The response sets the file content type and `Cache-Control: private, no-store`. S3 and other object storage are unchanged.

The web app on port 3001 is allowed by `CORS_ORIGINS`, so pdf.js can fetch the file from port 3080.

### ENP certificate

Managed custody is the default: the backend issues the ENP's certificate from the Quanby Signing CA on first completion and keeps the private key only as AES-256-GCM ciphertext in `enp_signing_certificates` (`EnpCustodyService`). The ceremony collects nothing. Configure the backend with the CA material from `ca:init` — PEM text, not paths:

```bash
# One-time: pnpm -F @repo/signing ca:init with SIGNING_CA_KEY_PASSPHRASE and
# SIGNING_CA_CRL_URL set, keys/certs written outside the repo. Then:
export SIGNING_CA_ROOT_CERT_PEM="$(cat <ca out dir>/root.pem)"
export SIGNING_CA_ISSUING_CERT_PEM="$(cat <ca out dir>/issuing.pem)"
export SIGNING_CA_ISSUING_KEY_PEM="$(cat <ca key dir>/issuing.key.pem)"
export SIGNING_CA_KEY_PASSPHRASE='<the ca:init passphrase>'
export SIGNING_ENP_CUSTODY_KEK="$(openssl rand -base64 32)"
export SIGNING_TRUST_ANCHORS_PEM="$(cat <ca out dir>/root.pem <ca out dir>/issuing.pem)"
```

All five custody values must be present or completion falls back to requiring `p12Base64`/`passphrase` on the request (BYO certificate; API-only — the ceremony UI no longer collects them). The custody chain must verify against the trust anchors, so the CA certificates above also go into `SIGNING_TRUST_ANCHORS_PEM`. Losing `SIGNING_ENP_CUSTODY_KEK` strands the stored rows; delete them and new certificates are issued on next use.

For the BYO path: a self-signed leaf does not chain. `assertUsableForSigning` requires a validity window and, when the keyUsage extension is present, `digitalSignature` or `nonRepudiation`. It does not check extended key usage. The shipped `quanby-signing-ca` bundle has no certificates, so the trust anchor has to be supplied as `SIGNING_TRUST_ANCHORS_PEM`: the PEM text of one or more `-----BEGIN CERTIFICATE-----` blocks, not a filesystem path.

```bash
mkdir -p /tmp/qlegal-enp-cert
openssl req -x509 -newkey rsa:2048 -sha256 -days 30 -nodes \
  -keyout /tmp/qlegal-enp-cert/ca.key \
  -out /tmp/qlegal-enp-cert/ca.crt \
  -subj "/CN=Local Quanby Signing CA/O=Quanby Solutions, Inc./C=PH" \
  -addext "basicConstraints=critical,CA:TRUE" \
  -addext "keyUsage=critical,keyCertSign,cRLSign"
openssl req -newkey rsa:2048 -nodes \
  -keyout /tmp/qlegal-enp-cert/enp.key \
  -out /tmp/qlegal-enp-cert/enp.csr \
  -subj "/CN=Local ENP/O=Quanby Solutions, Inc./C=PH"
openssl x509 -req -in /tmp/qlegal-enp-cert/enp.csr \
  -CA /tmp/qlegal-enp-cert/ca.crt -CAkey /tmp/qlegal-enp-cert/ca.key \
  -CAcreateserial -days 1 -sha256 \
  -out /tmp/qlegal-enp-cert/enp.crt \
  -extfile <(printf '%s\n' "basicConstraints=CA:FALSE" "keyUsage=critical,digitalSignature,nonRepudiation")
openssl pkcs12 -export \
  -out /tmp/qlegal-enp-cert/enp.p12 \
  -inkey /tmp/qlegal-enp-cert/enp.key \
  -in /tmp/qlegal-enp-cert/enp.crt \
  -certfile /tmp/qlegal-enp-cert/ca.crt \
  -passout pass:choose-a-local-passphrase
export SIGNING_TRUST_ANCHORS_PEM="$(cat /tmp/qlegal-enp-cert/ca.crt)"
```

Keep `/tmp/qlegal-enp-cert` outside the repo. Do not commit the CA, the key, the certificate, or the `.p12`. Restart Nest after exporting `SIGNING_TRUST_ANCHORS_PEM` so the process reads the PEM. `NODE_ENV=development` stays on that command only.

In the ENP ceremony, choose that `.p12` and type the passphrase. The fields clear after the completion request.

### Backend variables Nest requires

`apps/backend/src/config/env.config.ts` refuses to boot when any of these is missing:

| Variable                      | Local example                                                                                        |
| ----------------------------- | ---------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                | `postgres://postgres@127.0.0.1:5432/qlegal_local`                                                    |
| `CORS_ORIGINS`                | `http://localhost:3001`                                                                              |
| `BETTER_AUTH_SECRET`          | output of `openssl rand -base64 48` (at least 32 characters; `@repo/auth` rejects placeholder words) |
| `BETTER_AUTH_TRUSTED_ORIGINS` | `http://localhost:3001`                                                                              |

Also set `PORT=3080`, `BETTER_AUTH_URL=http://localhost:3001`, `DOCUMENT_SIGNING_PROVIDER=qsign`, and `SIGNING_TRUST_ANCHORS_BUNDLE=quanby-signing-ca`. `SIGNING_TRUST_ANCHORS_PEM` is the local CA PEM text from the certificate section. Put `NODE_ENV=development` on the backend command only. That is what keeps the dev identity skips available, and it is the only value that allows the local-disk signing secret to default.

`LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` are only needed for the meeting room.

The web client is `livekit-client` 2.18.9. It opens `LIVEKIT_URL` (`ws://127.0.0.1:7880`) and, when the socket fails, checks `http://127.0.0.1:7880/rtc/v1/validate`. A LiveKit server older than 1.9.11 answers that path with 404 (`v1 RTC path not found`). Do not use 1.9.10: that release added the path and then panics. Pin 1.10.1. `curl -sSL https://get.livekit.io | bash` installs whatever GitHub marks latest, so use the release archive:

```bash
curl -sSL "https://github.com/livekit/livekit/releases/download/v1.10.1/livekit_1.10.1_linux_amd64.tar.gz" \
  | sudo tar -xzf - -C /usr/local/bin livekit-server
livekit-server --dev
```

On arm64, use `livekit_1.10.1_linux_arm64.tar.gz` in that same URL. `--dev` listens on `ws://127.0.0.1:7880` with API key `devkey` and secret `secret`, which is what the export above sets. Start this before Nest.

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
5. **Plot signature** opens for a qsign project with no DocOnChain project id. Place a field with the plotter's own controls, then **Done**.
6. Local only. Login MFA sets `sessions.mfa_verified_at`, which skips the ceremony step-up. Clear it for the ENP after you are signed in, then continue in the same browser:

```sql
UPDATE sessions SET mfa_verified_at = NULL WHERE user_id = 'seed-user-enp-lawyer';
```

7. With managed custody configured (the `SIGNING_CA_*` + `SIGNING_ENP_CUSTODY_KEK` block below) the ENP uploads nothing: **Complete signature** issues a custodied certificate from the Quanby Signing CA on first use and signs with it. Without custody the request must carry a `.p12` and passphrase (the ceremony UI no longer collects them, so configure custody). A step-up prompt is labeled **Email code**. The code is the `[dev-otp]` line, not an email. The retry uses the same assent id. Completion seals the package when the certificate chains and the ENP profile has a ledger signature image. A missing ledger image returns `422` with code `NOTARY_SIGNATURE_MISSING` before a PDF is composed. The sealed file is the existing download at `/api/v1/quicksign/<project id>/notarized-pdf?download=1`.

Nest reads `apps/backend/.env` when that file exists (`load-backend-env`), including during Jest. Keep signing material and `DATABASE_URL` on the backend command, or in that gitignored file while you are running the app, and remove the file before `pnpm test` or a push. A leftover `SIGNING_TRUST_ANCHORS_PEM` makes `signing-host.spec.ts` fail (`notarialAnchorsConfigured` expected false). `apps/web` `pnpm dev` can spawn Nest via `scripts/ensure-backend-dev.ts` when nothing is already listening on port 3080; that child inherits the web process environment and still loads `apps/backend/.env`. Set `WEB_DEV_AUTOSTART_BACKEND=false` and start the backend yourself when you want the env limited to one command. Do not export `NODE_ENV` for the whole shell. 8. DocuSign and DocOnChain documents still open the existing signing pop-up.
