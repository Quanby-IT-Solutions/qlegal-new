import { Logger } from "@nestjs/common"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { env } from "@/config/env.config"

import { DoconchainAdapterService } from "./doconchain-adapter.service"

jest.mock("@/config/env.config", () => ({
	env: {
		NODE_ENV: "development",
		DOCONCHAIN_LOG_SENSITIVE: undefined,
		DOCONCHAIN_VERBOSE_LOGS: "false",
		DOCONCHAIN_API_URL: undefined,
		DOCONCHAIN_CLIENT_KEY: undefined,
		DOCONCHAIN_CLIENT_SECRET: undefined,
	},
	doconchainDevMockOnFailure: jest.fn(() => false),
	doconchainOrgEmailFallback: jest.fn(() => null),
}))

const mutableEnv = env as typeof env & {
	NODE_ENV: "development" | "production" | "test"
	DOCONCHAIN_LOG_SENSITIVE?: "true" | "false"
}

describe("PRV-1 sensitive logging guards", () => {
	let warnSpy: jest.SpyInstance

	beforeEach(() => {
		mutableEnv.NODE_ENV = "development"
		mutableEnv.DOCONCHAIN_LOG_SENSITIVE = undefined
		warnSpy = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)
	})

	afterEach(() => {
		warnSpy.mockRestore()
	})

	it("refuses DocOnChain sensitive logging in production and warns once", () => {
		mutableEnv.NODE_ENV = "production"
		mutableEnv.DOCONCHAIN_LOG_SENSITIVE = "true"
		const service = new DoconchainAdapterService()

		expect(service.isSensitiveLoggingEnabled()).toBe(false)
		expect(service.isSensitiveLoggingEnabled()).toBe(false)
		expect(warnSpy).toHaveBeenCalledTimes(1)
		expect(warnSpy).toHaveBeenCalledWith("DOCONCHAIN_LOG_SENSITIVE=true ignored in production")
	})

	it("allows DocOnChain sensitive logging only when explicitly enabled outside production", () => {
		const service = new DoconchainAdapterService()

		expect(service.isSensitiveLoggingEnabled()).toBe(false)
		mutableEnv.DOCONCHAIN_LOG_SENSITIVE = "false"
		expect(service.isSensitiveLoggingEnabled()).toBe(false)
		mutableEnv.DOCONCHAIN_LOG_SENSITIVE = "true"
		expect(service.isSensitiveLoggingEnabled()).toBe(true)
	})

	it("keeps OTP logging and MFA email fallback development-only", () => {
		const mfaSource = readFileSync(
			join(__dirname, "../../modules/v1/email-mfa/email-mfa.service.ts"),
			"utf8"
		)
		const verificationSource = readFileSync(
			join(__dirname, "../../modules/v1/email-verification/email-verification.service.ts"),
			"utf8"
		)

		expect(mfaSource).not.toContain('env.NODE_ENV !== "production"')
		expect(verificationSource).not.toContain('env.NODE_ENV !== "production"')
		expect(mfaSource.match(/env\.NODE_ENV === "development"/g)?.length ?? 0).toBeGreaterThanOrEqual(
			2
		)
		expect(verificationSource).toContain('env.NODE_ENV === "development"')
	})

	it("routes project provisioning sensitive checks through the adapter production guard", () => {
		const provisionSource = readFileSync(
			join(__dirname, "doconchain-project-provision.service.ts"),
			"utf8"
		)

		expect(provisionSource).not.toContain('env.DOCONCHAIN_LOG_SENSITIVE === "true"')
		expect(provisionSource.match(/this\.dc\.isSensitiveLoggingEnabled\(\)/g)?.length ?? 0).toBe(2)
	})
})
