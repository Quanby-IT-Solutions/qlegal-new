import {
	computeInitialStorageExpiresAt,
	deriveRegistryStorageValidation,
	extendStorageExpiresAt,
	FREE_STORAGE_DAYS,
	isRegistryStorageExpired,
	REGISTRY_STORAGE_EXPIRED_CODE,
	registryStorageExpiredHttpBody,
	STORAGE_WARNING_DAYS,
} from "./registry-storage-validation"

describe("computeInitialStorageExpiresAt", () => {
	it(`adds ${FREE_STORAGE_DAYS} days to executedAt`, () => {
		const executedAt = new Date("2026-01-01T12:00:00.000Z")
		const expires = computeInitialStorageExpiresAt(executedAt)
		expect(expires.toISOString()).toBe("2026-04-01T12:00:00.000Z")
	})
})

describe("deriveRegistryStorageValidation", () => {
	const expires = new Date("2026-06-15T12:00:00.000Z")

	it("returns active when more than warning window remains", () => {
		const now = new Date("2026-05-01T12:00:00.000Z")
		const v = deriveRegistryStorageValidation(expires, now)
		expect(v.status).toBe("active")
		expect(v.daysRemaining).toBeGreaterThan(STORAGE_WARNING_DAYS)
	})

	it(`returns expiring at exactly ${STORAGE_WARNING_DAYS} days remaining`, () => {
		const now = new Date("2026-06-01T12:00:00.000Z")
		const v = deriveRegistryStorageValidation(expires, now)
		expect(v.status).toBe("expiring")
		expect(v.daysRemaining).toBe(14)
	})

	it("returns expiring one day before expiry", () => {
		const now = new Date("2026-06-14T12:00:00.000Z")
		const v = deriveRegistryStorageValidation(expires, now)
		expect(v.status).toBe("expiring")
		expect(v.daysRemaining).toBe(1)
	})

	it("returns expired when now is at or past expiry", () => {
		const atExpiry = deriveRegistryStorageValidation(expires, expires)
		expect(atExpiry.status).toBe("expired")
		expect(atExpiry.daysRemaining).toBeLessThanOrEqual(0)

		const after = deriveRegistryStorageValidation(
			expires,
			new Date("2026-06-16T12:00:00.000Z")
		)
		expect(after.status).toBe("expired")
		expect(after.daysRemaining).toBeLessThan(0)
	})
})

describe("extendStorageExpiresAt", () => {
	it("extends one year from current expiry when still in the future", () => {
		const current = new Date("2026-08-01T00:00:00.000Z")
		const now = new Date("2026-06-01T00:00:00.000Z")
		const next = extendStorageExpiresAt(current, now)
		expect(next.toISOString()).toBe("2027-08-01T00:00:00.000Z")
	})

	it("extends one year from now when already expired", () => {
		const current = new Date("2026-01-01T00:00:00.000Z")
		const now = new Date("2026-06-15T12:30:00.000Z")
		const next = extendStorageExpiresAt(current, now)
		expect(next.toISOString()).toBe("2027-06-15T12:30:00.000Z")
	})
})

describe("PDF storage gate payload", () => {
	it("exposes stable REGISTRY_STORAGE_EXPIRED code for 403 responses", () => {
		const body = registryStorageExpiredHttpBody()
		expect(body.code).toBe(REGISTRY_STORAGE_EXPIRED_CODE)
		expect(body.message).toMatch(/Upgrade storage/i)
	})

	it("treats past expiry as expired for stream gating", () => {
		expect(
			isRegistryStorageExpired(
				new Date("2026-01-01T00:00:00.000Z"),
				new Date("2026-06-01T00:00:00.000Z")
			)
		).toBe(true)
		expect(
			isRegistryStorageExpired(
				new Date("2026-12-01T00:00:00.000Z"),
				new Date("2026-06-01T00:00:00.000Z")
			)
		).toBe(false)
	})
})
