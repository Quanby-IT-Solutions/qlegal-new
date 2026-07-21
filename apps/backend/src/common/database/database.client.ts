import { createDBClient, getDBPool } from "@repo/db/client"

import { env } from "@/config/env.config"

// Ensure the shared pool reads the validated max (zod default may not be on process.env).
process.env.DATABASE_POOL_MAX = String(env.DATABASE_POOL_MAX)

/**
 * Singleton database client instance
 * Initialized once at module load time using validated environment variables
 *
 * The shared db package owns the underlying pg pool and bounds it for session-mode poolers.
 *
 * @example
 * ```typescript
 * import { db } from "@/common/database/database.client"
 *
 * const todos = await db.select().from(todos)
 * ```
 */
export const db = createDBClient(env.DATABASE_URL)

/** Shared pg pool for the singleton {@link db} client (metrics / diagnostics). */
export const dbPool = getDBPool(env.DATABASE_URL)
