# Blue-Green Database Migration Guide

This guide is for anyone changing the database schema. Blue-green deployment
means that the old **blue** application and the new **green** application can
temporarily run against the same database. The database must support both
versions during that period.

## The rule

Use **expand → migrate → contract**:

1. **Expand:** add new tables, nullable columns, or compatible indexes. Keep
   the old schema intact.
2. **Migrate:** deploy code that supports both schema shapes, backfill data,
   and switch behavior using a feature flag or controlled cutover.
3. **Contract:** after blue is stopped and rollback is no longer needed, remove
   old columns, tables, indexes, or compatibility code in a later release.

Never combine a destructive schema change with the first deployment that uses
the new schema.

## Exact workflow

### 1. Create a branch and identify the target database

```bash
git switch -c db/<short-change-name>
git status --short
git branch --show-current
```

Before any database command, confirm whether the target is local, staging,
production, or an MT database. Use secret/environment injection; never paste a
database URL, password, or Supabase credential into Git, documentation, or chat.

For MT work, use the branch-to-database mapping in the repository's database
safety rules. If the branch/database pairing is unclear, stop and ask.

### 2. Edit the schema and application code

The shared Drizzle schema is:

```text
packages/db/src/schema.ts
```

Find the table before editing it:

```bash
rg -n "export const .* = (createTable|pgTable)|<columnName>|<tableName>" packages/db/src/schema.ts
```

Replace the placeholders with the real column or table name. Update the related
backend code and shared contracts in the same branch.

| Change | First migration | Later contract migration |
| --- | --- | --- |
| Add a table | Create the table; deploy code that can use it | None normally |
| Add a column | Add it nullable or with a safe default | Add `NOT NULL` after backfill, if required |
| Rename a column | Add replacement, dual-write, and backfill | Switch reads, then drop the old column |
| Remove a column | Remove application reads/writes first | Drop it after blue and rollback are retired |
| Change a type | Add a new column with the target type and backfill | Switch reads, then remove the old column |
| Add only a relation/type | No SQL change if the database shape is unchanged | None |

The table to change is the table represented by the schema export being edited.
Do not choose a table based only on an API route. Confirm the actual table name
in the generated SQL.

### 3. Generate the migration

From the repository root:

```bash
pnpm db:generate
```

Review the generated SQL:

```bash
git status --short
git diff -- packages/db/src/schema.ts packages/db/src/migrations
```

Stop if the SQL unexpectedly contains `DROP`, `RENAME`, a destructive type
change, a blocking table rewrite, or an unsafe index operation. Redesign it as
an expand/migrate/contract rollout. Do not blindly accept generated SQL.

### 4. Validate before sharing the migration

```bash
pnpm typecheck
pnpm test
git diff --check
```

Add tests for old rows, new rows, both blue and green code paths, and partially
backfilled rows when applicable.

### 5. Apply to staging

The deployment environment must provide `DATABASE_URL` from its secret store:

```bash
pnpm db:migrate
```

Use `pnpm db:generate` followed by `pnpm db:migrate` for staging and production.
Run the migration as one auditable migration job before green receives traffic;
do not let every backend container migrate on startup.

For disposable local development only:

```bash
pnpm db:push
```

Never use `pnpm db:push` for staging, production, or another shared database.

For MT schema work, use the guarded workflow required by the repository policy:

```bash
pnpm db:assert:schema-target
pnpm db:generate:tenant
# Review packages/db/src/migrations before applying anything.
pnpm db:migrate:tenant
```

If an MT guard command is unavailable, stop. Do not replace it with an
unguarded command or point `DATABASE_URL` at a source database.

### 6. Deploy in this order

1. Run and verify the migration job.
2. Deploy green with backward-compatible code.
3. Wait for green readiness/health checks.
4. Run smoke tests against the changed table and API path.
5. Shift traffic from blue to green.
6. Monitor application errors and database metrics.
7. Keep blue available for the rollback window.
8. Stop blue only after green is stable.

### 7. Contract in a later release

Only after blue is permanently retired and rollback is no longer required:

```bash
pnpm db:generate
git diff -- packages/db/src/migrations
pnpm db:migrate
```

Before removing a column or table, confirm that no application version, worker,
report, script, or rollback image still uses it.

## Rollback rules

- If green fails before the contract migration, route traffic back to blue.
- Do not automatically roll back the database when rolling back the app; an
  additive schema is normally compatible with both versions.
- Never automatically reverse a destructive migration.
- If a migration partially succeeds, stop and inspect migration state before
  taking action.
- Prefer a forward compatibility fix over deleting migration history.

## Pre-merge checklist

- [ ] Branch and database target are explicitly identified.
- [ ] The change follows expand/migrate/contract.
- [ ] Generated SQL was reviewed manually.
- [ ] No destructive operation is in the first deployment.
- [ ] Blue can run against the expanded schema.
- [ ] Green can run before the contract migration.
- [ ] Backfill is resumable and does not run during app startup.
- [ ] Staging migration and smoke tests passed.
- [ ] Production migration is a single job before traffic cutover.
- [ ] Cleanup is deferred until blue and rollback are retired.
