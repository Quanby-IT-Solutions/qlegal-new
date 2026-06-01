# BE-02 — DB schema: tamper-evident access log + exports

**Story:** S-02 · **Tags:** GF-16, GF-26
**Skill:** `drizzle-postgres` · **Agent:** `backend-developer`
**Depends on:** BE-01 · **Blocks:** BE-04, BE-06

## Goal
Add two append-only tables — `compliance_access_log` (hash-chained trail of every
access + export) and `compliance_exports` (export job records). Generalized naming
(`actorUserId` + `actorRole`, not `auditor*`). Mirror existing `createTable` style.

## Add to `packages/db/src/schema.ts` (after `auditEvents`, ~line 403)

```ts
// ============================================================================
// COMPLIANCE AUDIT — tamper-evident data-sharing access trail (GF-16, GF-26)
// Electronic Notarization Data Sharing Guidelines
// ============================================================================

/** Append-only, hash-chained. rowHash = sha256(prevHash || canonicalJson(core)). */
export const complianceAccessLog = createTable(
	"compliance_access_log",
	t => ({
		id: t.text("id").primaryKey().default(sql`gen_random_uuid()::text`),
		actorUserId: t.text("actor_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
		/** session role at access time: admin | sub_org_admin | client | none */
		actorRole: t.text("actor_role"),
		/** view_commission | view_enb | view_document | view_recording | list_query | export | verify_chain */
		action: t.text("action").notNull(),
		/** enp_profile | registry_act | file_object | enb | compliance_export */
		targetType: t.text("target_type"),
		targetId: t.text("target_id"),
		/** filters, ip, userAgent, exportId, format, etc. */
		context: t.jsonb("context"),
		prevHash: t.text("prev_hash"),
		rowHash: t.text("row_hash").notNull().unique(),
		occurredAt: t.timestamp("occurred_at").notNull().defaultNow(),
	}),
	t => [
		index("compliance_access_log_actor_idx").on(t.actorUserId),
		index("compliance_access_log_action_idx").on(t.action),
		index("compliance_access_log_occurred_at_idx").on(t.occurredAt),
	]
)

/** One row per export job (S-02). The export action is ALSO appended to the access log. */
export const complianceExports = createTable(
	"compliance_exports",
	t => ({
		id: t.text("id").primaryKey().default(sql`gen_random_uuid()::text`),
		actorUserId: t.text("actor_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
		/** commission_records | enb | notarized_documents | av_recordings */
		dataset: t.text("dataset").notNull(),
		format: t.text("format").notNull().$type<"csv" | "json">(),
		filter: t.jsonb("filter"),
		rowCount: t.integer("row_count").notNull().default(0),
		fileObjectId: t.text("file_object_id").references(() => fileObjects.id, { onDelete: "set null" }),
		/** sha256 of the export artifact bytes */
		exportSha256: t.text("export_sha256").notNull(),
		/** access-log head rowHash at export time (binds export to the trail) */
		chainHeadHash: t.text("chain_head_hash"),
		/** HMAC of the manifest (admissibility) */
		manifestSignature: t.text("manifest_signature"),
		manifest: t.jsonb("manifest"),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		index("compliance_exports_actor_idx").on(t.actorUserId),
		index("compliance_exports_dataset_idx").on(t.dataset),
	]
)
```

## file_objects purpose
Add `"compliance_export"` in BOTH places (they must stay in sync):
- `packages/db/src/schema.ts` purpose union (~line 231): `... | "appointment_attachment" | "compliance_export"`
- `apps/backend/src/modules/v1/files/file-buckets.ts` `QlegalFilePurpose` (~line 18) — add
  `| "compliance_export"`, and add it to the appropriate bucket in `BUCKET_PURPOSES`
  (likely `"qlegal-documents"`).

## Relations (optional, keep style)
If `users`/`fileObjects` have a Drizzle relations block, add
`complianceAccessLog` / `complianceExports` relations consistently.

## Migration
```bash
pnpm db:generate && pnpm db:migrate
```

## Acceptance criteria
- [ ] Both tables exported from `@repo/db/schema`; compile.
- [ ] `rowHash` unique + notNull; `prevHash` nullable (genesis).
- [ ] `compliance_export` purpose accepted by schema AND `file-buckets.ts`.
- [ ] Migration applies cleanly; visible in `pnpm db:studio`.
- [ ] No update/delete helpers (append-only by design).
