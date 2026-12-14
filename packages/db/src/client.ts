import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres"
import { Pool } from "pg"

import { attachDatabasePoolGuards } from "./pg-pool-guards.js"
import { schema } from "./schema.js"

export { attachDatabasePoolGuards }

/**
 * Type for the Drizzle database client
 */
export type DBClient = NodePgDatabase<typeof schema>

type PooledClient = {
	db: DBClient
	pool: Pool
}

const DEFAULT_POOL_MAX = 5
const DEFAULT_IDLE_TIMEOUT_MS = 30_000
const DEFAULT_CONNECTION_TIMEOUT_MS = 10_000

const globalForDb = globalThis as typeof globalThis & {
	__qlegalDbClients?: Map<string, PooledClient>
}

function parsePositiveInteger(value: string | undefined, fallback: number): number {
	if (!value) return fallback
	const parsed = Number.parseInt(value, 10)
	return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

function getClientCache(): Map<string, PooledClient> {
	globalForDb.__qlegalDbClients ??= new Map()
	return globalForDb.__qlegalDbClients
}

/**
 * Creates a Drizzle ORM client with the configured schema
 *
 * @param connectionString - Optional connection string. If not provided, uses DATABASE_URL environment variable
 * @returns A Drizzle database client
 * @throws Error if connection string is not provided and DATABASE_URL is not set
 */
function resolvePoolCacheKey(connectionString?: string): { connString: string; cacheKey: string } {
	const connString = connectionString ?? process.env.DATABASE_URL
	if (!connString) {
		throw new Error("DATABASE_URL environment variable is not set")
	}

	const poolMax = parsePositiveInteger(process.env.DATABASE_POOL_MAX, DEFAULT_POOL_MAX)
	return { connString, cacheKey: `${connString}|max=${poolMax}` }
}

export function createDBClient(connectionString?: string): DBClient {
	const { connString, cacheKey } = resolvePoolCacheKey(connectionString)
	const cache = getClientCache()
	const cached = cache.get(cacheKey)
	if (cached) return cached.db

	const pool = new Pool({
		connectionString: connString,
		max: parsePositiveInteger(process.env.DATABASE_POOL_MAX, DEFAULT_POOL_MAX),
		idleTimeoutMillis: parsePositiveInteger(
			process.env.DATABASE_IDLE_TIMEOUT_MS,
			DEFAULT_IDLE_TIMEOUT_MS
		),
		connectionTimeoutMillis: parsePositiveInteger(
			process.env.DATABASE_CONNECTION_TIMEOUT_MS,
			DEFAULT_CONNECTION_TIMEOUT_MS
		),
	})
	attachDatabasePoolGuards(pool)
	const db = drizzle({ client: pool, schema })
	cache.set(cacheKey, { db, pool })
	return db
}

/**
 * Returns the underlying `pg` pool for the given connection string (or DATABASE_URL).
 * Used by readiness/metrics; creates the client if it does not exist yet.
 */
export function getDBPool(connectionString?: string): Pool {
	const { cacheKey } = resolvePoolCacheKey(connectionString)
	const cache = getClientCache()
	const cached = cache.get(cacheKey)
	if (cached) return cached.pool
	createDBClient(connectionString)
	const created = cache.get(cacheKey)
	if (!created) throw new Error("Failed to initialize database pool")
	return created.pool
}
