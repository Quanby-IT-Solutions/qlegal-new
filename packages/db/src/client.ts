import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres"
import { Pool } from "pg"

import { schema } from "./schema.js"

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
export function createDBClient(connectionString?: string): DBClient {
	const connString = connectionString ?? process.env.DATABASE_URL
	if (!connString) {
		throw new Error("DATABASE_URL environment variable is not set")
	}

	const poolMax = parsePositiveInteger(process.env.DATABASE_POOL_MAX, DEFAULT_POOL_MAX)
	const cacheKey = `${connString}|max=${poolMax}`
	const cache = getClientCache()
	const cached = cache.get(cacheKey)
	if (cached) return cached.db

	const pool = new Pool({
		connectionString: connString,
		max: poolMax,
		idleTimeoutMillis: parsePositiveInteger(
			process.env.DATABASE_IDLE_TIMEOUT_MS,
			DEFAULT_IDLE_TIMEOUT_MS
		),
		connectionTimeoutMillis: parsePositiveInteger(
			process.env.DATABASE_CONNECTION_TIMEOUT_MS,
			DEFAULT_CONNECTION_TIMEOUT_MS
		),
	})
	const db = drizzle({ client: pool, schema })
	cache.set(cacheKey, { db, pool })
	return db
}
