import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

import {
	assertPaymentsModuleEnabled,
	isPaymentsModuleEnabled,
	PAYMENTS_MODULE_DISABLED_MESSAGE,
} from "./payments-module"

const mutableEnv = env as {
	NODE_ENV: string
	MEETING_PAYMENT_DEV_SKIP: string | undefined
	LOAD_TEST_MODE: string | undefined
}

jest.mock("@/config/env.config", () => ({
	env: {
		NODE_ENV: "test",
		MEETING_PAYMENT_DEV_SKIP: "false",
		LOAD_TEST_MODE: "false",
	},
}))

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
		paymentsEnabled: "paymentsEnabled",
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

describe("payments-module", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		mutableEnv.NODE_ENV = "test"
		mutableEnv.MEETING_PAYMENT_DEV_SKIP = "false"
		mutableEnv.LOAD_TEST_MODE = "false"
	})

	it("isPaymentsModuleEnabled returns false when row missing", async () => {
		mockEnabledRow(undefined)
		await expect(isPaymentsModuleEnabled()).resolves.toBe(false)
	})

	it("assertPaymentsModuleEnabled throws when disabled", async () => {
		mockEnabledRow(false)
		await expect(assertPaymentsModuleEnabled()).rejects.toMatchObject({
			code: "SERVICE_UNAVAILABLE",
			message: PAYMENTS_MODULE_DISABLED_MESSAGE,
		})
	})

	it("assertPaymentsModuleEnabled resolves when enabled", async () => {
		mockEnabledRow(true)
		await expect(assertPaymentsModuleEnabled()).resolves.toBeUndefined()
	})

	it("treats payments as enabled when local dev payment skip is enabled", async () => {
		mutableEnv.NODE_ENV = "development"
		mutableEnv.MEETING_PAYMENT_DEV_SKIP = "true"
		mockEnabledRow(false)

		await expect(isPaymentsModuleEnabled()).resolves.toBe(true)
	})
})
