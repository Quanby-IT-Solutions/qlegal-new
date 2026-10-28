import { db } from "@/common/database/database.client"

import {
	isQueuedSignerAdmissionEnabled,
	QUEUED_SIGNER_ADMISSION_DISABLED_MESSAGE,
} from "./queued-signer-admission-module"

jest.mock("@repo/db/schema", () => ({
	platformModuleFlags: {
		id: "id",
		queuedSignerAdmissionEnabled: "queuedSignerAdmissionEnabled",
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

describe("queued-signer-admission-module", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("defaults to disabled when the row is missing", async () => {
		mockEnabledRow(undefined)
		await expect(isQueuedSignerAdmissionEnabled()).resolves.toBe(false)
	})

	it("returns false when the flag is off", async () => {
		mockEnabledRow(false)
		await expect(isQueuedSignerAdmissionEnabled()).resolves.toBe(false)
	})

	it("returns true when the flag is on", async () => {
		mockEnabledRow(true)
		await expect(isQueuedSignerAdmissionEnabled()).resolves.toBe(true)
	})

	it("exports a stable disabled message for API rejection", () => {
		expect(QUEUED_SIGNER_ADMISSION_DISABLED_MESSAGE).toMatch(/disabled by the platform/i)
	})
})
