import { lookupScCommissionStatusPair, ScLookupError } from "./sc-npn-lookup"

/**
 * The superadmin SC lookup with a mocked fetch: no live Supreme Court call is ever made.
 */
const mockEnv: Record<string, string | undefined> = {
	SUPREME_COURT_API_URL: "https://sc.test.invalid/api",
}
const mockClient = {
	configured: true,
	getToken: jest.fn(async (_opts?: { signal?: AbortSignal }) => "token-dummy"),
	clearCache: jest.fn(),
}

// A getter: the module is loaded (imports are hoisted) before `mockEnv` is initialised.
jest.mock("@/config/env.config", () => ({
	get env() {
		return mockEnv
	},
}))
jest.mock("./supreme-court-client", () => ({
	supremeCourtIsConfigured: () => mockClient.configured,
	getSupremeCourtAccessToken: (opts?: { signal?: AbortSignal }) => mockClient.getToken(opts),
	clearSupremeCourtTokenCache: () => mockClient.clearCache(),
	scNormalizeId: (value: string, prefix: string) =>
		value.toUpperCase().startsWith(prefix) ? value.toUpperCase() : `${prefix}${value}`,
	supremeCourtEnvironment: () => "staging",
}))

function reply(status: number, body: unknown, headers: Record<string, string> = {}) {
	const text = typeof body === "string" ? body : JSON.stringify(body)
	return {
		status,
		ok: status >= 200 && status < 300,
		headers: new Headers(headers),
		text: async () => text,
	} as unknown as Response
}

async function reasonOf(promise: Promise<unknown>) {
	try {
		await promise
	} catch (error) {
		expect(error).toBeInstanceOf(ScLookupError)
		return (error as ScLookupError).reason
	}
	throw new Error("expected a ScLookupError")
}

const pair = { npn: "NPN-2025-012345", rollNo: "65432" }

describe("lookupScCommissionStatusPair (mocked SC)", () => {
	beforeEach(() => {
		mockEnv.SUPREME_COURT_API_URL = "https://sc.test.invalid/api"
		mockClient.configured = true
		mockClient.getToken.mockReset().mockResolvedValue("token-dummy")
		mockClient.clearCache.mockReset()
	})

	it("posts the normalised pair to the configured base URL and returns the status word", async () => {
		const fetchImpl = jest.fn(async () => reply(200, { commissionStatus: "Active" }))
		await expect(lookupScCommissionStatusPair({ ...pair, fetchImpl })).resolves.toEqual({
			kind: "status",
			normalizedStatus: "active",
		})
		const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
		expect(url).toBe("https://sc.test.invalid/api/public-use/cs")
		expect(JSON.parse(String(init.body))).toEqual({ npn: "NPN-2025-012345", rn: "RN-65432" })
	})

	it.each(["suspended", "revoked", "under review"])("passes the word %s through", async word => {
		const fetchImpl = jest.fn(async () => reply(200, { status: word }))
		await expect(lookupScCommissionStatusPair({ ...pair, fetchImpl })).resolves.toEqual({
			kind: "status",
			normalizedStatus: word,
		})
	})

	it.each([
		["a missing status", { other: 1 }],
		["the word unknown", { status: "Unknown" }],
		["a non-word", { status: "<script>" }],
		["bad JSON", "{not json"],
	])("reads %s as unknown, never as not-found", async (_label, body) => {
		const fetchImpl = jest.fn(async () => reply(200, body))
		await expect(lookupScCommissionStatusPair({ ...pair, fetchImpl })).resolves.toEqual({
			kind: "unknown",
		})
	})

	it("reads only the known 400 signature as an invalid pair", async () => {
		const invalid = jest.fn(async () =>
			reply(400, { message: "Invalid Notary Public Number or Roll Number." })
		)
		await expect(lookupScCommissionStatusPair({ ...pair, fetchImpl: invalid })).resolves.toEqual({
			kind: "invalid_pair",
		})
		const other = jest.fn(async () => reply(400, { message: "Bad body" }))
		expect(await reasonOf(lookupScCommissionStatusPair({ ...pair, fetchImpl: other }))).toBe(
			"unavailable"
		)
	})

	it.each([401, 403])("drops the cached token on %i and reports unavailable", async status => {
		const fetchImpl = jest.fn(async () => reply(status, "nope"))
		expect(await reasonOf(lookupScCommissionStatusPair({ ...pair, fetchImpl }))).toBe("unavailable")
		expect(mockClient.clearCache).toHaveBeenCalled()
	})

	it.each([500, 502, 503])("reports %i as unavailable without retrying", async status => {
		const fetchImpl = jest.fn(async () => reply(status, "down"))
		expect(await reasonOf(lookupScCommissionStatusPair({ ...pair, fetchImpl }))).toBe("unavailable")
		expect(fetchImpl).toHaveBeenCalledTimes(1)
	})

	it("retries one 429 when it fits the deadline", async () => {
		const fetchImpl = jest
			.fn()
			.mockResolvedValueOnce(reply(429, "", { "retry-after": "1" }))
			.mockResolvedValueOnce(reply(200, { status: "active" }))
		await expect(lookupScCommissionStatusPair({ ...pair, fetchImpl })).resolves.toEqual({
			kind: "status",
			normalizedStatus: "active",
		})
		expect(fetchImpl).toHaveBeenCalledTimes(2)
	})

	it("reports rate_limited with the wait when the 429 can not fit", async () => {
		const fetchImpl = jest.fn(async () => reply(429, "", { "retry-after": "30" }))
		try {
			await lookupScCommissionStatusPair({ ...pair, fetchImpl })
			throw new Error("expected a rejection")
		} catch (error) {
			expect(error).toMatchObject({ reason: "rate_limited", retryAfterSeconds: 30 })
		}
		expect(fetchImpl).toHaveBeenCalledTimes(1)
	})

	it("stops at the overall deadline and aborts the outstanding fetch", async () => {
		let seen: AbortSignal | undefined
		const fetchImpl = jest.fn(
			(_url: string, init: RequestInit) =>
				new Promise<Response>((_resolve, reject) => {
					seen = init.signal ?? undefined
					init.signal?.addEventListener("abort", () => reject(init.signal?.reason))
				})
		)
		expect(
			await reasonOf(
				lookupScCommissionStatusPair({ ...pair, deadlineMs: 50, fetchImpl: fetchImpl as never })
			)
		).toBe("timeout")
		expect(seen?.aborted).toBe(true)
	})

	it("maps a network error to unavailable", async () => {
		const fetchImpl = jest.fn(async () => {
			throw new TypeError("fetch failed")
		})
		expect(await reasonOf(lookupScCommissionStatusPair({ ...pair, fetchImpl }))).toBe("unavailable")
	})

	it("maps an auth failure to unavailable", async () => {
		mockClient.getToken.mockRejectedValue(new Error("auth 500"))
		const fetchImpl = jest.fn()
		expect(await reasonOf(lookupScCommissionStatusPair({ ...pair, fetchImpl }))).toBe("unavailable")
		expect(fetchImpl).not.toHaveBeenCalled()
	})

	it("is unavailable, with no request, when SC is not configured", async () => {
		mockClient.configured = false
		const fetchImpl = jest.fn()
		expect(await reasonOf(lookupScCommissionStatusPair({ ...pair, fetchImpl }))).toBe("unavailable")
		expect(fetchImpl).not.toHaveBeenCalled()
		expect(mockClient.getToken).not.toHaveBeenCalled()
	})

	it("never puts the SC body in the error", async () => {
		const fetchImpl = jest.fn(async () => reply(500, "SECRET-UPSTREAM-BODY"))
		try {
			await lookupScCommissionStatusPair({ ...pair, fetchImpl })
		} catch (error) {
			expect(String((error as Error).message)).not.toContain("SECRET-UPSTREAM-BODY")
		}
	})
})
