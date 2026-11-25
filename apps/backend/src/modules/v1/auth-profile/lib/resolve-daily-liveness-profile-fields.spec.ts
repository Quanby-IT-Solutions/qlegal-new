import { db } from "@/common/database/database.client"
import { isDailyLivenessModuleEnabled } from "@/modules/v1/platform-modules/lib/daily-liveness-module"
import { isDevSessionLivenessBypass } from "@/modules/v1/sessions/lib/is-dev-session-liveness-bypass"

import { resolveDailyLivenessProfileFields } from "./resolve-daily-liveness-profile-fields"

jest.mock("@repo/db/schema", () => ({
	dailyLivenessValidations: {
		id: "id",
		userId: "userId",
		validForDate: "validForDate",
		status: "status",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

jest.mock("drizzle-orm", () => ({
	and: jest.fn((...args: unknown[]) => args),
	eq: jest.fn((...args: unknown[]) => args),
}))

jest.mock("@/modules/v1/platform-modules/lib/daily-liveness-module", () => ({
	isDailyLivenessModuleEnabled: jest.fn(),
}))

jest.mock("@/modules/v1/sessions/lib/is-dev-session-liveness-bypass", () => ({
	isDevSessionLivenessBypass: jest.fn(),
}))

jest.mock("@/modules/v1/sessions/lib/manila-calendar-date", () => ({
	manilaCalendarDate: () => "2026-11-24",
}))

function mockPassRow(found: boolean) {
	const rows = found ? [{ id: "dl-1" }] : []
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	;(db.select as jest.Mock).mockReturnValue({ from })
}

describe("resolveDailyLivenessProfileFields", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		;(isDailyLivenessModuleEnabled as jest.Mock).mockResolvedValue(true)
		;(isDevSessionLivenessBypass as jest.Mock).mockResolvedValue(false)
	})

	it("is not required for non-enp/client roles", async () => {
		await expect(
			resolveDailyLivenessProfileFields({
				userId: "u1",
				role: "admin",
				identityStatus: "verified",
			})
		).resolves.toEqual({
			dailyLivenessRequired: false,
			dailyLivenessComplete: true,
			dailyLivenessValidForDate: null,
		})
		expect(isDailyLivenessModuleEnabled).not.toHaveBeenCalled()
	})

	it("is not required when the daily-liveness module is off", async () => {
		;(isDailyLivenessModuleEnabled as jest.Mock).mockResolvedValue(false)

		await expect(
			resolveDailyLivenessProfileFields({
				userId: "u1",
				role: "enp",
				identityStatus: "verified",
			})
		).resolves.toEqual({
			dailyLivenessRequired: false,
			dailyLivenessComplete: true,
			dailyLivenessValidForDate: null,
		})
		expect(db.select).not.toHaveBeenCalled()
	})

	it("requires a pass for verified enp when the module is on", async () => {
		mockPassRow(false)

		await expect(
			resolveDailyLivenessProfileFields({
				userId: "u1",
				role: "enp",
				identityStatus: "verified",
			})
		).resolves.toEqual({
			dailyLivenessRequired: true,
			dailyLivenessComplete: false,
			dailyLivenessValidForDate: null,
		})
	})

	it("marks complete when today's pass exists", async () => {
		mockPassRow(true)

		await expect(
			resolveDailyLivenessProfileFields({
				userId: "u1",
				role: "client",
				identityStatus: "verified",
			})
		).resolves.toEqual({
			dailyLivenessRequired: true,
			dailyLivenessComplete: true,
			dailyLivenessValidForDate: "2026-11-24",
		})
	})
})
