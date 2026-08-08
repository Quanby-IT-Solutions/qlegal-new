import { db } from "@/common/database/database.client"

import {
	assertCommissionApplicationsModuleEnabled,
	COMMISSION_APPLICATIONS_MODULE_DISABLED_MESSAGE,
	isCommissionApplicationsModuleEnabled,
} from "./commission-applications-module"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		code: string
		constructor(code: string, opts?: { message?: string }) {
			super(opts?.message ?? code)
			this.code = code
		}
	},
}))

jest.mock("@repo/db/schema", () => ({
	platformModuleFlags: {
		id: "id",
		commissionApplicationsEnabled: "commissionApplicationsEnabled",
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

describe("commission-applications-module", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("isCommissionApplicationsModuleEnabled returns false when row missing", async () => {
		mockEnabledRow(undefined)
		await expect(isCommissionApplicationsModuleEnabled()).resolves.toBe(false)
	})

	it("isCommissionApplicationsModuleEnabled returns stored flag", async () => {
		mockEnabledRow(true)
		await expect(isCommissionApplicationsModuleEnabled()).resolves.toBe(true)
		mockEnabledRow(false)
		await expect(isCommissionApplicationsModuleEnabled()).resolves.toBe(false)
	})

	it("isCommissionApplicationsModuleEnabled returns false when table is missing", async () => {
		const limit = jest
			.fn()
			.mockRejectedValue(new Error('relation "platform_module_flags" does not exist'))
		const where = jest.fn().mockReturnValue({ limit })
		const from = jest.fn().mockReturnValue({ where })
		;(db.select as jest.Mock).mockReturnValue({ from })
		await expect(isCommissionApplicationsModuleEnabled()).resolves.toBe(false)
	})

	it("assertCommissionApplicationsModuleEnabled throws when disabled", async () => {
		mockEnabledRow(false)
		await expect(assertCommissionApplicationsModuleEnabled()).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: COMMISSION_APPLICATIONS_MODULE_DISABLED_MESSAGE,
		})
	})

	it("assertCommissionApplicationsModuleEnabled resolves when enabled", async () => {
		mockEnabledRow(true)
		await expect(assertCommissionApplicationsModuleEnabled()).resolves.toBeUndefined()
	})
})
