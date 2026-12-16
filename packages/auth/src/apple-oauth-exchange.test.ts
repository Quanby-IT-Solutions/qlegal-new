import { describe, expect, it, vi } from "vitest"

import {
	APPLE_APP_BUNDLE_IDENTIFIER,
	APPLE_TOKEN_URL,
	exchangeAppleAuthorizationCode,
} from "./apple-oauth.js"

const SECRET = "jwt-secret-value"
const CODE = "one-time-code-123"

const jwt = (claims: Record<string, unknown>) =>
	`h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`

const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body })

describe("exchangeAppleAuthorizationCode", () => {
	it("posts the code as the bundle id and returns the refresh token with sub and aud", async () => {
		const fetchMock = vi.fn().mockResolvedValue(
			ok({
				refresh_token: "r-token",
				access_token: "a-token",
				id_token: jwt({ sub: "001234.abc", aud: "com.quanbyit.qlegal" }),
			})
		)

		const result = await exchangeAppleAuthorizationCode(
			{ code: CODE, clientSecret: SECRET },
			fetchMock as unknown as typeof fetch
		)

		expect(result).toEqual({
			ok: true,
			refreshToken: "r-token",
			subject: "001234.abc",
			audience: "com.quanbyit.qlegal",
		})
		const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
		expect(url).toBe(APPLE_TOKEN_URL)
		expect(Object.fromEntries(new URLSearchParams(init.body as string))).toEqual({
			client_id: APPLE_APP_BUNDLE_IDENTIFIER,
			client_secret: SECRET,
			code: CODE,
			grant_type: "authorization_code",
		})
	})

	it("reports an Apple error as a reason only, without throwing", async () => {
		const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 400, json: async () => ({}) })
		const result = await exchangeAppleAuthorizationCode(
			{ code: CODE, clientSecret: SECRET },
			fetchMock as unknown as typeof fetch
		)
		expect(result).toEqual({ ok: false, reason: "HTTP 400" })
	})

	it("fails closed on a response without a usable refresh token or id token", async () => {
		for (const body of [{}, { refresh_token: "r" }, { refresh_token: "r", id_token: "garbage" }]) {
			const result = await exchangeAppleAuthorizationCode(
				{ code: CODE, clientSecret: SECRET },
				vi.fn().mockResolvedValue(ok(body)) as unknown as typeof fetch
			)
			expect(result.ok).toBe(false)
		}
	})

	it("never throws and never leaks the code, secret or tokens, in the result or in logs", async () => {
		const spies = (["log", "info", "warn", "error"] as const).map(level =>
			vi.spyOn(console, level).mockImplementation(() => {})
		)
		const fetchMock = vi.fn().mockRejectedValue(new TypeError(`boom ${SECRET} ${CODE}`))

		const result = await exchangeAppleAuthorizationCode(
			{ code: CODE, clientSecret: SECRET },
			fetchMock as unknown as typeof fetch
		)

		expect(result).toEqual({ ok: false, reason: "TypeError" })
		const everything = JSON.stringify(result) + JSON.stringify(spies.map(spy => spy.mock.calls))
		expect(everything).not.toContain(SECRET)
		expect(everything).not.toContain(CODE)
		spies.forEach(spy => spy.mockRestore())
	})
})
