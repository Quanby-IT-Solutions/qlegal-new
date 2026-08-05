import type { INestApplication } from "@nestjs/common"
import request from "supertest"
import type { App } from "supertest/types"

import { db } from "@/common/database/database.client"
import { HealthController } from "@/modules/v1/health/health.controller"
import { HealthService } from "@/modules/v1/health/health.service"

import { createFocusedE2eApp } from "./e2e-app"

jest.mock("@thallesp/nestjs-better-auth", () => ({
	AllowAnonymous: () => () => undefined,
	Session: () => () => undefined,
	OptionalAuth: () => () => undefined,
	AuthModule: {
		forRoot: () => ({
			module: class MockAuthModule {},
			providers: [],
			exports: [],
		}),
	},
}))

jest.mock("@/config/env.config", () => ({
	env: {
		NODE_ENV: "test",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		execute: jest.fn(),
		select: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
		delete: jest.fn(),
		transaction: jest.fn(),
	},
}))

const mockDb = db as unknown as {
	execute: jest.Mock
}

const HEALTH_ENDPOINT = "/api/v1/health"
const LIVE_ENDPOINT = "/api/v1/health/live"
const READY_ENDPOINT = "/api/v1/health/ready"

describe("Health (e2e)", () => {
	let app: INestApplication<App>

	beforeEach(async () => {
		jest.clearAllMocks()
		const created = await createFocusedE2eApp({
			controllers: [HealthController],
			providers: [HealthService],
			includeOrpc: false,
		})
		app = created.app
	})

	afterEach(async () => {
		await app.close()
	})

	it("returns 200 for liveness without checking the database", async () => {
		const response = await request(app.getHttpServer()).get(LIVE_ENDPOINT).expect(200)

		expect(response.body).toMatchObject({
			status: "ok",
			environment: "test",
		})
		expect(mockDb.execute).not.toHaveBeenCalled()
	})

	it("returns 200 with ok status when readiness database check succeeds", async () => {
		mockDb.execute.mockResolvedValueOnce([{ "?column?": 1 }])

		const response = await request(app.getHttpServer()).get(READY_ENDPOINT).expect(200)

		expect(response.body).toMatchObject({
			status: "ok",
			checks: {
				database: { status: "up" },
			},
		})
		expect(typeof response.body.uptime).toBe("number")
		expect(response.body.timestamp).toEqual(expect.any(String))
		expect(response.body.version).toEqual(expect.any(String))
		expect(response.body.environment).toBe("test")
	})

	it("returns 503 when readiness database check fails", async () => {
		mockDb.execute.mockRejectedValueOnce(new Error("connection refused"))

		const response = await request(app.getHttpServer()).get(READY_ENDPOINT).expect(503)

		expect(response.body).toMatchObject({
			status: "error",
			checks: {
				database: {
					status: "down",
					message: "database unavailable",
				},
			},
		})
	})

	it("keeps legacy /health as a readiness alias with 503 on failure", async () => {
		mockDb.execute.mockRejectedValueOnce(new Error("connection refused"))

		const response = await request(app.getHttpServer()).get(HEALTH_ENDPOINT).expect(503)

		expect(response.body).toMatchObject({
			status: "error",
			checks: {
				database: { status: "down" },
			},
		})
	})

	it("returns 200 on legacy /health when the database is up", async () => {
		mockDb.execute.mockResolvedValueOnce([{ "?column?": 1 }])

		const response = await request(app.getHttpServer()).get(HEALTH_ENDPOINT).expect(200)

		expect(response.body).toMatchObject({
			status: "ok",
			checks: {
				database: { status: "up" },
			},
		})
	})
})
