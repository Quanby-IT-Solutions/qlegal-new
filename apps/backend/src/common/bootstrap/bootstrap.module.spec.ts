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
		jest.doMock("./platform-bootstrap.service", () => ({
			PlatformBootstrapService: class PlatformBootstrapService {},
		}))

		return require("./bootstrap.module") as typeof import("./bootstrap.module")
	}

	it("registers platform bootstrap only in production when operator passwords are unset", () => {
		const { BootstrapModule } = loadBootstrapModule("production")
		const { PlatformBootstrapService } = require("./platform-bootstrap.service") as {
			PlatformBootstrapService: unknown
		}

		expect(Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, BootstrapModule)).toEqual([])
		expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, BootstrapModule)).toEqual([
			PlatformBootstrapService,
		])
		expect(Reflect.getMetadata(MODULE_METADATA.IMPORTS, BootstrapModule)).toEqual([])
	})

	it("registers the bootstrap service in production when a warehouse password is set", () => {
		jest.doMock("@/config/env.config", () => ({
			env: { NODE_ENV: "production", DEV_WAREHOUSE_PASSWORD: "staging-secret-password" },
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
		jest.doMock("./platform-bootstrap.service", () => ({
			PlatformBootstrapService: class PlatformBootstrapService {},
		}))

		const { BootstrapModule } = require("./bootstrap.module") as typeof import("./bootstrap.module")
		const { DevAdminBootstrapService } = require("./dev-admin-bootstrap.service") as {
			DevAdminBootstrapService: unknown
		}
		const { PlatformBootstrapService } = require("./platform-bootstrap.service") as {
			PlatformBootstrapService: unknown
		}

		expect(Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, BootstrapModule)).toEqual([])
		expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, BootstrapModule)).toEqual([
			PlatformBootstrapService,
			DevAdminBootstrapService,
		])
	})

	it("registers the bootstrap controller and service outside production", () => {
		const { BootstrapModule } = loadBootstrapModule("development")
		const { DevAdminController } = require("./dev-admin.controller") as {
			DevAdminController: unknown
		}
		const { DevAdminBootstrapService } = require("./dev-admin-bootstrap.service") as {
			DevAdminBootstrapService: unknown
		}
		const { PlatformBootstrapService } = require("./platform-bootstrap.service") as {
			PlatformBootstrapService: unknown
		}
		const { SessionModule } = require("@/common/session/session.module") as {
			SessionModule: unknown
		}

		expect(Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, BootstrapModule)).toEqual([
			DevAdminController,
		])
		expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, BootstrapModule)).toEqual([
			PlatformBootstrapService,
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

describe("platform-bootstrap.service", () => {
	it("upserts both tenant platform rows required by auth foreign keys", () => {
		const source = readFileSync(join(__dirname, "platform-bootstrap.service.ts"), "utf8")

		expect(source).toContain('id: "qlegal"')
		expect(source).toContain('id: "notarioph"')
		expect(source).toContain("onConflictDoUpdate")
		expect(source).toContain("target: platforms.id")
		expect(source).toContain("deletedAt: null")
	})
})

describe("dev-admin-bootstrap.service (ATH-1)", () => {
	it("loads operator passwords from env and never embeds literals", () => {
		const source = readFileSync(join(__dirname, "dev-admin-bootstrap.service.ts"), "utf8")
		expect(source).toMatch(/DEV_ADMIN_PASSWORD/)
		expect(source).toMatch(/DEV_SUPER_ADMIN_PASSWORD/)
		expect(source).toMatch(/DEV_WAREHOUSE_PASSWORD/)
		expect(source).toMatch(/hashPassword/)
		expect(source).not.toMatch(/loaded in production — skipping/)
		expect(source).not.toMatch(/admin12345/)
		expect(source).not.toMatch(/superadmin12345/)
		expect(source).not.toMatch(/Alyssa7719/)
	})

	it("syncs operator accounts directly through the database instead of HTTP sign-up", () => {
		const source = readFileSync(join(__dirname, "dev-admin-bootstrap.service.ts"), "utf8")
		expect(source).not.toMatch(/fetch\(/)
		expect(source).toMatch(/onConflictDoUpdate/)
		expect(source).toMatch(/deletedAt: null/)
	})
})
