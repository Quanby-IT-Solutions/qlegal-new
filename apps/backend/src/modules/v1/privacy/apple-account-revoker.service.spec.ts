import { accounts } from "@repo/db/schema"

import { AppleAccountRevoker } from "./apple-account-revoker.service"

let mockRows: unknown[] = []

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
	},
}))

describe("AppleAccountRevoker", () => {
	const fetchMock = jest.fn()
	const realFetch = global.fetch

	const savedEnv = { id: process.env.APPLE_CLIENT_ID, secret: process.env.APPLE_CLIENT_SECRET }

	beforeEach(() => {
		mockRows = []
		process.env.APPLE_CLIENT_ID = "com.quanbyit.qlegal.web"
		process.env.APPLE_CLIENT_SECRET = "jwt-secret-value"
		fetchMock.mockReset()
		global.fetch = fetchMock as unknown as typeof fetch
	})
	afterAll(() => {
		global.fetch = realFetch
		process.env.APPLE_CLIENT_ID = savedEnv.id
		process.env.APPLE_CLIENT_SECRET = savedEnv.secret
	})

	it("revokes the stored refresh token at Apple", async () => {
		mockRows = [{ refreshToken: "r-token", accessToken: "a-token" }]
		fetchMock.mockResolvedValue({ ok: true, status: 200 })

		await new AppleAccountRevoker().revokeForUser("u1")

		expect(fetchMock).toHaveBeenCalledTimes(1)
		const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
		expect(url).toBe("https://appleid.apple.com/auth/revoke")
		const body = new URLSearchParams(init.body as string)
		expect(body.get("token")).toBe("r-token")
		expect(body.get("token_type_hint")).toBe("refresh_token")
	})

	it("does nothing when Apple sign-in is not configured", async () => {
		delete process.env.APPLE_CLIENT_ID
		mockRows = [{ refreshToken: "r-token", accessToken: null }]
		await new AppleAccountRevoker().revokeForUser("u1")
		expect(fetchMock).not.toHaveBeenCalled()
	})

	it("does nothing when the user has no Apple account or stored token", async () => {
		await new AppleAccountRevoker().revokeForUser("u1")
		mockRows = [{ refreshToken: null, accessToken: null }]
		await new AppleAccountRevoker().revokeForUser("u1")
		expect(fetchMock).not.toHaveBeenCalled()
	})

	it("swallows a failed revoke so deletion is never blocked", async () => {
		mockRows = [{ refreshToken: "r-token", accessToken: null }]
		fetchMock.mockRejectedValue(new Error("boom jwt-secret-value"))
		await expect(new AppleAccountRevoker().revokeForUser("u1")).resolves.toBeUndefined()

		fetchMock.mockResolvedValue({ ok: false, status: 500 })
		await expect(new AppleAccountRevoker().revokeForUser("u1")).resolves.toBeUndefined()
	})
})

describe("AppleAccountRevoker client id", () => {
	it("revokes as the app bundle id with the stored refresh token", async () => {
		const fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 200 })
		const realFetch = global.fetch
		const saved = { id: process.env.APPLE_CLIENT_ID, secret: process.env.APPLE_CLIENT_SECRET }
		global.fetch = fetchMock as unknown as typeof fetch
		process.env.APPLE_CLIENT_ID = "some.web.services.id"
		process.env.APPLE_CLIENT_SECRET = "jwt-secret-value"
		mockRows = [{ refreshToken: "stored-refresh", accessToken: "stored-access" }]

		await new AppleAccountRevoker().revokeForUser("u1")

		const body = new URLSearchParams(
			(fetchMock.mock.calls[0] as [string, RequestInit])[1].body as string
		)
		expect(body.get("client_id")).toBe("com.quanbyit.qlegal")
		expect(body.get("token")).toBe("stored-refresh")
		expect(body.get("token_type_hint")).toBe("refresh_token")

		global.fetch = realFetch
		process.env.APPLE_CLIENT_ID = saved.id
		process.env.APPLE_CLIENT_SECRET = saved.secret
	})
})
