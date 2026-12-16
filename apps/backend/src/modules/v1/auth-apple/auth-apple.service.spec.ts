import { ORPCError } from "@orpc/server"

import { accounts } from "@repo/db/schema"

import { AuthAppleService } from "./auth-apple.service"

let mockRows: unknown[] = []
const mockUpdates: Array<Record<string, unknown>> = []

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: () => {
			const node: Record<string, unknown> = {}
			node.from = (table: unknown) => {
				expect(table).toBe(accounts)
				return node
			}
			node.where = () => node
			node.limit = async () => mockRows
			return node
		},
		update: (table: unknown) => {
			expect(table).toBe(accounts)
			const node: Record<string, unknown> = {}
			node.set = (values: Record<string, unknown>) => {
				mockUpdates.push(values)
				return node
			}
			node.where = async () => undefined
			return node
		},
	},
}))

const jwt = (claims: Record<string, unknown>) =>
	`h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`

describe("AuthAppleService.storeAuthorization", () => {
	const fetchMock = jest.fn()
	const realFetch = global.fetch
	const rateLimit = { check: jest.fn() }
	const saved = { id: process.env.APPLE_CLIENT_ID, secret: process.env.APPLE_CLIENT_SECRET }
	const service = () => new AuthAppleService(rateLimit as never)
	const apple = (claims: Record<string, unknown>) =>
		fetchMock.mockResolvedValue({
			ok: true,
			status: 200,
			json: async () => ({ refresh_token: "r-token", id_token: jwt(claims) }),
		})

	beforeEach(() => {
		mockRows = [{ accountId: "001.apple.sub" }]
		mockUpdates.length = 0
		fetchMock.mockReset()
		rateLimit.check.mockReset()
		global.fetch = fetchMock as unknown as typeof fetch
		process.env.APPLE_CLIENT_ID = "com.quanbyit.qlegal"
		process.env.APPLE_CLIENT_SECRET = "jwt-secret-value"
	})
	afterAll(() => {
		global.fetch = realFetch
		process.env.APPLE_CLIENT_ID = saved.id
		process.env.APPLE_CLIENT_SECRET = saved.secret
	})

	it("stores the refresh token on the user's Apple account", async () => {
		apple({ sub: "001.apple.sub", aud: "com.quanbyit.qlegal" })

		await service().storeAuthorization("u1", "the-code")

		expect(mockUpdates).toHaveLength(1)
		expect(mockUpdates[0]).toMatchObject({ refreshToken: "r-token" })
		expect(rateLimit.check).toHaveBeenCalledWith(
			"apple-authorization:u1",
			expect.objectContaining({ failClosed: true })
		)
	})

	it("refuses with 403 when the code belongs to another Apple user", async () => {
		apple({ sub: "someone-else", aud: "com.quanbyit.qlegal" })
		await expect(service().storeAuthorization("u1", "c")).rejects.toMatchObject({
			code: "FORBIDDEN",
		})
		expect(mockUpdates).toHaveLength(0)
	})

	it("refuses with 403 when the audience is not the bundle id", async () => {
		apple({ sub: "001.apple.sub", aud: "com.other.app" })
		await expect(service().storeAuthorization("u1", "c")).rejects.toMatchObject({
			code: "FORBIDDEN",
		})
		expect(mockUpdates).toHaveLength(0)
	})

	it("refuses with 403 when the user has no Apple account, without calling Apple", async () => {
		mockRows = []
		await expect(service().storeAuthorization("u1", "c")).rejects.toMatchObject({
			code: "FORBIDDEN",
		})
		expect(fetchMock).not.toHaveBeenCalled()
	})

	it("answers 400 when Apple rejects the code", async () => {
		fetchMock.mockResolvedValue({ ok: false, status: 400, json: async () => ({}) })
		await expect(service().storeAuthorization("u1", "bad")).rejects.toMatchObject({
			code: "BAD_REQUEST",
		})
		expect(mockUpdates).toHaveLength(0)
	})

	it("is a safe 404 with no Apple call and no write when Apple sign-in is not configured", async () => {
		delete process.env.APPLE_CLIENT_ID
		const error = await service()
			.storeAuthorization("u1", "c")
			.catch((e: unknown) => e)
		expect(error).toBeInstanceOf(ORPCError)
		expect((error as ORPCError<string, unknown>).code).toBe("NOT_FOUND")
		expect(fetchMock).not.toHaveBeenCalled()
		expect(mockUpdates).toHaveLength(0)
	})
})
