import type { INestApplication } from "@nestjs/common"
import request from "supertest"
import type { App } from "supertest/types"

import { AdminController } from "@/modules/v1/admin/admin.controller"
import { AdminService } from "@/modules/v1/admin/admin.service"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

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

jest.mock("@/modules/v1/admin/admin.service", () => ({
	AdminService: class AdminService {
		getDashboardStats = jest.fn()
	},
}))

const ADMIN_DASHBOARD_ENDPOINT = "/api/v1/admin/dashboard"

describe("Auth / authorization (e2e)", () => {
	let app: INestApplication<App>

	beforeEach(async () => {
		const created = await createFocusedE2eApp({
			controllers: [AdminController],
			providers: [
				QlegalSessionGuard,
				RoleGuard,
				{
					provide: AdminService,
					useValue: {
						getDashboardStats: jest.fn().mockResolvedValue({}),
					},
				},
			],
		})
		app = created.app
	})

	afterEach(async () => {
		await app.close()
	})

	it("rejects unauthenticated access to a protected admin endpoint with 401", async () => {
		const response = await request(app.getHttpServer()).get(ADMIN_DASHBOARD_ENDPOINT).expect(401)

		expect(response.body).toMatchObject({
			success: false,
			error: {
				message: "Authentication required",
			},
		})
	})
})
