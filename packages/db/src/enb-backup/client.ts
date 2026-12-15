import { drizzle } from "drizzle-orm/node-postgres"
import { Pool } from "pg"

import { attachDatabasePoolGuards } from "../pg-pool-guards.js"

import { enbBackupSchema } from "./schema.js"

let backupDb: ReturnType<typeof drizzle<typeof enbBackupSchema>> | null = null

/**
 * Lazy Drizzle client for the ENB backup database.
 * Returns null when ENB_BACKUP_DATABASE_URL is unset.
 *
 * The pool is created explicitly so it gets the same disconnect guards as the
 * primary client. Options match what `drizzle(connectionString)` used: a pg Pool
 * with only `connectionString` set (driver defaults for size and timeouts).
 */
export function getEnbBackupDb(connectionString?: string) {
	const url = connectionString?.trim() || process.env.ENB_BACKUP_DATABASE_URL?.trim()
	if (!url) return null
	if (!backupDb) {
		const pool = new Pool({ connectionString: url })
		attachDatabasePoolGuards(pool)
		backupDb = drizzle({ client: pool, schema: enbBackupSchema })
	}
	return backupDb
}

export function resetEnbBackupDbForTests() {
	backupDb = null
}
