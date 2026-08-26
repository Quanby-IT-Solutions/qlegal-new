import { Logger } from "@nestjs/common"

import { env } from "@/config/env.config"

import {
	DoconchainAdapterService,
	describeDoconchainUrlForLog,
} from "./doconchain-adapter.service"

jest.mock("@/config/env.config", () => ({
	env: {
		DOCONCHAIN_LOG_SENSITIVE: "false" as string | undefined,
		NODE_ENV: "test",
	},
	doconchainDevMockOnFailure: () => false,
	doconchainOrgEmailFallback: () => undefined,
}))

const mutableEnv = env as {
	DOCONCHAIN_LOG_SENSITIVE: string | undefined
	NODE_ENV: string
}

function logSensitiveEnabled(service = new DoconchainAdapterService()): boolean {
	return service.isSensitiveLoggingEnabled()
}

describe("DoconchainAdapterService PRV-1 sensitive logging guard", () => {
	let warnSpy: jest.SpyInstance

	beforeEach(() => {
		jest.clearAllMocks()
		mutableEnv.DOCONCHAIN_LOG_SENSITIVE = "false"
		mutableEnv.NODE_ENV = "test"
		warnSpy = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)
	})

	afterEach(() => {
		warnSpy.mockRestore()
	})

	it("refuses DOCONCHAIN_LOG_SENSITIVE=true in production and warns once", () => {
		mutableEnv.DOCONCHAIN_LOG_SENSITIVE = "true"
		mutableEnv.NODE_ENV = "production"
		const service = new DoconchainAdapterService()

		expect(logSensitiveEnabled(service)).toBe(false)
		expect(logSensitiveEnabled(service)).toBe(false)
		expect(warnSpy).toHaveBeenCalledTimes(1)
		expect(warnSpy).toHaveBeenCalledWith(
			"DOCONCHAIN_LOG_SENSITIVE=true is set in production; refusing to log sensitive DocOnChain values."
		)
	})

	it("allows sensitive DocOnChain logging in development when explicitly enabled", () => {
		mutableEnv.DOCONCHAIN_LOG_SENSITIVE = "true"
		mutableEnv.NODE_ENV = "development"

		expect(logSensitiveEnabled()).toBe(true)
		expect(warnSpy).not.toHaveBeenCalled()
	})

	it.each(["production", "development", "test"])(
		"keeps sensitive DocOnChain logging disabled when the flag is unset in %s",
		nodeEnv => {
			mutableEnv.DOCONCHAIN_LOG_SENSITIVE = undefined
			mutableEnv.NODE_ENV = nodeEnv

			expect(logSensitiveEnabled()).toBe(false)
			expect(warnSpy).not.toHaveBeenCalled()
		}
	)

	it.each(["production", "development", "test"])(
		"keeps sensitive DocOnChain logging disabled when the flag is false in %s",
		nodeEnv => {
			mutableEnv.DOCONCHAIN_LOG_SENSITIVE = "false"
			mutableEnv.NODE_ENV = nodeEnv

			expect(logSensitiveEnabled()).toBe(false)
			expect(warnSpy).not.toHaveBeenCalled()
		}
	)
})

describe("describeDoconchainUrlForLog", () => {
	it("reports link shape without logging token values", () => {
		const summary = describeDoconchainUrlForLog(
			"https://stg-app.doconchain.com/project/email-document-status?token=secret&api_token=secret2&api=true&user_type=ENTERPRISE_API&signer_role=Signer&status=Deleted"
		)

		expect(summary).toEqual(
			expect.objectContaining({
				host: "stg-app.doconchain.com",
				path: "/project/email-document-status",
				isShort: false,
				hasApiTrue: true,
				hasToken: true,
				userType: "ENTERPRISE_API",
				signerRole: "Signer",
				status: "Deleted",
			})
		)
		expect(summary.url).not.toContain("secret")
		expect(summary.url).not.toContain("api_token=")
		expect(summary.url).not.toContain("token=")
	})

	it("marks DocOnChain short links as opaque links without visible token params", () => {
		const summary = describeDoconchainUrlForLog("https://link.doconchain.com/8Pcv3QJh")

		expect(summary).toEqual(
			expect.objectContaining({
				host: "link.doconchain.com",
				path: "/8Pcv3QJh",
				isShort: true,
				hasApiTrue: false,
				hasToken: false,
			})
		)
	})
})
