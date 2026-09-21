import { FREE_REGISTRY_STORAGE_DAYS, registryStorageExpiresAt } from "./registry-storage-expiry"

describe("registry storage expiry", () => {
	it("is 90 days after execution, matching the dev migration's backfill", () => {
		const executed = new Date("2026-09-03T03:51:14.345Z")
		expect(registryStorageExpiresAt(executed).toISOString()).toBe("2026-12-02T03:51:14.345Z")
		expect(FREE_REGISTRY_STORAGE_DAYS).toBe(90)
	})

	it("never returns a time before execution", () => {
		const executed = new Date()
		expect(registryStorageExpiresAt(executed).getTime()).toBeGreaterThan(executed.getTime())
	})

	it("does not mutate the date it is given", () => {
		const executed = new Date("2026-01-01T00:00:00.000Z")
		registryStorageExpiresAt(executed)
		expect(executed.toISOString()).toBe("2026-01-01T00:00:00.000Z")
	})
})
