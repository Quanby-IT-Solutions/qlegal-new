import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { MODULE_METADATA } from "@nestjs/common/constants"

describe("ATH-2: admin MFA bypass removed", () => {
	const dir = __dirname

	it("does not ship markAdminSessionVerified or the admin-session HTTP controller", () => {
		const serviceSource = readFileSync(join(dir, "email-mfa.service.ts"), "utf8")
		expect(serviceSource).not.toMatch(/markAdminSessionVerified/)
		expect(serviceSource).not.toMatch(/admin-session/)

		expect(existsSync(join(dir, "email-mfa.http.controller.ts"))).toBe(false)

		const moduleSource = readFileSync(join(dir, "email-mfa.module.ts"), "utf8")
		expect(moduleSource).not.toMatch(/EmailMfaHttpController/)
		expect(moduleSource).not.toMatch(/admin-session/)
		expect(moduleSource).toMatch(/EmailMfaController/)
	})

	it("registers only the oRPC EmailMfaController", () => {
		jest.resetModules()
		jest.doMock("@/services/email/email-adapter.provider", () => ({
			emailAdapterProvider: { provide: "EMAIL_ADAPTER", useValue: {} },
		}))
		jest.doMock("./email-mfa.service", () => ({
			EmailMfaService: class EmailMfaService {},
		}))
		jest.doMock("./email-mfa.controller", () => ({
			EmailMfaController: class EmailMfaController {},
		}))

		const { EmailMfaModule } = require("./email-mfa.module") as typeof import("./email-mfa.module")
		const { EmailMfaController } = require("./email-mfa.controller") as {
			EmailMfaController: unknown
		}

		expect(Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, EmailMfaModule)).toEqual([
			EmailMfaController,
		])
	})
})
