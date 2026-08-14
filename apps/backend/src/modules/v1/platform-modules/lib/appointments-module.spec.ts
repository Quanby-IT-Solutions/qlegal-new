import { db } from "@/common/database/database.client"

import {
	APPOINTMENTS_MODULE_DISABLED_MESSAGE,
	assertAppointmentsModuleEnabled,
	isAppointmentsModuleEnabled,
} from "./appointments-module"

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
		appointmentsEnabled: "appointmentsEnabled",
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

describe("appointments-module", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("isAppointmentsModuleEnabled returns false when row missing", async () => {
		mockEnabledRow(undefined)
		await expect(isAppointmentsModuleEnabled()).resolves.toBe(false)
	})

	it("assertAppointmentsModuleEnabled throws when disabled", async () => {
		mockEnabledRow(false)
		await expect(assertAppointmentsModuleEnabled()).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: APPOINTMENTS_MODULE_DISABLED_MESSAGE,
		})
	})

	it("assertAppointmentsModuleEnabled resolves when enabled", async () => {
		mockEnabledRow(true)
		await expect(assertAppointmentsModuleEnabled()).resolves.toBeUndefined()
	})
})
