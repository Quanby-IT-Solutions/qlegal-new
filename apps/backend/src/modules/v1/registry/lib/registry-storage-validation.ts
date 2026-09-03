/** Free ENB PDF access window from act execution. */
export const FREE_STORAGE_DAYS = 90 as const

/** Warn when storage ends within this many days. */
export const STORAGE_WARNING_DAYS = 14 as const

/** Each storage upgrade extends access by this many calendar years. */
export const STORAGE_UPGRADE_YEARS = 1 as const

/** Token cost to upgrade one registry act's storage period. */
export const STORAGE_UPGRADE_TOKENS = 1 as const

export const REGISTRY_STORAGE_EXPIRED_CODE = "REGISTRY_STORAGE_EXPIRED" as const

export type RegistryStorageStatus = "active" | "expiring" | "expired"

export type RegistryStorageValidation = {
	status: RegistryStorageStatus
	daysRemaining: number
	storageExpiresAt: string
}

const MS_PER_DAY = 24 * 60 * 60 * 1000

/** Initial free-storage end: executedAt + 90 days. */
export function computeInitialStorageExpiresAt(executedAt: Date): Date {
	return new Date(executedAt.getTime() + FREE_STORAGE_DAYS * MS_PER_DAY)
}

/** Extend from max(now, currentExpiry) by one calendar year (UTC). */
export function extendStorageExpiresAt(currentExpiry: Date, now = new Date()): Date {
	const baseMs = Math.max(currentExpiry.getTime(), now.getTime())
	const next = new Date(baseMs)
	next.setUTCFullYear(next.getUTCFullYear() + STORAGE_UPGRADE_YEARS)
	return next
}

export function daysUntilStorageExpiry(storageExpiresAt: Date, now = new Date()): number {
	const diffMs = storageExpiresAt.getTime() - now.getTime()
	return Math.ceil(diffMs / MS_PER_DAY)
}

export function deriveRegistryStorageValidation(
	storageExpiresAt: Date,
	now = new Date()
): RegistryStorageValidation {
	const daysRemaining = daysUntilStorageExpiry(storageExpiresAt, now)
	const iso = storageExpiresAt.toISOString()

	if (daysRemaining <= 0) {
		return {
			status: "expired",
			daysRemaining: Math.min(daysRemaining, 0),
			storageExpiresAt: iso,
		}
	}

	if (daysRemaining <= STORAGE_WARNING_DAYS) {
		return {
			status: "expiring",
			daysRemaining,
			storageExpiresAt: iso,
		}
	}

	return {
		status: "active",
		daysRemaining,
		storageExpiresAt: iso,
	}
}

export function isRegistryStorageExpired(storageExpiresAt: Date, now = new Date()): boolean {
	return deriveRegistryStorageValidation(storageExpiresAt, now).status === "expired"
}

export const REGISTRY_STORAGE_EXPIRED_MESSAGE =
	"Free storage for this notarial-book document has expired. Upgrade storage (1 token for 1 year) to view or download."

/** Stable HTTP/JSON body for ENP PDF stream 403 when free storage has lapsed. */
export function registryStorageExpiredHttpBody() {
	return {
		code: REGISTRY_STORAGE_EXPIRED_CODE,
		message: REGISTRY_STORAGE_EXPIRED_MESSAGE,
	}
}
