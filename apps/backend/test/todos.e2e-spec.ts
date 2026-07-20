import type { INestApplication } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import request from "supertest"
import type { App } from "supertest/types"

import { TodosController } from "@/modules/v1/examples/todos/todos.controller"
import { TodosService } from "@/modules/v1/examples/todos/todos.service"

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

jest.mock("@repo/db/schema", () => ({
	todos: {
		id: "id",
		title: "title",
		completed: "completed",
		authorId: "authorId",
		createdAt: "createdAt",
		updatedAt: "updatedAt",
	},
}))

const TODOS_BASE = "/api/v1/example/todos"

describe("Todos API (e2e)", () => {
	let app: INestApplication<App>
	const todosService = {
		findAll: jest.fn(),
		findOne: jest.fn(),
		create: jest.fn(),
		update: jest.fn(),
		delete: jest.fn(),
	}

	beforeEach(async () => {
		jest.clearAllMocks()
		const created = await createFocusedE2eApp({
			controllers: [TodosController],
			providers: [
				{
					provide: TodosService,
					useValue: todosService,
				},
			],
		})
		app = created.app
	})

	afterEach(async () => {
		await app.close()
	})

	it("returns 404 when todo is not found", async () => {
		todosService.findOne.mockRejectedValueOnce(
			new ORPCError("NOT_FOUND", { message: "Todo with ID 999999 not found" })
		)

		const response = await request(app.getHttpServer()).get(`${TODOS_BASE}/999999`).expect(404)

		expect(JSON.stringify(response.body)).toContain("999999")
	})

	it("rejects invalid create payload with a client error", async () => {
		const response = await request(app.getHttpServer()).post(TODOS_BASE).send({ title: "" })

		expect(response.status).toBeGreaterThanOrEqual(400)
		expect(response.status).toBeLessThan(500)
		expect(response.body).toBeDefined()
		expect(todosService.create).not.toHaveBeenCalled()
	})
})
