import { HypervergeKycAutoSyncService } from "./hyperverge-kyc-auto-sync.service"

jest.mock("@/config/env.config", () => ({ env: {} }))

jest.mock("@/services/hyperverge/hyperverge-kyc-logs-retry", () => ({
	sleepMs: jest.fn(async () => undefined),
}))

jest.mock("@/common/database/database.client", () => ({
	db: { execute: jest.fn(), update: jest.fn() },
}))

const updateChain = () => ({
	set: () => ({ where: async () => undefined }),
})

describe("HypervergeKycAutoSyncService", () => {
	const mockDb = require("@/common/database/database.client").db as {
		execute: jest.Mock
		update: jest.Mock
	}
	const syncFromHyperverge = jest.fn()
	let service: HypervergeKycAutoSyncService

	const claimed = {
		id: "txn-1",
		user_id: "u1",
		hv_transaction_id: "hv-1",
		status: "needs_review",
		created_at: new Date("2026-12-13T00:00:00.000Z"),
		auto_sync_attempts: 0,
	}

	beforeEach(() => {
		jest.clearAllMocks()
		mockDb.update.mockReturnValue(updateChain())
		service = new HypervergeKycAutoSyncService({ syncFromHyperverge } as never)
	})

	it("syncs a claimed row once and does not sync when the claim returns nothing", async () => {
		mockDb.execute.mockResolvedValueOnce({ rows: [claimed] })
		syncFromHyperverge.mockResolvedValueOnce({ result: "applied", status: "manually_approved" })

		await expect(service.run()).resolves.toEqual({
			claimed: 1,
			applied: 1,
			waiting: 0,
			failed: 0,
		})
		expect(syncFromHyperverge).toHaveBeenCalledTimes(1)
		expect(syncFromHyperverge).toHaveBeenCalledWith("txn-1", null, { system: true })
		expect(mockDb.execute).toHaveBeenCalledTimes(1)

		mockDb.execute.mockResolvedValueOnce({ rows: [] })
		await expect(service.run()).resolves.toEqual({
			claimed: 0,
			applied: 0,
			waiting: 0,
			failed: 0,
		})
		expect(syncFromHyperverge).toHaveBeenCalledTimes(1)
	})

	it("does not apply twice when the second claim loses the row", async () => {
		mockDb.execute.mockResolvedValueOnce({ rows: [claimed] }).mockResolvedValueOnce({ rows: [] })
		syncFromHyperverge.mockResolvedValue({ result: "still_review", status: "needs_review" })

		await service.run()
		await service.run()

		expect(syncFromHyperverge).toHaveBeenCalledTimes(1)
	})

	it("schedules a backoff when HyperVerge is still reviewing and keeps a terminal apply idempotent", async () => {
		const sets: Record<string, unknown>[] = []
		mockDb.update.mockImplementation(() => ({
			set: (patch: Record<string, unknown>) => {
				sets.push(patch)
				return { where: async () => undefined }
			},
		}))
		mockDb.execute.mockResolvedValueOnce({ rows: [claimed] })
		syncFromHyperverge.mockResolvedValueOnce({ result: "still_review", status: "needs_review" })

		await service.run()
		expect(sets.some(patch => patch.autoSyncClaimedAt === null && patch.autoSyncNextAt)).toBe(true)

		sets.length = 0
		mockDb.execute.mockResolvedValueOnce({ rows: [{ ...claimed, status: "fail" }] })
		syncFromHyperverge.mockResolvedValueOnce({ result: "applied", status: "manually_declined" })
		await service.run()
		expect(sets.some(patch => "autoSyncNextAt" in patch)).toBe(false)
		expect(syncFromHyperverge).toHaveBeenCalledTimes(2)
	})
})
