import { Pool, type PoolClient } from "pg"

import {
	assertSchemaTargetDatabaseConnection,
	type SchemaTargetEnvironment,
} from "./assert-schema-target-database.ts"

const STAGE_SCHEMA = "notario_stage"
const TARGET_SCHEMA = "public"
const NOTARIO_PLATFORM_ID = "notarioph"
const QLEGAL_PLATFORM_ID = "qlegal"
const REMAP_PREFIX = "notarioph__"
const PLATFORM_FOREIGN_KEY_TABLES = [
	"accounts",
	"onboarding_partners",
	"doconchain_api_tokens",
	"hyperverge_transactions",
	"dm_conversations",
] as const

interface MergeEnvironment extends SchemaTargetEnvironment {
	stageSchema?: string
}

interface ColumnInfo {
	column: string
	dataType: string
	udtName: string
	udtSchema: string
}

interface ConflictSummary {
	primaryKeyConflicts: Array<{ table: string; columns: string[]; count: number }>
	uniqueConflicts: Array<{ table: string; constraint: string; columns: string[]; count: number }>
}

interface PartialUniqueConflict {
	table: string
	index: string
	scope: "public-stage" | "stage"
	count: number
}

export function buildTenantScopedHardeningSql(): string[] {
	return [
		`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "users_email_key"`,
		`CREATE UNIQUE INDEX IF NOT EXISTS "users_platform_email_uidx" ON "users" ("platform_id", lower("email"))`,
		`ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "platform_id" text`,
		`UPDATE "accounts" a
SET "platform_id" = u."platform_id"
FROM "users" u
WHERE a."user_id" = u."id" AND a."platform_id" IS NULL`,
		`ALTER TABLE "accounts" DROP CONSTRAINT IF EXISTS "accounts_pkey"`,
		`ALTER TABLE "accounts" ADD CONSTRAINT "accounts_pkey" PRIMARY KEY ("platform_id", "provider_id", "account_id")`,
		`CREATE INDEX IF NOT EXISTS "accounts_platform_id_idx" ON "accounts" ("platform_id")`,
		`ALTER TABLE "enp_profiles" DROP CONSTRAINT IF EXISTS "enp_profiles_certificate_id_key"`,
		`CREATE UNIQUE INDEX IF NOT EXISTS "enp_profiles_platform_certificate_id_uidx"
ON "enp_profiles" ("platform_id", "certificate_id")
WHERE "certificate_id" IS NOT NULL`,
		`ALTER TABLE "dm_conversations" ADD COLUMN IF NOT EXISTS "platform_id" text`,
		`UPDATE "dm_conversations" d
SET "platform_id" = u."platform_id"
FROM "users" u
WHERE d."low_user_id" = u."id" AND d."platform_id" IS NULL`,
		`ALTER TABLE "dm_conversations" DROP CONSTRAINT IF EXISTS "dm_conversations_conv_key_key"`,
		`CREATE UNIQUE INDEX IF NOT EXISTS "dm_conversations_platform_conv_key_uidx" ON "dm_conversations" ("platform_id", "conv_key")`,
		`ALTER TABLE "hyperverge_transactions" ADD COLUMN IF NOT EXISTS "platform_id" text`,
		`UPDATE "hyperverge_transactions" h
SET "platform_id" = u."platform_id"
FROM "users" u
WHERE h."user_id" = u."id" AND h."platform_id" IS NULL`,
		`ALTER TABLE "hyperverge_transactions" DROP CONSTRAINT IF EXISTS "hyperverge_transactions_hv_transaction_id_key"`,
		`CREATE UNIQUE INDEX IF NOT EXISTS "hyperverge_transactions_platform_hv_transaction_uidx"
ON "hyperverge_transactions" ("platform_id", "hv_transaction_id")
WHERE "hv_transaction_id" IS NOT NULL`,
		`ALTER TABLE "onboarding_partners" ADD COLUMN IF NOT EXISTS "platform_id" text`,
		`DROP INDEX IF EXISTS "onboarding_partners_slug_unique"`,
		`DROP INDEX IF EXISTS "onboarding_partners_join_token_unique"`,
		`CREATE UNIQUE INDEX IF NOT EXISTS "onboarding_partners_platform_slug_uidx"
ON "onboarding_partners" ("platform_id", "slug")`,
		`CREATE UNIQUE INDEX IF NOT EXISTS "onboarding_partners_platform_join_token_uidx"
ON "onboarding_partners" ("platform_id", "join_token")`,
		`ALTER TABLE "doconchain_api_tokens" ADD COLUMN IF NOT EXISTS "platform_id" text`,
		`DROP INDEX IF EXISTS "doconchain_api_tokens_email_client_fp_uidx"`,
		`CREATE UNIQUE INDEX IF NOT EXISTS "doconchain_api_tokens_platform_email_client_fp_uidx"
ON "doconchain_api_tokens" ("platform_id", "email", "client_key_fingerprint")`,
		`DROP INDEX IF EXISTS "client_token_ledger_appt_user_type_uidx"`,
		`CREATE UNIQUE INDEX IF NOT EXISTS "client_token_ledger_appt_user_type_uidx"
ON "client_token_ledger" ("appointment_id", "user_id", "entry_type")
WHERE "appointment_id" IS NOT NULL
AND "entry_type" IN ('session_fee', 'session_liveness', 'session_documents', 'session_livekit', 'session_kyc')`,
	]
}

function buildPlatformForeignKeySql(schema: string): string[] {
	return PLATFORM_FOREIGN_KEY_TABLES.map(
		table => `DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1
		FROM pg_constraint
		WHERE conname = '${table}_platform_id_platforms_id_fk'
		AND conrelid = '${schema}.${table}'::regclass
	) THEN
		ALTER TABLE ${quoteIdentifier(schema)}.${quoteIdentifier(table)}
		ADD CONSTRAINT ${quoteIdentifier(`${table}_platform_id_platforms_id_fk`)}
		FOREIGN KEY ("platform_id")
		REFERENCES ${quoteIdentifier(schema)}."platforms"("id")
		ON DELETE RESTRICT;
	END IF;
END $$`
	)
}

function quoteIdentifier(identifier: string): string {
	return `"${identifier.replaceAll('"', '""')}"`
}

async function assertStageSchemaExists(client: PoolClient, stageSchema: string): Promise<void> {
	const result = await client.query<{ exists: boolean }>(
		"select exists(select 1 from pg_namespace where nspname = $1) as exists",
		[stageSchema]
	)
	if (!result.rows[0]?.exists) {
		throw new Error(`Staging schema "${stageSchema}" does not exist`)
	}
}

async function applyHardening(client: PoolClient, stageSchema: string): Promise<void> {
	for (const statement of buildTenantScopedHardeningSql()) {
		await client.query(statement)
	}
	for (const statement of buildPlatformForeignKeySql(TARGET_SCHEMA)) {
		await client.query(statement)
	}

	const stageStatements = buildTenantScopedHardeningSql().map(statement =>
		statement.replaceAll('"', "__QUOTE__")
			.replace(
				/^DROP INDEX IF EXISTS __QUOTE__(.+?)__QUOTE__/,
				`DROP INDEX IF EXISTS ${quoteIdentifier(stageSchema)}.__QUOTE__$1__QUOTE__`
			)
			.replaceAll(/\bALTER TABLE __QUOTE__/g, `ALTER TABLE ${quoteIdentifier(stageSchema)}.__QUOTE__`)
			.replaceAll(/\bUPDATE __QUOTE__/g, `UPDATE ${quoteIdentifier(stageSchema)}.__QUOTE__`)
			.replaceAll(/\bFROM __QUOTE__/g, `FROM ${quoteIdentifier(stageSchema)}.__QUOTE__`)
			.replaceAll(/\bON __QUOTE__/g, `ON ${quoteIdentifier(stageSchema)}.__QUOTE__`)
			.replaceAll("__QUOTE__", '"')
	)

	for (const statement of stageStatements) {
		await client.query(statement)
	}
}

async function seedNotarioPlatform(client: PoolClient): Promise<void> {
	await client.query(
		`INSERT INTO "platforms" ("id", "slug", "name", "brand_name", "status")
VALUES ($1, $1, 'Notario.ph', 'Notario.ph', 'active')
ON CONFLICT ("id") DO UPDATE SET
	"slug" = EXCLUDED."slug",
	"name" = EXCLUDED."name",
	"brand_name" = EXCLUDED."brand_name",
	"status" = EXCLUDED."status",
	"updated_at" = now()`,
		[NOTARIO_PLATFORM_ID]
	)
}

async function normalizeTenantRows(client: PoolClient, stageSchema: string): Promise<void> {
	await client.query(`UPDATE "platform_token_wallets" SET "id" = $1 WHERE "platform_id" = $2`, [
		QLEGAL_PLATFORM_ID,
		QLEGAL_PLATFORM_ID,
	])
	await client.query(`UPDATE "platform_module_flags" SET "id" = $1 WHERE "platform_id" = $1`, [
		QLEGAL_PLATFORM_ID,
	])
	await client.query(
		`UPDATE ${quoteIdentifier(stageSchema)}."platform_module_flags" SET "id" = $1, "platform_id" = $1`,
		[NOTARIO_PLATFORM_ID]
	)
	await client.query(
		`UPDATE ${quoteIdentifier(stageSchema)}."platform_token_wallets" SET "id" = $1, "platform_id" = $1`,
		[NOTARIO_PLATFORM_ID]
	)
	await client.query(
		`UPDATE ${quoteIdentifier(stageSchema)}."accounts" SET "platform_id" = $1 WHERE "platform_id" IS NULL`,
		[NOTARIO_PLATFORM_ID]
	)
	await client.query(
		`UPDATE ${quoteIdentifier(stageSchema)}."dm_conversations" SET "platform_id" = $1 WHERE "platform_id" IS NULL`,
		[NOTARIO_PLATFORM_ID]
	)
	await client.query(
		`UPDATE ${quoteIdentifier(stageSchema)}."hyperverge_transactions" SET "platform_id" = $1 WHERE "platform_id" IS NULL`,
		[NOTARIO_PLATFORM_ID]
	)
	await client.query(`UPDATE "onboarding_partners" SET "platform_id" = $1 WHERE "platform_id" IS NULL`, [
		QLEGAL_PLATFORM_ID,
	])
	await client.query(
		`UPDATE ${quoteIdentifier(stageSchema)}."onboarding_partners" SET "platform_id" = $1 WHERE "platform_id" IS NULL`,
		[NOTARIO_PLATFORM_ID]
	)
	await client.query(`UPDATE "doconchain_api_tokens" SET "platform_id" = $1 WHERE "platform_id" IS NULL`, [
		QLEGAL_PLATFORM_ID,
	])
	await client.query(
		`UPDATE ${quoteIdentifier(stageSchema)}."doconchain_api_tokens" SET "platform_id" = $1 WHERE "platform_id" IS NULL`,
		[NOTARIO_PLATFORM_ID]
	)
}

async function getSingleColumnPrimaryKeys(
	client: PoolClient,
	stageSchema: string
): Promise<Array<{ table: string; column: string; dataType: string }>> {
	const result = await client.query<{ table: string; column: string; data_type: string }>(
		`select tc.table_name as table, kcu.column_name as column, c.data_type
from information_schema.table_constraints tc
join information_schema.key_column_usage kcu
	on kcu.constraint_schema = tc.constraint_schema
	and kcu.constraint_name = tc.constraint_name
	and kcu.table_schema = tc.table_schema
	and kcu.table_name = tc.table_name
join information_schema.columns c
	on c.table_schema = tc.table_schema
	and c.table_name = tc.table_name
	and c.column_name = kcu.column_name
where tc.table_schema = $1 and tc.constraint_type = 'PRIMARY KEY'
and (
	select count(*)
	from information_schema.key_column_usage kcu2
	where kcu2.constraint_schema = tc.constraint_schema
	and kcu2.constraint_name = tc.constraint_name
) = 1
order by tc.table_name`,
		[stageSchema]
	)

	return result.rows.map(row => ({
		table: row.table,
		column: row.column,
		dataType: row.data_type,
	}))
}

async function getStageForeignKeysReferencing(
	client: PoolClient,
	stageSchema: string,
	parentTable: string
): Promise<Array<{ childTable: string; childColumn: string }>> {
	const result = await client.query<{ child_table: string; child_column: string }>(
		`select child.relname as child_table, child_col.attname as child_column
from pg_constraint con
join pg_class parent on parent.oid = con.confrelid
join pg_namespace parent_ns on parent_ns.oid = parent.relnamespace
join pg_class child on child.oid = con.conrelid
join pg_namespace child_ns on child_ns.oid = child.relnamespace
join unnest(con.conkey) with ordinality as child_key(attnum, ord) on true
join unnest(con.confkey) with ordinality as parent_key(attnum, ord) on parent_key.ord = child_key.ord
join pg_attribute child_col on child_col.attrelid = child.oid and child_col.attnum = child_key.attnum
where con.contype = 'f'
and parent_ns.nspname = $1
and child_ns.nspname = $1
and parent.relname = $2
and array_length(con.conkey, 1) = 1
order by child.relname, child_col.attname`,
		[stageSchema, parentTable]
	)

	return result.rows.map(row => ({ childTable: row.child_table, childColumn: row.child_column }))
}

async function remapStagePrimaryKeys(
	client: PoolClient,
	stageSchema: string
): Promise<Array<{ table: string; count: number }>> {
	const remapped: Array<{ table: string; count: number }> = []
	const primaryKeys = await getSingleColumnPrimaryKeys(client, stageSchema)

	await client.query("set local session_replication_role = replica")

	for (const primaryKey of primaryKeys) {
		if (primaryKey.table === "platforms" || primaryKey.table === "warehouse_token_wallets") continue
		const publicTable = `${quoteIdentifier(TARGET_SCHEMA)}.${quoteIdentifier(primaryKey.table)}`
		const stageTable = `${quoteIdentifier(stageSchema)}.${quoteIdentifier(primaryKey.table)}`
		const column = quoteIdentifier(primaryKey.column)
		const publicExists = await client.query<{ exists: boolean }>(
			`select exists(select 1 from information_schema.tables where table_schema = $1 and table_name = $2) as exists`,
			[TARGET_SCHEMA, primaryKey.table]
		)
		if (!publicExists.rows[0]?.exists) continue

		const type = primaryKey.dataType
		const isInteger = ["integer", "bigint", "smallint"].includes(type)
		const isText = ["text", "character varying", "character"].includes(type)
		if (!isInteger && !isText) continue

		await client.query(`drop table if exists pg_temp.mt_pk_remap`)
		await client.query(`create temp table mt_pk_remap (old_value text primary key, new_value text not null) on commit drop`)

		if (isInteger) {
			const maxResult = await client.query<{ value: string | null }>(
				`select coalesce(max(${column}), 0)::bigint + 1000000 as value from ${publicTable}`
			)
			const offset = BigInt(maxResult.rows[0]?.value ?? "1000000")
			await client.query(
				`insert into pg_temp.mt_pk_remap (old_value, new_value)
select s.${column}::text, (s.${column}::bigint + $1::bigint)::text
from ${stageTable} s`,
				[offset.toString()]
			)
		} else {
			await client.query(
				`insert into pg_temp.mt_pk_remap (old_value, new_value)
select s.${column}::text,
	case when s.${column}::text like $2 then s.${column}::text else $1 || s.${column}::text end
from ${stageTable} s`,
				[REMAP_PREFIX, `${REMAP_PREFIX}%`]
			)
		}

		const count = Number((await client.query(`select count(*)::int as count from pg_temp.mt_pk_remap`)).rows[0].count)
		if (count === 0) continue

		for (const foreignKey of await getStageForeignKeysReferencing(client, stageSchema, primaryKey.table)) {
			await client.query(
				`update ${quoteIdentifier(stageSchema)}.${quoteIdentifier(foreignKey.childTable)} child
set ${quoteIdentifier(foreignKey.childColumn)} = remap.new_value::${type}
from pg_temp.mt_pk_remap remap
where child.${quoteIdentifier(foreignKey.childColumn)}::text = remap.old_value`
			)
		}

		await client.query(
			`update ${stageTable} parent
set ${column} = remap.new_value::${type}
from pg_temp.mt_pk_remap remap
where parent.${column}::text = remap.old_value`
		)
		remapped.push({ table: primaryKey.table, count })
	}

	return remapped
}

async function pruneGlobalSingletonStageRows(client: PoolClient, stageSchema: string): Promise<void> {
	await client.query(
		`delete from ${quoteIdentifier(stageSchema)}."warehouse_token_wallets"
where exists (
	select 1 from "warehouse_token_wallets" public_wallet
	where public_wallet."id" = ${quoteIdentifier(stageSchema)}."warehouse_token_wallets"."id"
)`
	)
}

async function getColumnInfo(
	client: PoolClient,
	schema: string,
	table: string
): Promise<ColumnInfo[]> {
	const result = await client.query<ColumnInfo>(
		`select column_name as column, data_type as "dataType", udt_name as "udtName", udt_schema as "udtSchema"
from information_schema.columns
where table_schema = $1 and table_name = $2
order by ordinal_position`,
		[schema, table]
	)
	return result.rows
}

async function getCommonTables(client: PoolClient, stageSchema: string): Promise<string[]> {
	const result = await client.query<{ table_name: string }>(
		`select p.table_name
from information_schema.tables p
join information_schema.tables s on s.table_schema = $1 and s.table_name = p.table_name and s.table_type = 'BASE TABLE'
where p.table_schema = $2 and p.table_type = 'BASE TABLE'
order by p.table_name`,
		[stageSchema, TARGET_SCHEMA]
	)
	return result.rows.map(row => row.table_name)
}

async function getConflictSummary(client: PoolClient, stageSchema: string): Promise<ConflictSummary> {
	const primaryKeyConflicts: ConflictSummary["primaryKeyConflicts"] = []
	const uniqueConflicts: ConflictSummary["uniqueConflicts"] = []
	const commonTables = (await getCommonTables(client, stageSchema)).filter(
		table => table !== "platforms"
	)

	for (const table of commonTables) {
		const pk = await client.query<{ column: string }>(
			`select a.attname as column
from pg_index i
join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
where i.indrelid = format('%I.%I', $1::text, $2::text)::regclass and i.indisprimary
order by array_position(i.indkey, a.attnum)`,
			[TARGET_SCHEMA, table]
		)
		const pkColumns = pk.rows.map(row => row.column)
		if (pkColumns.length > 0) {
			const join = pkColumns
				.map(column => `p.${quoteIdentifier(column)} is not distinct from s.${quoteIdentifier(column)}`)
				.join(" and ")
			const count = Number(
				(
					await client.query(
						`select count(*)::int as count
from ${quoteIdentifier(TARGET_SCHEMA)}.${quoteIdentifier(table)} p
join ${quoteIdentifier(stageSchema)}.${quoteIdentifier(table)} s on ${join}`
					)
				).rows[0].count
			)
			if (count > 0) primaryKeyConflicts.push({ table, columns: pkColumns, count })
		}

		const uniques = await client.query<{ constraint: string; columns: string[] }>(
			`select c.conname as constraint, array_agg(a.attname order by u.ord)::text[] as columns
from pg_constraint c
join unnest(c.conkey) with ordinality as u(attnum, ord) on true
join pg_attribute a on a.attrelid = c.conrelid and a.attnum = u.attnum
where c.conrelid = format('%I.%I', $1::text, $2::text)::regclass and c.contype = 'u'
group by c.conname`,
			[TARGET_SCHEMA, table]
		)
		for (const unique of uniques.rows) {
			const join = unique.columns
				.map(column => `p.${quoteIdentifier(column)} is not distinct from s.${quoteIdentifier(column)}`)
				.join(" and ")
			const notNull = unique.columns
				.map(column => `p.${quoteIdentifier(column)} is not null and s.${quoteIdentifier(column)} is not null`)
				.join(" and ")
			const count = Number(
				(
					await client.query(
						`select count(*)::int as count
from ${quoteIdentifier(TARGET_SCHEMA)}.${quoteIdentifier(table)} p
join ${quoteIdentifier(stageSchema)}.${quoteIdentifier(table)} s on ${join}
where ${notNull}`
					)
				).rows[0].count
			)
			if (count > 0) {
				uniqueConflicts.push({
					table,
					constraint: unique.constraint,
					columns: unique.columns,
					count,
				})
			}
		}
	}

	return { primaryKeyConflicts, uniqueConflicts }
}

async function getKnownPartialUniqueConflicts(
	client: PoolClient,
	stageSchema: string
): Promise<PartialUniqueConflict[]> {
	const stage = quoteIdentifier(stageSchema)
	const conflicts: PartialUniqueConflict[] = []
	const sessionFeeTypes = [
		"session_fee",
		"session_liveness",
		"session_documents",
		"session_livekit",
		"session_kyc",
	]

	const publicStageCount = Number(
		(
			await client.query(
				`select count(*)::int as count
from "client_token_ledger" p
join ${stage}."client_token_ledger" s
	on p."appointment_id" is not distinct from s."appointment_id"
	and p."user_id" is not distinct from s."user_id"
	and p."entry_type" is not distinct from s."entry_type"
where p."appointment_id" is not null
and s."appointment_id" is not null
and p."entry_type" = any($1::text[])
and s."entry_type" = any($1::text[])`,
				[sessionFeeTypes]
			)
		).rows[0].count
	)
	if (publicStageCount > 0) {
		conflicts.push({
			table: "client_token_ledger",
			index: "client_token_ledger_appt_user_type_uidx",
			scope: "public-stage",
			count: publicStageCount,
		})
	}

	const stageDuplicateCount = Number(
		(
			await client.query(
				`select count(*)::int as count
from (
	select "appointment_id", "user_id", "entry_type"
	from ${stage}."client_token_ledger"
	where "appointment_id" is not null
	and "entry_type" = any($1::text[])
	group by "appointment_id", "user_id", "entry_type"
	having count(*) > 1
) duplicates`,
				[sessionFeeTypes]
			)
		).rows[0].count
	)
	if (stageDuplicateCount > 0) {
		conflicts.push({
			table: "client_token_ledger",
			index: "client_token_ledger_appt_user_type_uidx",
			scope: "stage",
			count: stageDuplicateCount,
		})
	}

	return conflicts
}

async function insertStageRows(client: PoolClient, stageSchema: string): Promise<Array<{ table: string; count: number }>> {
	const inserted: Array<{ table: string; count: number }> = []
	const tables = (await getCommonTables(client, stageSchema)).filter(table => table !== "platforms")

	await client.query("set local session_replication_role = replica")

	for (const table of tables) {
		const publicColumns = await getColumnInfo(client, TARGET_SCHEMA, table)
		const stageColumns = new Set((await getColumnInfo(client, stageSchema, table)).map(column => column.column))
		const columns = publicColumns.map(column => column.column).filter(column => stageColumns.has(column))
		if (columns.length === 0) continue

		const quotedColumns = columns.map(quoteIdentifier).join(", ")
		const selectExpressions = publicColumns
			.filter(column => columns.includes(column.column))
			.map(column => {
				const quotedColumn = quoteIdentifier(column.column)
				if (column.dataType === "USER-DEFINED") {
					return `${quotedColumn}::text::${quoteIdentifier(column.udtSchema)}.${quoteIdentifier(column.udtName)}`
				}
				return quotedColumn
			})
			.join(", ")
		const result = await client.query(
			`insert into ${quoteIdentifier(TARGET_SCHEMA)}.${quoteIdentifier(table)} (${quotedColumns})
select ${selectExpressions} from ${quoteIdentifier(stageSchema)}.${quoteIdentifier(table)}`
		)
		inserted.push({ table, count: result.rowCount ?? 0 })
	}

	return inserted
}

async function resetPublicSequences(client: PoolClient): Promise<void> {
	const sequenceColumns = await client.query<{ table_name: string; column_name: string }>(
		`select table_name, column_name
from information_schema.columns
where table_schema = $1 and column_default like 'nextval(%'
order by table_name, column_name`,
		[TARGET_SCHEMA]
	)

	for (const sequenceColumn of sequenceColumns.rows) {
		const sequence = await client.query<{ name: string | null }>(
			`select pg_get_serial_sequence($1, $2) as name`,
			[`${TARGET_SCHEMA}.${sequenceColumn.table_name}`, sequenceColumn.column_name]
		)
		const sequenceName = sequence.rows[0]?.name
		if (!sequenceName) continue

		await client.query(
			`select setval($1::regclass, greatest(coalesce((select max(${quoteIdentifier(sequenceColumn.column_name)}) from ${quoteIdentifier(TARGET_SCHEMA)}.${quoteIdentifier(sequenceColumn.table_name)}), 0), 1), true)`,
			[sequenceName]
		)
	}
}

export async function mergeNotarioStage(environment: MergeEnvironment): Promise<void> {
	const target = await assertSchemaTargetDatabaseConnection(environment)
	const stageSchema = environment.stageSchema?.trim() || STAGE_SCHEMA
	const pool = new Pool({ connectionString: environment.databaseUrl })

	try {
		const client = await pool.connect()
		try {
			await client.query("BEGIN")
			await assertStageSchemaExists(client, stageSchema)
			await applyHardening(client, stageSchema)
			await seedNotarioPlatform(client)
			await normalizeTenantRows(client, stageSchema)
			const remapped = await remapStagePrimaryKeys(client, stageSchema)
			await pruneGlobalSingletonStageRows(client, stageSchema)

			const beforeMergeConflicts = await getConflictSummary(client, stageSchema)
			const partialUniqueConflicts = await getKnownPartialUniqueConflicts(client, stageSchema)
			if (
				beforeMergeConflicts.primaryKeyConflicts.length > 0 ||
				beforeMergeConflicts.uniqueConflicts.length > 0 ||
				partialUniqueConflicts.length > 0
			) {
				throw new Error(
					`Unresolved stage conflicts: ${JSON.stringify({
						...beforeMergeConflicts,
						partialUniqueConflicts,
					})}`
				)
			}

			const inserted = await insertStageRows(client, stageSchema)
			await resetPublicSequences(client)
			await client.query("COMMIT")
			console.log(
				JSON.stringify(
					{
						target,
						stageSchema,
						remapped,
						inserted,
					},
					null,
					2
				)
			)
		} catch (error) {
			await client.query("ROLLBACK")
			throw error
		} finally {
			client.release()
		}
	} finally {
		await pool.end()
	}
}

async function main(): Promise<void> {
	await mergeNotarioStage({
		allowSchemaMutation: process.env.ALLOW_REMOTE_SCHEMA_MUTATION,
		databaseUrl: process.env.DATABASE_URL,
		expectedDatabaseHost: process.env.EXPECTED_DATABASE_HOST,
		stageSchema: process.env.NOTARIO_STAGE_SCHEMA,
	})
}

const isDirectExecution = process.argv[1]?.endsWith("merge-notario-stage.ts") ?? false

if (isDirectExecution) {
	main().catch(error => {
		console.error(error instanceof Error ? error.message : error)
		process.exit(1)
	})
}
