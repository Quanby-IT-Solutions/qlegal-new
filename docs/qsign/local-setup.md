# Local setup for Notario.PH by Qlegal signing

Verified on commit `952e747` against an empty Postgres on `127.0.0.1`. `origin/dev` (`83ddfc0`) was not merged.

## Do not point tests at the working database

**Never set `SIGNING_REPLACE_TEST_DATABASE_URL`, or any other test database URL, to the working local database.** The concurrency specs drop and recreate their tables. Use a separate database, for example `qlegal_test`.

Those specs stay skipped unless `SIGNING_REPLACE_TEST_DATABASE_URL` is a loopback database named `qlegal_qua522` and `DATABASE_URL` is that same database. Do not use `qlegal_local` for that.

## Schema on an empty database

`drizzle-kit migrate` on an empty database fails for a pre-existing reason that is being ticketed separately. Use `drizzle-kit push` for local setup. Do not edit migration files to get a fresh database up.

Verified on this commit, and again with the migration folder from `origin/dev` (`83ddfc0`):

```text
Non-commutative migrations detected  Found 6 conflicts across 4 migrations
```

The four older migrations are:

- `20260503045149_harsh_pestilence` — `create_table appointment_document_types` on divergent branches
- `20260610092250_absurd_union_jack` — same `appointment_document_types` create
- `20260701142430_flimsy_iron_monger` — `add_column settlement_status` on `payment_intents` on divergent branches
- `20260822062352_next_black_bird` — `create_table enp_notarial_attestation_templates` on divergent branches

`origin/dev` does not contain `20261111030000_qsign_signing`. That later migration is not one of the four conflicts. The same six conflicts are reported there.

Bring a fresh local database to the schema with:

```bash
psql -h 127.0.0.1 -U postgres -d postgres -c "CREATE DATABASE qlegal_local;"
export DATABASE_URL='postgres://postgres@127.0.0.1:5432/qlegal_local'
pnpm --filter @repo/db exec drizzle-kit push --force
pnpm --filter @repo/db seed   # optional mock users
```

`qlegal_local` is an approved **local** seed name (`packages/db/scripts/assert-disposable-database.ts`). Seed still refuses any host other than `localhost`, `127.0.0.1`, `::1`, or `postgres`.

Seed also requires `DEV_ADMIN_PASSWORD` (at least 8 characters). Set it in the shell for the seed command. Do not commit it.

```bash
export DEV_ADMIN_PASSWORD='choose-a-local-admin-password'
pnpm --filter @repo/db seed
```

A successful seed prints a count of users, credential accounts, client profiles, and one ENP profile. `pnpm --filter @repo/db seed` runs `pnpm push` first, which is safe on this localhost URL.

### Firm, ENP, and signers from seed

Seed inserts these rows. The principal and ENP passwords are the fixtures already in `packages/db/src/seed.ts`.

| Who       | Email                     | Password             | Id                        |
| --------- | ------------------------- | -------------------- | ------------------------- |
| Admin     | `admin@qlegal.local`      | `DEV_ADMIN_PASSWORD` | `seed-user-admin`         |
| Principal | `principal1@qlegal.local` | `principal12345`     | `seed-user-principal-one` |
| Principal | `principal2@qlegal.local` | `principal12345`     | `seed-user-principal-two` |
| ENP       | `lawyer@qlegal.local`     | `lawyer12345`        | `seed-user-enp-lawyer`    |

The ENP firm is `Reyes Notarial Office` (`kind` `firm`, id `seed-sub-org-enp-lawyer`). The ENP display name is Atty. Elena Reyes.

### QuickSign document ready to sign

Seed does not create a signing project. After seed, this insert was applied on `qlegal_local` and the select returned one principal field and one notary field on a `qsign` project in `pending_signatures`:

```sql
INSERT INTO file_objects (
  id, sub_org_id, owner_user_id, bucket, s3_key, mime, size_bytes, sha256, purpose
) VALUES (
  'local-qsign-file',
  'seed-sub-org-enp-lawyer',
  'seed-user-enp-lawyer',
  'qlegal-documents',
  'local/qsign/deed.pdf',
  'application/pdf',
  0,
  'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  'qs_original'
);

INSERT INTO quicksign_projects (
  id, enp_user_id, document_file_object_id, title, status, signing_mode, signing_provider, plot_completed_at
) VALUES (
  'local-qsign-project',
  'seed-user-enp-lawyer',
  'local-qsign-file',
  'Local acknowledgment',
  'pending_signatures',
  'live',
  'qsign',
  NOW()
);

INSERT INTO quicksign_signers (id, project_id, first_name, last_name, email, role, sequence_order)
VALUES
  ('local-qsign-principal', 'local-qsign-project', 'Maria', 'Santos', 'principal1@qlegal.local', 'principal', 1),
  ('local-qsign-notary', 'local-qsign-project', 'Elena', 'Reyes', 'lawyer@qlegal.local', 'notary', 2);

INSERT INTO signing_document_fields (
  id, quicksign_project_id, quicksign_signer_id, role, type, page, x, y, width, height
) VALUES
  ('local-qsign-field-principal', 'local-qsign-project', 'local-qsign-principal', 'principal', 'signature', 1, 72, 140, 160, 40),
  ('local-qsign-field-notary', 'local-qsign-project', 'local-qsign-notary', 'notary', 'signature', 1, 72, 220, 160, 40);
```

Put a real PDF at the local storage key if you need `getSigningDocument` to return bytes. Nest logs the directory on boot (`File storage: local disk`). The row above is enough for the project, signers, and fields to exist.

A meeting document uses the same ceremony. On the meeting screen, **Sign Document** opens it beside the video when that document's `signing_provider` is `qsign`. DocuSign and DocOnChain keep the existing pop-up.

## ENP certificate

The ENP `.p12` and passphrase are collected in the ceremony and passed only to `completeSigning`. They are not environment variables, and they are not written to localStorage, sessionStorage, or the database. Generate the file outside the repo and do not commit it:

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

In the ENP ceremony, choose that `.p12` and type the passphrase. The fields clear after the completion request. `withEnpKeystore` holds the keystore only for that call.

This file is not the organization seal. Seal variables are listed below and stay optional.

## Backend environment

`apps/backend/src/config/env.config.ts` refuses to boot when any of these is missing. They have no default:

| Variable                      | Local example                                     | What it is                                                                                                                                                                          |
| ----------------------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                | `postgres://postgres@127.0.0.1:5432/qlegal_local` | Postgres for this app. Use `qlegal_local`, not a test database.                                                                                                                     |
| `CORS_ORIGINS`                | `http://localhost:3001`                           | Browser origins allowed to call Nest.                                                                                                                                               |
| `BETTER_AUTH_SECRET`          | output of `openssl rand -base64 48`               | Session secret. `@repo/auth` also requires at least 32 characters and rejects placeholder words (`secret`, `example`, `change`, and the rest of `AUTH_SECRET_PLACEHOLDER_MARKERS`). |
| `BETTER_AUTH_TRUSTED_ORIGINS` | `http://localhost:3001`                           | Origins Better Auth trusts.                                                                                                                                                         |

Set these as well for a local signing boot:

| Variable                       | Local example           | What it is                                                                                                                                                          |
| ------------------------------ | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                     | `development`           | Keeps the raw organization-seal p12 path available. Production refuses `SIGNING_SEAL_P12_BASE64`.                                                                   |
| `PORT`                         | `3080`                  | Nest listen port. The schema default is `3000`. The web example proxies to `3080`.                                                                                  |
| `BETTER_AUTH_URL`              | `http://localhost:3001` | Public origin for auth URLs. Read from the environment by `@repo/auth`. It is not a key in the Nest zod object.                                                     |
| `DOCUMENT_SIGNING_PROVIDER`    | `qsign`                 | Default vendor for new live signing. The schema default stays `doconchain` until QUA-506. A row can set `signing_provider` to `qsign` without changing the default. |
| `SIGNING_TRUST_ANCHORS_BUNDLE` | `quanby-signing-ca`     | Named bundle shipped with `@repo/signing`. The committed manifest has no certificates, so notarial acts stay refused until a real anchor is present.                |
| `SIGNING_TRUST_ANCHORS_PEM`    | a PEM you do not commit | Optional extra anchors merged after the bundle. One certificate is enough for `notarialAnchorsConfigured` to be true.                                               |

Optional organization seal. Leave them unset for the ceremony. The ceremony keystore is the uploaded `.p12`, not these values.

| Variable                             | What it is                                                               |
| ------------------------------------ | ------------------------------------------------------------------------ |
| `SIGNING_SEAL_P12_BASE64`            | Non-production seal, base64 PKCS#12. Refused when `NODE_ENV=production`. |
| `SIGNING_SEAL_PASSPHRASE`            | Passphrase for that seal.                                                |
| `SIGNING_SEAL_KEK`                   | AES-256 key-encryption key, base64, for the encrypted seal.              |
| `SIGNING_SEAL_CERTIFICATE_PEM`       | Certificate PEM for the encrypted seal.                                  |
| `SIGNING_SEAL_CHAIN_PEM`             | Optional intermediate PEMs.                                              |
| `SIGNING_SEAL_ENCRYPTED_PRIVATE_KEY` | AES-256-GCM wrapped PKCS#8, base64.                                      |

`REDIS_URL` can stay unset. The process logs that it is using in-process fallbacks.

Example shell, with the secret generated and not stored in the repo:

```bash
export NODE_ENV=development
export PORT=3080
export CORS_ORIGINS='http://localhost:3001'
export DATABASE_URL='postgres://postgres@127.0.0.1:5432/qlegal_local'
export BETTER_AUTH_SECRET="$(openssl rand -base64 48)"
export BETTER_AUTH_URL='http://localhost:3001'
export BETTER_AUTH_TRUSTED_ORIGINS='http://localhost:3001'
export DOCUMENT_SIGNING_PROVIDER=qsign
export SIGNING_TRUST_ANCHORS_BUNDLE=quanby-signing-ca
pnpm --filter @repo/backend dev
```

`GET http://127.0.0.1:3080/api/v1/health/live` is the liveness route.

`QsignSigningService` injects `FilesService`. That import has to be a value import. A type-only import is erased by the Nest SWC build, and boot stops with `UnknownDependenciesException` on `QsignSigningService`.

## Web environment

Copy `apps/web/.env.example` and set at least:

```bash
NEXT_PUBLIC_APP_URL=http://localhost:3001
NEXT_PUBLIC_API_BASE_URL=http://localhost:3001/api
NEXT_PUBLIC_API_VERSION=v1
NEXT_PUBLIC_BRAND=qlegal
BACKEND_PROXY_ORIGIN=http://127.0.0.1:3080
```

`NEXT_PUBLIC_APP_URL` is required for `next build`. `apps/web/env.ts` sets `skipValidation` when `npm_lifecycle_event` is `build` (and `lint`), so the zod default `http://localhost:3001` does not apply. `apps/web/app/layout.tsx` then runs `metadataBase: new URL(env.NEXT_PUBLIC_APP_URL)`. An unset value throws `Invalid URL` while rendering pages, including `/_not-found`.

`next dev` does run validation, so the default would fill `NEXT_PUBLIC_APP_URL`. Set it anyway so dev and build match.

`next build` compiles with `NEXT_PUBLIC_APP_URL` set, then collects page data. That step loads `@repo/auth`, which still requires `BETTER_AUTH_SECRET` and `BETTER_AUTH_TRUSTED_ORIGINS`. Use the same values as the backend. A missing secret fails while collecting `/accounting`, after the compile step has already succeeded.

Other `NEXT_PUBLIC_*` keys in `apps/web/env.ts` are optional or have defaults when validation runs: `NEXT_PUBLIC_BRAND` (`qlegal`), `NEXT_PUBLIC_API_BASE_URL` (`http://localhost:3001/api`), `NEXT_PUBLIC_API_VERSION` (`v1`), `NEXT_PUBLIC_SESSION_VPN_DETECTION_ENABLED` (`true`), `NEXT_PUBLIC_SESSION_GPS_MAX_ACCURACY_M` (`200`), `NEXT_PUBLIC_VISA_CTP_USE_SDK` (`true`). Maps, Sentry, analytics, and demo-video keys stay unset locally.

Start the web app with:

```bash
pnpm --filter web dev
```

The dev server listens on port 3001 and proxies `/api` to `BACKEND_PROXY_ORIGIN`.

## Signing once both processes are up

1. Sign in as `principal1@qlegal.local` / `principal12345` or `lawyer@qlegal.local` / `lawyer12345`.
2. Open the QuickSign project `local-qsign-project`, or a meeting document whose `signing_provider` is `qsign`.
3. The ceremony shows **I accept the terms of use of Notario.PH by Qlegal, operated by Quanby Solutions, Inc.** and assent version `notario-ph-by-qlegal-assent-v1`.
4. While another signer is still pending, the ENP sees **Waiting for signers** and cannot sign their fields.
5. The ENP uploads `/tmp/qlegal-enp-cert/enp.p12` and the passphrase only on **Complete signature**. A step-up prompt is labeled **Email code** and retries that same completion.
6. DocuSign and DocOnChain documents still open the existing signing pop-up.
