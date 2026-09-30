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

const { IntegrationApiKeyGuard, RequireIntegrationScope } =
	require("./integration-api-key.guard") as typeof import("./integration-api-key.guard")
const { hashIntegrationApiKey } =
	require("./lib/integration-api-key") as typeof import("./lib/integration-api-key")

describe("IntegrationApiKeyGuard", () => {
	class DefaultScopeController {
		handler() {}
	}

	@RequireIntegrationScope("notarization")
	class NotarizationController {
		handler() {}
	}

	function makeContext(
		req: Record<string, unknown>,
		controller: new () => { handler: () => void } = DefaultScopeController
	) {
		return {
			switchToHttp: () => ({
				getRequest: () => req,
			}),
			getHandler: () => controller.prototype.handler,
			getClass: () => controller,
		} as unknown as ExecutionContext
	}

	beforeEach(() => {
		jest.clearAllMocks()
		mockLimit.mockResolvedValue([])
	})

	it("rejects missing API key", async () => {
		const rateLimit = { check: jest.fn() }
		const guard = new IntegrationApiKeyGuard(rateLimit as never, new Reflector())
		await expect(guard.canActivate(makeContext({ headers: {} }))).rejects.toBeInstanceOf(
			UnauthorizedException
		)
		expect(rateLimit.check).not.toHaveBeenCalled()
	})

	it("rejects unknown key", async () => {
		mockLimit.mockResolvedValueOnce([])
		const rateLimit = { check: jest.fn() }
		const guard = new IntegrationApiKeyGuard(rateLimit as never, new Reflector())
		await expect(
			guard.canActivate(makeContext({ headers: { authorization: "Bearer qleg_live_missing" } }))
		).rejects.toThrow(/Invalid or revoked/)
	})

	it("rejects revoked and expired keys", async () => {
		const rateLimit = { check: jest.fn() }
		const guard = new IntegrationApiKeyGuard(rateLimit as never, new Reflector())

		mockLimit.mockResolvedValueOnce([
			{
				id: "k1",
				name: "Revoked",
				scopes: ["enps:read"],
				revokedAt: new Date(),
				expiresAt: null,
			},
		])
		await expect(
			guard.canActivate(makeContext({ headers: { "x-api-key": "qleg_live_revoked" } }))
		).rejects.toThrow(/Invalid or revoked/)

		mockLimit.mockResolvedValueOnce([
			{
				id: "k2",
				name: "Expired",
				scopes: ["enps:read"],
				revokedAt: null,
				expiresAt: new Date(Date.now() - 60_000),
			},
		])
		await expect(
			guard.canActivate(makeContext({ headers: { "x-api-key": "qleg_live_expired" } }))
		).rejects.toThrow(/expired/i)
	})

	it("accepts a valid key, rate-limits, and attaches context", async () => {
		const plaintext = "qleg_live_validkeyvalue123456789012"
		mockLimit.mockResolvedValueOnce([
			{
				id: "k-ok",
				name: "Partner",
				scopes: ["enps:read"],
				revokedAt: null,
				expiresAt: null,
			},
		])
		const rateLimit = { check: jest.fn().mockResolvedValue(undefined) }
		const guard = new IntegrationApiKeyGuard(rateLimit as never, new Reflector())
		const req: Record<string, unknown> = {
			headers: { authorization: `Bearer ${plaintext}` },
		}

		await expect(guard.canActivate(makeContext(req))).resolves.toBe(true)
		expect(rateLimit.check).toHaveBeenCalledWith(
			"integration-api-key:k-ok",
			expect.objectContaining({ limit: 120, failClosed: true })
		)
		expect(req.integrationApiKey).toEqual({
			id: "k-ok",
			name: "Partner",
			scopes: ["enps:read"],
		})
		expect(hashIntegrationApiKey(plaintext)).toHaveLength(64)
	})

	it("enforces the scope declared with RequireIntegrationScope", async () => {
		const rateLimit = { check: jest.fn().mockResolvedValue(undefined) }
		const guard = new IntegrationApiKeyGuard(rateLimit as never, new Reflector())
		const key = { id: "k-n", name: "DMS", revokedAt: null, expiresAt: null }

		mockLimit.mockResolvedValueOnce([{ ...key, scopes: ["enps:read"] }])
		await expect(
			guard.canActivate(
				makeContext({ headers: { "x-api-key": "qleg_live_x" } }, NotarizationController)
			)
		).rejects.toThrow(/notarization/)

		mockLimit.mockResolvedValueOnce([{ ...key, scopes: ["notarization"] }])
		await expect(
			guard.canActivate(
				makeContext({ headers: { "x-api-key": "qleg_live_x" } }, NotarizationController)
			)
		).resolves.toBe(true)
	})
})
