/**
 * Free ENB document storage window (mirrors `origin/dev`'s
 * `20260827140000_registry_storage_expires_at` migration).
 *
 * `registry_acts.storage_expires_at` is NOT NULL with no database default, so
 * every insert must supply it. The migration backfilled existing rows with
 * `executed_at + 90 days`; new rows use the same rule so historical and new
 * entries mean the same thing.
 */
export const FREE_REGISTRY_STORAGE_DAYS = 90

/** Storage expiry for an act executed at `executedAt`. */
export function registryStorageExpiresAt(executedAt: Date): Date {
	return new Date(executedAt.getTime() + FREE_REGISTRY_STORAGE_DAYS * 86_400_000)
}
