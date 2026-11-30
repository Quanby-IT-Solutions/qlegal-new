import { Pool } from "pg"

const SAFE_DATABASE_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "postgres"])
const SAFE_DATABASE_NAMES = new Set(["qlegal_load_test", "qlegal_e2e"])
const SAFE_DEVELOPMENT_DATABASE_NAMES = new Set([
	"q-legal-new",
	"turbo-template",
	"notario-ph",
	"qlegal_local",
])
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

/** Set this to `1` to seed a non-local DATABASE_URL (upserts seed users; does not push schema). */
export const REMOTE_SEED_OPT_IN = "ALLOW_REMOTE_SEED"

export function assertSeedDatabaseUrl(
	connectionString: string | undefined,
	optIn: string | undefined = process.env[REMOTE_SEED_OPT_IN]
): void {
	const asked = optIn?.trim().toLowerCase()
	if (asked === "1" || asked === "true" || asked === "yes") {
		if (!connectionString?.trim()) {
			throw new Error("DATABASE_URL is required before seeding")
		}
		try {
			new URL(connectionString)
		} catch {
			throw new Error("DATABASE_URL must be a valid URL before seeding")
		}
		return
	}

	const databaseUrl = parseLocalDatabaseUrl(connectionString)
	const databaseName = databaseUrl.pathname.replace(/^\/+/, "")
	if (
		!SAFE_DEVELOPMENT_DATABASE_NAMES.has(databaseName) &&
		!isDisposableDatabaseName(databaseName)
	) {
		throw new Error(`Refusing to seed unapproved database "${databaseName || "(empty)"}"`)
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

/** Set this to `1` to let `pnpm push` run against a database that is not on this machine. */
export const REMOTE_PUSH_OPT_IN = "ALLOW_REMOTE_PUSH"

/**
 * Refuses `drizzle-kit push` against a database this machine does not own, unless asked.
 *
 * **Push deletes.** It diffs `src/schema.ts` against the target and drops whatever the
 * schema does not declare — so a checkout whose branch has not got a table yet removes that
 * table from whichever database it is pointed at. The team shares one Supabase database and
 * `DATABASE_URL` points at it by default, so the accident needs no mistake beyond being on
 * the wrong branch: `upload_sessions`, `push_device_tokens`, `consent_records` and
 * `data_subject_requests` were dropped from it twice in three days that way, each time
 * taking mobile document upload down with them.
 *
 * Not a refusal, because push **is** how schema reaches that database — `drizzle-kit
 * migrate` has never run there and `drizzle.__drizzle_migrations` is empty, so blocking it
 * outright would leave no way to apply a schema change at all. An opt-in only asks that
 * dropping tables from the database everyone shares be something somebody meant to do.
 *
 * `seed` needs this too, and needs it *first*: it is `pnpm push && tsx src/seed.ts`, so its
 * own non-local guard could only ever fire after push had already dropped the tables.
 */
export function assertPushTargetAllowed(
	connectionString: string | undefined,
	optIn: string | undefined
): void {
	if (!connectionString?.trim()) {
		throw new Error("DATABASE_URL is required before pushing a schema")
	}

	let databaseUrl: URL
	try {
		databaseUrl = new URL(connectionString)
	} catch {
		throw new Error("DATABASE_URL must be a valid URL before pushing a schema")
	}

	if (SAFE_DATABASE_HOSTS.has(databaseUrl.hostname)) return

	const asked = optIn?.trim().toLowerCase()
	if (asked === "1" || asked === "true" || asked === "yes") return

	throw new Error(
		`Refusing to push a schema to "${databaseUrl.hostname}", which is not this machine.\n` +
			"`drizzle-kit push` drops every table src/schema.ts does not declare, and this " +
			"database is shared.\n" +
			"Check your branch has the schema you expect, then run `pnpm db:push --remote` " +
			`from the repository root if intended (or set ${REMOTE_PUSH_OPT_IN}=1).`
	)
}

export async function assertDisposableDatabaseConnection(connectionString: string): Promise<void> {
	assertDisposableDatabaseUrl(connectionString)

	const pool = new Pool({ connectionString })
	try {
		const result = await pool.query<{ name: string }>("SELECT current_database() AS name")
		const currentDatabase = result.rows[0]?.name
		if (!currentDatabase || !isDisposableDatabaseName(currentDatabase)) {
			throw new Error(`Connected database "${currentDatabase ?? "(unknown)"}" is not disposable`)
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
