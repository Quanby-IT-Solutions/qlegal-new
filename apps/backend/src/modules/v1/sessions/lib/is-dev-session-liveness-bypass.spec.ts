import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import { isKycBypassed } from "@/modules/v1/auth-profile/lib/kyc-bypass"

import { isDevSessionLivenessBypass } from "./is-dev-session-liveness-bypass"

jest.mock("@repo/db/schema", () => {
	const table = new Proxy({}, { get: (_target, property) => String(property) })
	return { users: table }
})

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn() },
}))

jest.mock("@/config/env.config", () => ({
	env: {
		NODE_ENV: "test",
		SESSION_DEV_RELAX_IDENTITY: undefined as string | undefined,
		SESSION_DEV_LIVENESS_BYPASS_EMAILS: undefined as string | undefined,
	},
}))

jest.mock("@/modules/v1/auth-profile/lib/kyc-bypass", () => ({
	isKycBypassed: jest.fn(),
}))

const mockDb = db as unknown as { select: jest.Mock }
const mockEnv = env as {
	NODE_ENV: string
	SESSION_DEV_RELAX_IDENTITY?: string
	SESSION_DEV_LIVENESS_BYPASS_EMAILS?: string
}
const mockKycBypassed = isKycBypassed as jest.Mock

function mockSelectEmail(email: string | null) {
	const limit = jest
		.fn()
		.mockResolvedValue(email === null || email === undefined ? [] : [{ email }])
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
}

describe("isDevSessionLivenessBypass", () => {
	beforeEach(() => {
		mockDb.select.mockReset()
		mockKycBypassed.mockReset().mockResolvedValue(false)
		mockEnv.NODE_ENV = "test"
		mockEnv.SESSION_DEV_RELAX_IDENTITY = undefined
		mockEnv.SESSION_DEV_LIVENESS_BYPASS_EMAILS = undefined
	})

	it("is true in production when users.kyc_bypass is set", async () => {
		mockEnv.NODE_ENV = "production"
		mockKycBypassed.mockResolvedValue(true)
		await expect(isDevSessionLivenessBypass("user-1")).resolves.toBe(true)
		expect(mockDb.select).not.toHaveBeenCalled()
	})

	it("is false outside development when kyc_bypass is off even with relax flags", async () => {
		mockEnv.NODE_ENV = "production"
		mockEnv.SESSION_DEV_RELAX_IDENTITY = "true"
		mockEnv.SESSION_DEV_LIVENESS_BYPASS_EMAILS = "dev@example.com"
		await expect(isDevSessionLivenessBypass("user-1")).resolves.toBe(false)
		expect(mockDb.select).not.toHaveBeenCalled()
	})

	it("is true in development when SESSION_DEV_RELAX_IDENTITY=true", async () => {
		mockEnv.NODE_ENV = "development"
		mockEnv.SESSION_DEV_RELAX_IDENTITY = "true"
		await expect(isDevSessionLivenessBypass("user-1")).resolves.toBe(true)
		expect(mockDb.select).not.toHaveBeenCalled()
	})

	it("is true in development when the user email is listed", async () => {
		mockEnv.NODE_ENV = "development"
		mockEnv.SESSION_DEV_LIVENESS_BYPASS_EMAILS = "Dev@Example.com, other@example.com"
		mockSelectEmail("dev@example.com")
		await expect(isDevSessionLivenessBypass("user-1")).resolves.toBe(true)
	})

	it("is false in development when the email is not listed", async () => {
		mockEnv.NODE_ENV = "development"
		mockEnv.SESSION_DEV_LIVENESS_BYPASS_EMAILS = "allowed@example.com"
		mockSelectEmail("other@example.com")
		await expect(isDevSessionLivenessBypass("user-1")).resolves.toBe(false)
	})
})
