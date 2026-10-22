# Operator Provisioning Runbook

Use this runbook to create, adopt, or rotate platform operator accounts. Do not use public signup or app startup to create `admin`, `super_admin`, `warehouse`, `accounting`, or `sales` credentials.

## Commands

Provision or adopt one operator:

```bash
OPERATOR_PASSWORD=<secret> pnpm operator:provision --role super_admin --email someone@example.com
```

Provision configured local default operators:

```bash
DEV_ADMIN_PASSWORD=<secret> DEV_SUPER_ADMIN_PASSWORD=<secret> pnpm operator:provision
```

Rotate an existing operator password:

```bash
OPERATOR_PASSWORD=<new-secret> pnpm operator:rotate-password --email someone@example.com
```

`operator:provision` is idempotent. It preserves existing user IDs, adopts existing `admin@qlegal.local` / `superadmin@qlegal.local` rows, ensures the requested `platformRole`, creates a missing Better Auth credential account, and does not overwrite an existing password. Use `operator:rotate-password` when the password must change.

## Database Target Safety

Set `DATABASE_URL` from the correct target variable only:

| Branch | Required target |
| --- | --- |
| `mt/qlegal-schema-foundation` | `QLEGAL_MT_DATABASE_URL` |
| `mt/notario-schema-foundation` | `NOTARIO_MT_DATABASE_URL` |
| `mt/qlegal-notario-merged-backend` | `QLEGAL_MERGED_DATABASE_URL` |

Non-MT feature branches require explicit confirmation:

```bash
OPERATOR_PROVISIONING_TARGET_CONFIRMED=1
```

Never provision against `SOURCE_QLEGAL_DB_URL` or `SOURCE_NOTARIO_DB_URL`; source databases are read-only.

## Existing Accounts

Existing operator users are preserved. The provisioning command:

- finds existing users by email;
- keeps their current `id`;
- sets `emailVerified=true`, clears `deletedAt`, and applies the requested `platformRole`;
- keeps OAuth accounts and unrelated profile data intact;
- preserves existing credential passwords unless `operator:rotate-password` is used.

## Operational Notes

- `pnpm dev` is no longer the credential repair path for staging or production-like databases.
- Public user signup must never create platform operator roles.
- Operator sign-in uses `/login` and the shared Better Auth email/password route; authorization is based on `users.platformRole` after sign-in.
- Do not paste raw database URLs, passwords, or Supabase credentials in tickets, docs, or commit messages.
