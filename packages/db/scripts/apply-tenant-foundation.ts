import { Pool, type PoolClient } from "pg"

import {
	assertSchemaTargetDatabaseConnection,
	type SchemaTargetEnvironment,
} from "./assert-schema-target-database.ts"

type TenantPlatformId = "qlegal" | "notarioph"

interface TenantPlatformSeed {
	id: TenantPlatformId
	slug: string
	name: string
	brandName: string
	publicOrigin: string | null
}

interface TenantFoundationEnvironment extends SchemaTargetEnvironment {
	tenantPlatformId?: string
}

const TENANT_PLATFORM_SEEDS: Record<TenantPlatformId, TenantPlatformSeed> = {
	qlegal: {
		id: "qlegal",
		slug: "qlegal",
		name: "QLegal",
		brandName: "QLegal",
		publicOrigin: null,
	},
	notarioph: {
		id: "notarioph",
		slug: "notarioph",
		name: "Notario.ph",
		brandName: "Notario.ph",
		publicOrigin: null,
	},
}

export const TENANT_PLATFORM_TABLES = [
	"users",
	"sessions",
	"sub_orgs",
	"client_profiles",
	"enp_profiles",
	"platform_module_flags",
	"platform_token_wallets",
	"platform_token_supply_requests",
	"platform_token_ledger",
] as const

export function resolveTenantPlatformSeed(platformId: string | undefined): TenantPlatformSeed {
	if (platformId === "qlegal" || platformId === "notarioph") {
		return TENANT_PLATFORM_SEEDS[platformId]
	}

	throw new Error("TENANT_PLATFORM_ID must be one of: qlegal, notarioph")
}

function quoteIdentifier(identifier: string): string {
	return `"${identifier.replaceAll('"', '""')}"`
}

export function buildTenantFoundationSql(tableNames = TENANT_PLATFORM_TABLES): string[] {
	const statements = [
		`CREATE TABLE IF NOT EXISTS "platforms" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"brand_name" text NOT NULL,
	"public_origin" text,
	"status" text DEFAULT 'active' NOT NULL,
	"deleted_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "platforms_slug_unique" UNIQUE("slug")
)`,
		`CREATE INDEX IF NOT EXISTS "platforms_status_idx" ON "platforms" ("status")`,
		`CREATE INDEX IF NOT EXISTS "platforms_deleted_at_idx" ON "platforms" ("deleted_at")`,
	]

	for (const tableName of tableNames) {
		const tableIdentifier = quoteIdentifier(tableName)
		const indexName = quoteIdentifier(`${tableName}_platform_id_idx`)
		const constraintName = quoteIdentifier(`${tableName}_platform_id_platforms_id_fk`)

		statements.push(
			`ALTER TABLE ${tableIdentifier} ADD COLUMN IF NOT EXISTS "platform_id" text`,
			`CREATE INDEX IF NOT EXISTS ${indexName} ON ${tableIdentifier} ("platform_id")`,
			`DO $$
BEGIN
	ALTER TABLE ${tableIdentifier}
		ADD CONSTRAINT ${constraintName}
		FOREIGN KEY ("platform_id") REFERENCES "platforms"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN
	NULL;
END $$`,
			`UPDATE ${tableIdentifier} SET "platform_id" = $1 WHERE "platform_id" IS NULL`
		)
	}

	return statements
}

async function seedPlatform(client: PoolClient, seed: TenantPlatformSeed): Promise<void> {
	await client.query(
		`INSERT INTO "platforms" ("id", "slug", "name", "brand_name", "public_origin", "status")
VALUES ($1, $2, $3, $4, $5, 'active')
ON CONFLICT ("id") DO UPDATE SET
	"slug" = EXCLUDED."slug",
	"name" = EXCLUDED."name",
	"brand_name" = EXCLUDED."brand_name",
	"public_origin" = EXCLUDED."public_origin",
	"status" = EXCLUDED."status",
	"updated_at" = now()`,
		[seed.id, seed.slug, seed.name, seed.brandName, seed.publicOrigin]
	)
}

export async function applyTenantFoundation(environment: TenantFoundationEnvironment): Promise<void> {
	const platformSeed = resolveTenantPlatformSeed(environment.tenantPlatformId)
	const target = await assertSchemaTargetDatabaseConnection(environment)
	const pool = new Pool({ connectionString: environment.databaseUrl })

	try {
		const client = await pool.connect()
		try {
			await client.query("BEGIN")

			const statements = buildTenantFoundationSql()
			for (const statement of statements.slice(0, 3)) {
				await client.query(statement)
			}
			await seedPlatform(client, platformSeed)
			for (const statement of statements.slice(3)) {
				await client.query(statement, statement.includes("$1") ? [platformSeed.id] : undefined)
			}

			await client.query("COMMIT")
			console.log(
				`Tenant foundation applied for ${platformSeed.id} on ${target.username}@${target.host}/${target.database}.`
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
	await applyTenantFoundation({
		allowSchemaMutation: process.env.ALLOW_REMOTE_SCHEMA_MUTATION,
		databaseUrl: process.env.DATABASE_URL,
		expectedDatabaseHost: process.env.EXPECTED_DATABASE_HOST,
		tenantPlatformId: process.env.TENANT_PLATFORM_ID,
	})
}

const isDirectExecution = process.argv[1]?.endsWith("apply-tenant-foundation.ts") ?? false

if (isDirectExecution) {
	main().catch(error => {
		console.error(error instanceof Error ? error.message : error)
		process.exit(1)
	})
}
