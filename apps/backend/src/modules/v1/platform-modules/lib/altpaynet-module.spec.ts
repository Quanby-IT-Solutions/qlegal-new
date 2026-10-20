import { db } from "@/common/database/database.client"

import {
	ALTPAYNET_DISABLED_MESSAGE,
	assertAltPayNetEnabled,
	isAltPayNetEnabled,
} from "./altpaynet-module"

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
		altpaynetEnabled: "altpaynetEnabled",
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

describe("altpaynet-module", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("isAltPayNetEnabled returns true when the row is missing", async () => {
		mockEnabledRow(undefined)
		await expect(isAltPayNetEnabled()).resolves.toBe(true)
	})

	it("assertAltPayNetEnabled throws when disabled", async () => {
		mockEnabledRow(false)
		await expect(assertAltPayNetEnabled()).rejects.toMatchObject({
			code: "SERVICE_UNAVAILABLE",
			message: ALTPAYNET_DISABLED_MESSAGE,
		})
	})

	it("assertAltPayNetEnabled resolves when enabled", async () => {
		mockEnabledRow(true)
		await expect(assertAltPayNetEnabled()).resolves.toBeUndefined()
	})
})
