import { Pool } from "pg"

export interface DatabaseTarget {
	database: string
	host: string
	username: string
}

export interface SchemaTargetEnvironment {
	allowSchemaMutation?: string
	databaseUrl?: string
	expectedDatabaseHost?: string
}

export function parseDatabaseTarget(connectionString: string | undefined): DatabaseTarget {
	if (!connectionString?.trim()) {
		throw new Error("DATABASE_URL is required before schema mutation")
	}

	let databaseUrl: URL
	try {
		databaseUrl = new URL(connectionString)
	} catch {
		throw new Error("DATABASE_URL must be a valid URL before schema mutation")
	}

	return {
		database: databaseUrl.pathname.replace(/^\/+/, "") || "postgres",
		host: databaseUrl.hostname,
		username: decodeURIComponent(databaseUrl.username),
	}
}

export function assertSchemaTargetDatabaseUrl(environment: SchemaTargetEnvironment): DatabaseTarget {
	if (environment.allowSchemaMutation !== "true") {
		throw new Error("ALLOW_REMOTE_SCHEMA_MUTATION=true is required before schema mutation")
	}

	const expectedHost = environment.expectedDatabaseHost?.trim()
	if (!expectedHost) {
		throw new Error("EXPECTED_DATABASE_HOST is required before schema mutation")
	}

	const target = parseDatabaseTarget(environment.databaseUrl)
	if (target.host !== expectedHost) {
		throw new Error(`Refusing schema mutation: expected host "${expectedHost}" but received "${target.host}"`)
	}

	return target
}

export async function assertSchemaTargetDatabaseConnection(
	environment: SchemaTargetEnvironment
): Promise<DatabaseTarget> {
	const target = assertSchemaTargetDatabaseUrl(environment)
	const pool = new Pool({ connectionString: environment.databaseUrl })
	try {
		const result = await pool.query<{ name: string }>("SELECT current_database() AS name")
		const currentDatabase = result.rows[0]?.name
		if (!currentDatabase || currentDatabase !== target.database) {
			throw new Error(
				`Refusing schema mutation: URL database "${target.database}" connected to "${currentDatabase ?? "(unknown)"}"`
			)
		}
	} finally {
		await pool.end()
	}

	return target
}

async function main(): Promise<void> {
	const target = await assertSchemaTargetDatabaseConnection({
		allowSchemaMutation: process.env.ALLOW_REMOTE_SCHEMA_MUTATION,
		databaseUrl: process.env.DATABASE_URL,
		expectedDatabaseHost: process.env.EXPECTED_DATABASE_HOST,
	})
	console.log(
		`Schema target guard passed for ${target.username}@${target.host}/${target.database}.`
	)
}

const isDirectExecution = process.argv[1]?.endsWith("assert-schema-target-database.ts") ?? false

if (isDirectExecution) {
	main().catch(error => {
		console.error(error instanceof Error ? error.message : error)
		process.exit(1)
	})
}
