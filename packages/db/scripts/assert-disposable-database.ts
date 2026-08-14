import { Pool } from "pg"

const SAFE_DATABASE_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "postgres"])
const SAFE_DATABASE_NAMES = new Set(["qlegal_load_test", "qlegal_e2e"])
const SAFE_DEVELOPMENT_DATABASE_NAMES = new Set(["q-legal-new", "q_illegal_new", "turbo-template"])
const SAFE_DATABASE_SUFFIXES = ["_load_test", "_loadtest", "_test", "_e2e"] as const

export function isDisposableDatabaseName(databaseName: string): boolean {
	const normalized = databaseName.trim()
	if (!normalized) return false
	if (SAFE_DATABASE_NAMES.has(normalized)) return true
	return SAFE_DATABASE_SUFFIXES.some(suffix => normalized.endsWith(suffix))
}

export function assertDisposableDatabaseUrl(connectionString: string | undefined): void {
	const databaseUrl = parseLocalDatabaseUrl(connectionString)
	const databaseName = databaseUrl.pathname.replace(/^\/+/, "")
	if (!isDisposableDatabaseName(databaseName)) {
		throw new Error(
			`Refusing to use non-disposable database "${databaseName || "(empty)"}" for test data`
		)
	}
}

export function assertSeedDatabaseUrl(connectionString: string | undefined): void {
	const databaseUrl = parseLocalDatabaseUrl(connectionString)
	const databaseName = databaseUrl.pathname.replace(/^\/+/, "")
	if (
		!SAFE_DEVELOPMENT_DATABASE_NAMES.has(databaseName) &&
		!isDisposableDatabaseName(databaseName)
	) {
		throw new Error(
			`Refusing to seed unapproved database "${databaseName || "(empty)"}"`
		)
	}
}

function parseLocalDatabaseUrl(connectionString: string | undefined): URL {
	if (!connectionString?.trim()) {
		throw new Error("DATABASE_URL is required before touching disposable test data")
	}

	let databaseUrl: URL
	try {
		databaseUrl = new URL(connectionString)
	} catch {
		throw new Error("DATABASE_URL must be a valid URL before touching disposable test data")
	}

	if (!SAFE_DATABASE_HOSTS.has(databaseUrl.hostname)) {
		throw new Error(
			`Refusing to use non-local database host "${databaseUrl.hostname}" for disposable test data`
		)
	}

	return databaseUrl
}

export async function assertDisposableDatabaseConnection(connectionString: string): Promise<void> {
	assertDisposableDatabaseUrl(connectionString)

	const pool = new Pool({ connectionString })
	try {
		const result = await pool.query<{ name: string }>("SELECT current_database() AS name")
		const currentDatabase = result.rows[0]?.name
		if (!currentDatabase || !isDisposableDatabaseName(currentDatabase)) {
			throw new Error(
				`Connected database "${currentDatabase ?? "(unknown)"}" is not disposable`
			)
		}
	} finally {
		await pool.end()
	}
}

async function main(): Promise<void> {
	const connectionString = process.env.DATABASE_URL
	assertDisposableDatabaseUrl(connectionString)
	await assertDisposableDatabaseConnection(connectionString!)
	console.log("Disposable database guard passed.")
}

const isDirectExecution = process.argv[1]?.endsWith("assert-disposable-database.ts") ?? false

if (isDirectExecution) {
	main().catch(error => {
		console.error(error instanceof Error ? error.message : error)
		process.exit(1)
	})
}
