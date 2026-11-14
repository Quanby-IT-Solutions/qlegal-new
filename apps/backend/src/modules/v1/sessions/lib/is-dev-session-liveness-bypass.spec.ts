import { readFileSync } from "node:fs"
import { join } from "node:path"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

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

const mockDb = db as unknown as { select: jest.Mock }
const mockEnv = env as {
	NODE_ENV: string
	SESSION_DEV_RELAX_IDENTITY?: string
	SESSION_DEV_LIVENESS_BYPASS_EMAILS?: string
}

function mockSelectEmail(email: string | null) {
	const limit = jest.fn().mockResolvedValue(email == null ? [] : [{ email }])
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
}

describe("isDevSessionLivenessBypass", () => {
	beforeEach(() => {
		mockDb.select.mockReset()
		mockEnv.NODE_ENV = "test"
		mockEnv.SESSION_DEV_RELAX_IDENTITY = undefined
		mockEnv.SESSION_DEV_LIVENESS_BYPASS_EMAILS = undefined
	})

	it("never treats users.kyc_bypass as a liveness bypass (source guard)", () => {
		const source = readFileSync(join(__dirname, "is-dev-session-liveness-bypass.ts"), "utf8")
		expect(source).not.toMatch(/isKycBypassed/)
		expect(source).not.toMatch(/kyc-bypass/)
		expect(source).toMatch(/kyc_bypass.*does \*\*not\*\* skip liveness/)
	})

	it("is false outside development even with relax flags", async () => {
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
