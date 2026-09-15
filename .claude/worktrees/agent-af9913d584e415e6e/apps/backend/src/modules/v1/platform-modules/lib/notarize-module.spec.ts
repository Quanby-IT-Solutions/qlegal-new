import { db } from "@/common/database/database.client"

import {
	assertNotarizeModuleEnabled,
	isNotarizeModuleEnabled,
	NOTARIZE_MODULE_DISABLED_MESSAGE,
} from "./notarize-module"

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
		notarizeEnabled: "notarizeEnabled",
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

describe("notarize-module", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("isNotarizeModuleEnabled returns false when row missing", async () => {
		mockEnabledRow(undefined)
		await expect(isNotarizeModuleEnabled()).resolves.toBe(false)
	})

	it("assertNotarizeModuleEnabled throws when disabled", async () => {
		mockEnabledRow(false)
		await expect(assertNotarizeModuleEnabled()).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: NOTARIZE_MODULE_DISABLED_MESSAGE,
		})
	})

	it("assertNotarizeModuleEnabled resolves when enabled", async () => {
		mockEnabledRow(true)
		await expect(assertNotarizeModuleEnabled()).resolves.toBeUndefined()
	})
})
