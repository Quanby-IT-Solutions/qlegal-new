import { EsnappedApiError } from "./esnapped-errors"
import { signEsnappedRequest } from "./esnapped-signing"
import {
	esnappedEnabled,
	esnappedRequest,
	resetEsnappedTokenCacheForTests,
} from "./esnapped.client"

jest.mock("@/config/env.config", () => ({
	env: {
		ESNAPPED_ENABLED: "true",
		ESNAPPED_API_URL: "https://test-api.e-snapped.com/",
		ESNAPPED_USERNAME: "merchant@example.com",
		ESNAPPED_PASSWORD: "pw",
		ESNAPPED_HMAC_SECRET: "secret",
	},
}))

function jsonResponse(status: number, body: unknown): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	})
}

describe("esnappedRequest", () => {
	const fetchMock = jest.fn()

	beforeEach(() => {
		resetEsnappedTokenCacheForTests()
		fetchMock.mockReset()
		global.fetch = fetchMock as unknown as typeof fetch
	})

	it("authenticates once, then sends a signed canonical body", async () => {
		fetchMock
			.mockResolvedValueOnce(jsonResponse(200, { access_token: "tok", expires_in: 900 }))
			.mockResolvedValueOnce(jsonResponse(201, { id: "inv-1" }))
			.mockResolvedValueOnce(jsonResponse(200, { id: "inv-1", status: "GENERATED" }))

		await esnappedRequest("POST", "/api/v1/invoices", {
			body: { b: 1.0, a: "x" },
			idempotencyKey: "idem-1",
		})
		await esnappedRequest("GET", "/api/v1/invoices/inv-1/status")

		expect(fetchMock).toHaveBeenCalledTimes(3)
		const [authUrl, authInit] = fetchMock.mock.calls[0]!
		expect(authUrl).toBe("https://test-api.e-snapped.com/api/v1/auth")
		expect(JSON.parse(authInit.body)).toEqual({ username: "merchant@example.com", password: "pw" })

		const [, postInit] = fetchMock.mock.calls[1]!
		expect(postInit.body).toBe('{"a":"x","b":1}')
		const h = postInit.headers as Record<string, string>
		expect(h.Authorization).toBe("Bearer tok")
		expect(h["Idempotency-Key"]).toBe("idem-1")
		expect(h["X-Correlation-ID"]).toBeTruthy()
		expect(h["X-Signature"]).toBe(
			signEsnappedRequest({
				method: "POST",
				path: "/api/v1/invoices",
				body: '{"a":"x","b":1}',
				timestamp: h["X-Timestamp"]!,
				secret: "secret",
			})
		)

		const [, getInit] = fetchMock.mock.calls[2]!
		expect(getInit.body).toBeUndefined()
	})

	it("re-authenticates once on EXPIRED_TOKEN", async () => {
		fetchMock
			.mockResolvedValueOnce(jsonResponse(200, { access_token: "old", expires_in: 900 }))
			.mockResolvedValueOnce(jsonResponse(401, { status: 401, code: "EXPIRED_TOKEN" }))
			.mockResolvedValueOnce(jsonResponse(200, { access_token: "new", expires_in: 900 }))
			.mockResolvedValueOnce(jsonResponse(200, { ok: true }))

		await expect(esnappedRequest("GET", "/api/v1/invoices")).resolves.toEqual({ ok: true })
		expect((fetchMock.mock.calls[3]![1].headers as Record<string, string>).Authorization).toBe(
			"Bearer new"
		)
	})

	it("surfaces RFC 9457 problems as EsnappedApiError", async () => {
		fetchMock
			.mockResolvedValueOnce(jsonResponse(200, { access_token: "tok", expires_in: 900 }))
			.mockResolvedValueOnce(
				jsonResponse(409, {
					status: 409,
					code: "CONFLICT",
					detail: "Duplicate merchantReference",
					traceId: "t1",
				})
			)

		const err = (await esnappedRequest("POST", "/api/v1/invoices", { body: {} }).catch(
			(e: unknown) => e
		)) as EsnappedApiError
		expect(err).toBeInstanceOf(EsnappedApiError)
		expect(err.status).toBe(409)
		expect(err.code).toBe("CONFLICT")
		expect(err.transient).toBe(false)
		expect(err.message).toContain("Duplicate merchantReference")
	})

	it("reports enabled when flag and credentials are set", () => {
		expect(esnappedEnabled()).toBe(true)
	})
})
