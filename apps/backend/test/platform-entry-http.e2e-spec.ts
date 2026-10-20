/**
 * Scratch verification: does PlatformEntryGuard actually fire over real HTTP
 * when registered as an APP_GUARD, and does it let the entry flow through?
 */
import { Controller, Get, Post, Put, type INestApplication } from "@nestjs/common"
import { APP_FILTER, APP_GUARD } from "@nestjs/core"
import { Test } from "@nestjs/testing"
import request from "supertest"
import type { App } from "supertest/types"

import { configureE2eHttpApp } from "./e2e-app"

const termsAcceptedAt: { value: Date | null } = { value: null }

const mockLimit = jest.fn(async () => [{ termsAcceptedAt: termsAcceptedAt.value }])
const mockWhere = jest.fn(() => ({ limit: mockLimit }))
const mockFrom = jest.fn(() => ({ where: mockWhere }))
const mockSelect = jest.fn(() => ({ from: mockFrom }))

jest.mock("@/common/database/database.client", () => ({
	db: { select: mockSelect },
}))

const sessionRole: { value: string } = { value: "client" }

@Controller({ path: "appointments", version: "1" })
class ProbeAppointmentsController {
	@Get()
	list() {
		return { secret: "appointment-data" }
	}
}

@Controller({ path: "profile", version: "1" })
class ProbeProfileController {
	@Get("bootstrap")
	bootstrap() {
		return { ok: "bootstrap" }
	}

	@Post("me/accept-terms")
	acceptTerms() {
		return { ok: "accepted" }
	}

	@Put("me")
	updateProfile() {
		return { ok: "written" }
	}
}

describe("PlatformEntryGuard over HTTP", () => {
	let app: INestApplication<App>

	beforeAll(async () => {
		const { PlatformEntryGuard } = await import("@/shared/guards/platform-entry.guard")
		const { HttpExceptionFilter } = await import("@/common/filters/http-exception.filter")
		const moduleRef = await Test.createTestingModule({
			controllers: [ProbeAppointmentsController, ProbeProfileController],
			providers: [
				{ provide: APP_GUARD, useClass: PlatformEntryGuard },
				{ provide: APP_FILTER, useClass: HttpExceptionFilter },
			],
		}).compile()

		app = moduleRef.createNestApplication<INestApplication<App>>()
		configureE2eHttpApp(app)
		// Stand in for SessionContextMiddleware — must be registered before init().
		app.use((req: Record<string, unknown>, _res: unknown, next: () => void) => {
			req.qlegalSessionContext = {
				userId: "user-1",
				sessionId: "session-1",
				role: sessionRole.value,
			}
			next()
		})
		await app.init()
	})

	afterAll(async () => {
		await app?.close()
	})

	beforeEach(() => {
		termsAcceptedAt.value = null
		sessionRole.value = "client"
		jest.clearAllMocks()
	})

	it("403s a protected route and never returns the payload", async () => {
		const res = await request(app.getHttpServer()).get("/api/v1/appointments")
		expect(res.status).toBe(403)
		expect(JSON.stringify(res.body)).not.toContain("appointment-data")
	})

	it("200s the same route once terms are accepted", async () => {
		termsAcceptedAt.value = new Date("2026-01-01T00:00:00.000Z")
		const res = await request(app.getHttpServer()).get("/api/v1/appointments")
		expect(res.status).toBe(200)
		expect(res.body).toEqual({ secret: "appointment-data" })
	})

	it("lets the entry flow through while still unaccepted", async () => {
		await request(app.getHttpServer()).get("/api/v1/profile/bootstrap").expect(200)
		await request(app.getHttpServer()).post("/api/v1/profile/me/accept-terms").expect(201)
	})

	it("still blocks a profile write while unaccepted", async () => {
		await request(app.getHttpServer()).put("/api/v1/profile/me").expect(403)
	})

	it("lets a platform operator through", async () => {
		sessionRole.value = "admin"
		await request(app.getHttpServer()).get("/api/v1/appointments").expect(200)
	})
})
