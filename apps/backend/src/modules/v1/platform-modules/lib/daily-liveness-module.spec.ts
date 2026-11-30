import { db } from "@/common/database/database.client"

import { isDailyLivenessModuleEnabled } from "./daily-liveness-module"

jest.mock("@repo/db/schema", () => ({
	platformModuleFlags: {
		id: "id",
		dailyLivenessEnabled: "dailyLivenessEnabled",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

jest.mock("drizzle-orm", () => ({
	eq: jest.fn((...args: unknown[]) => args),
}))

function mockEnabledRow(enabled: boolean | undefined) {
	const rows = enabled === undefined ? [] : [{ enabled }]
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	;(db.select as jest.Mock).mockReturnValue({ from })
}

describe("daily-liveness-module", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("isDailyLivenessModuleEnabled returns false when row missing", async () => {
		mockEnabledRow(undefined)
		await expect(isDailyLivenessModuleEnabled()).resolves.toBe(false)
	})

	it("isDailyLivenessModuleEnabled returns false when disabled", async () => {
		mockEnabledRow(false)
		await expect(isDailyLivenessModuleEnabled()).resolves.toBe(false)
	})

	it("isDailyLivenessModuleEnabled returns true when enabled", async () => {
		mockEnabledRow(true)
		await expect(isDailyLivenessModuleEnabled()).resolves.toBe(true)
	})

	it("isDailyLivenessModuleEnabled returns false when column/table is missing", async () => {
		;(db.select as jest.Mock).mockImplementation(() => {
			throw new Error('column "daily_liveness_enabled" does not exist')
		})
		await expect(isDailyLivenessModuleEnabled()).resolves.toBe(false)
	})
})
