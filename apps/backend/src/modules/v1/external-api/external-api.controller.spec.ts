import "reflect-metadata"

import { UnauthorizedException, type ExecutionContext } from "@nestjs/common"
import { Reflector } from "@nestjs/core"

const mockLimit = jest.fn()
const mockWhere = jest.fn(() => ({ limit: mockLimit }))
const mockFrom = jest.fn(() => ({ where: mockWhere }))
const mockSelect = jest.fn(() => ({ from: mockFrom }))
const mockSet = jest.fn(() => ({
	where: jest.fn(() => Promise.resolve()),
}))
const mockUpdate = jest.fn(() => ({ set: mockSet }))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: mockSelect,
		update: mockUpdate,
	},
}))

jest.mock("@repo/db/schema", () => ({
	integrationApiKeys: {
		id: "id",
		name: "name",
		scopes: "scopes",
		revokedAt: "revoked_at",
		expiresAt: "expires_at",
		keyHash: "key_hash",
		lastUsedAt: "last_used_at",
		updatedAt: "updated_at",
	},
}))

jest.mock("drizzle-orm", () => ({
	and: jest.fn((...args: unknown[]) => args),
	eq: jest.fn((...args: unknown[]) => args),
	gt: jest.fn((...args: unknown[]) => args),
	isNull: jest.fn((...args: unknown[]) => args),
	or: jest.fn((...args: unknown[]) => args),
}))

jest.mock("@orpc/nest", () => ({
	Implement: () => () => undefined,
}))

jest.mock("@/config/api-versions.config", () => ({
	v1: {
		externalApi: {
			listEnps: {},
			getEnp: {},
			listEnterpriseClients: {},
			getEnterpriseClient: {},
			listQreditUsage: {},
			getQreditUsageSummary: {},
			listEnpTaxStatus: {},
		},
	},
}))

/** Avoid loading external-api.service → @repo/contracts (ESM) and the real database. */
jest.mock("./external-api.service", () => ({
	ExternalApiService: class ExternalApiService {},
}))

const { ExternalApiController } =
	require("./external-api.controller") as typeof import("./external-api.controller")
const { IntegrationApiKeyGuard } =
	require("./integration-api-key.guard") as typeof import("./integration-api-key.guard")

type RouteHandler = (...args: never[]) => unknown

const MISSING_BILLING_SCOPE = {
	message: "API key missing required scope: billing:read",
	error: "Unauthorized",
	statusCode: 401,
}

describe("ExternalApiController integration scopes", () => {
	const rateLimit = { check: jest.fn().mockResolvedValue(undefined) }
	const guard = new IntegrationApiKeyGuard(rateLimit as never, new Reflector())

	function activate(handler: RouteHandler, scopes: string[]) {
		mockLimit.mockResolvedValueOnce([
			{
				id: "k-partner",
				name: "Partner",
				scopes,
				revokedAt: null,
				expiresAt: null,
			},
		])
		const context = {
			switchToHttp: () => ({
				getRequest: () => ({
					headers: { authorization: "Bearer qleg_live_partner" },
				}),
			}),
			getHandler: () => handler,
			getClass: () => ExternalApiController,
		} as unknown as ExecutionContext
		return guard.canActivate(context)
	}

	beforeEach(() => {
		jest.clearAllMocks()
		mockLimit.mockReset()
		mockLimit.mockResolvedValue([])
		rateLimit.check.mockResolvedValue(undefined)
	})

	it.each([
		["listEnterpriseClients", ExternalApiController.prototype.listEnterpriseClients],
		["getEnterpriseClient", ExternalApiController.prototype.getEnterpriseClient],
		["listEnpTaxStatus", ExternalApiController.prototype.listEnpTaxStatus],
	] as const)("rejects an enps:read key on %s with 401", async (_name, handler) => {
		const error = await activate(handler, ["enps:read"]).catch((caught: unknown) => caught)

		expect(error).toBeInstanceOf(UnauthorizedException)
		const unauthorized = error as UnauthorizedException
		expect(unauthorized.getStatus()).toBe(401)
		expect(unauthorized.message).toBe(MISSING_BILLING_SCOPE.message)
		expect(unauthorized.getResponse()).toEqual(MISSING_BILLING_SCOPE)
		expect(rateLimit.check).not.toHaveBeenCalled()
	})

	it.each([
		["listEnterpriseClients", ExternalApiController.prototype.listEnterpriseClients],
		["getEnterpriseClient", ExternalApiController.prototype.getEnterpriseClient],
		["listEnpTaxStatus", ExternalApiController.prototype.listEnpTaxStatus],
	] as const)("allows a billing:read key on %s", async (_name, handler) => {
		await expect(activate(handler, ["billing:read"])).resolves.toBe(true)
		expect(rateLimit.check).toHaveBeenCalledTimes(1)
	})

	it.each([
		["listEnps", ExternalApiController.prototype.listEnps],
		["getEnp", ExternalApiController.prototype.getEnp],
	] as const)("still accepts an enps:read key on %s", async (_name, handler) => {
		await expect(activate(handler, ["enps:read"])).resolves.toBe(true)
		expect(rateLimit.check).toHaveBeenCalledTimes(1)
	})
})
