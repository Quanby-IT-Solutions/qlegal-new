import type { INestApplication } from "@nestjs/common"

import { setupSwagger } from "./swagger.config"

const apiReference = jest.fn(() => "scalar-handler")
const generate = jest.fn(async () => ({ openapi: "3.1.0" }))
const mergeBetterAuthSchema = jest.fn(async (doc: unknown) => doc)

jest.mock("@scalar/nestjs-api-reference", () => ({
	apiReference: (options: unknown) => (apiReference as jest.Mock)(options),
}))

jest.mock("@orpc/openapi", () => ({
	OpenAPIGenerator: jest.fn().mockImplementation(() => ({ generate })),
}))

jest.mock("@orpc/zod/zod4", () => ({
	ZodToJsonSchemaConverter: jest.fn(),
}))

jest.mock("@/config/api-versions.config", () => ({
	API_VERSIONS: {
		v1: { contract: { ping: "pong" } },
	},
	getVersionKeys: () => ["v1"],
}))

jest.mock("@/utils/openapi", () => ({
	mergeBetterAuthSchema: (doc: unknown, version: unknown) =>
		(mergeBetterAuthSchema as jest.Mock)(doc, version),
}))

jest.mock("@/config/env.config", () => ({
	// The factory is hoisted before this module's variables are initialized.
	env: { NODE_ENV: "development" },
}))

const { env: mockEnv } = jest.requireMock("@/config/env.config") as {
	env: { NODE_ENV: string }
}

function createMockApp(): INestApplication {
	const adapter = {
		get: jest.fn(),
	}
	return {
		getHttpAdapter: jest.fn(() => adapter),
		use: jest.fn(),
	} as unknown as INestApplication
}

describe("setupSwagger", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		mockEnv.NODE_ENV = "development"
	})

	it("does not register docs or specs in production", async () => {
		mockEnv.NODE_ENV = "production"
		const app = createMockApp()

		await setupSwagger(app)

		expect(app.getHttpAdapter().get).not.toHaveBeenCalled()
		expect(app.use).not.toHaveBeenCalled()
	})

	it("registers versioned docs outside production", async () => {
		const app = createMockApp()

		await setupSwagger(app)

		expect(app.getHttpAdapter().get).toHaveBeenCalledWith("/api/v1/spec.json", expect.any(Function))
		expect(app.use).toHaveBeenCalledWith("/api/v1/docs", "scalar-handler")
	})
})
