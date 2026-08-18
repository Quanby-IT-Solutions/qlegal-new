import { MODULE_METADATA } from "@nestjs/common/constants"
import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("BootstrapModule env gating (ATH-1)", () => {
	afterEach(() => {
		jest.resetModules()
		jest.clearAllMocks()
	})

	function loadBootstrapModule(nodeEnv: "production" | "development" | "test") {
		jest.doMock("@/config/env.config", () => ({
			env: { NODE_ENV: nodeEnv },
		}))
		jest.doMock("@/common/session/session.module", () => ({
			SessionModule: class SessionModule {},
		}))
		jest.doMock("./dev-admin-bootstrap.service", () => ({
			DevAdminBootstrapService: class DevAdminBootstrapService {},
		}))
		jest.doMock("./dev-admin.controller", () => ({
			DevAdminController: class DevAdminController {},
		}))

		return require("./bootstrap.module") as typeof import("./bootstrap.module")
	}

	it("registers no controllers or providers in production", () => {
		const { BootstrapModule } = loadBootstrapModule("production")

		expect(Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, BootstrapModule)).toEqual([])
		expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, BootstrapModule)).toEqual([])
		expect(Reflect.getMetadata(MODULE_METADATA.IMPORTS, BootstrapModule)).toEqual([])
	})

	it("registers the bootstrap controller and service outside production", () => {
		const { BootstrapModule } = loadBootstrapModule("development")
		const { DevAdminController } = require("./dev-admin.controller") as {
			DevAdminController: unknown
		}
		const { DevAdminBootstrapService } = require("./dev-admin-bootstrap.service") as {
			DevAdminBootstrapService: unknown
		}
		const { SessionModule } = require("@/common/session/session.module") as {
			SessionModule: unknown
		}

		expect(Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, BootstrapModule)).toEqual([
			DevAdminController,
		])
		expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, BootstrapModule)).toEqual([
			DevAdminBootstrapService,
		])
		expect(Reflect.getMetadata(MODULE_METADATA.IMPORTS, BootstrapModule)).toEqual([SessionModule])
	})
})

describe("dev-admin.constants (ATH-1)", () => {
	it("does not contain committed password literals", () => {
		const source = readFileSync(join(__dirname, "dev-admin.constants.ts"), "utf8")
		expect(source).not.toMatch(/admin12345/)
		expect(source).not.toMatch(/superadmin12345/)
		expect(source).not.toMatch(/PASSWORD\s*=\s*"/)
	})
})

describe("dev-admin-bootstrap.service (ATH-1)", () => {
	it("loads operator passwords from env and never embeds literals", () => {
		const source = readFileSync(join(__dirname, "dev-admin-bootstrap.service.ts"), "utf8")
		expect(source).toMatch(/DEV_ADMIN_PASSWORD/)
		expect(source).toMatch(/DEV_SUPER_ADMIN_PASSWORD/)
		expect(source).toMatch(/hashPassword/)
		expect(source).not.toMatch(/admin12345/)
		expect(source).not.toMatch(/superadmin12345/)
	})

	it("syncs operator accounts directly through the database instead of HTTP sign-up", () => {
		const source = readFileSync(join(__dirname, "dev-admin-bootstrap.service.ts"), "utf8")
		expect(source).not.toMatch(/fetch\(/)
		expect(source).toMatch(/onConflictDoUpdate/)
		expect(source).toMatch(/deletedAt: null/)
	})
})
