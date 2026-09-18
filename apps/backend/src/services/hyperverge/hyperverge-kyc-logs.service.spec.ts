import {
	HypervergeKycLogsService,
	HypervergeRateLimitError,
	HypervergeTransactionNotFoundError,
	isHypervergeTransactionNotFound,
	logsHaveKycPayload,
} from "./hyperverge-kyc-logs.service"

jest.mock("@/config/env.config", () => ({
	env: {
		HYPERVERGE_APP_ID: "test-app-id",
		HYPERVERGE_APP_KEY: "test-app-key",
		HYPERVERGE_API_URL: "https://ind.idv.hyperverge.co",
	},
}))

function jsonResponse(status: number, body: unknown) {
	return {
		ok: status >= 200 && status < 300,
		status,
		text: async () => JSON.stringify(body),
	}
}

describe("logsHaveKycPayload", () => {
	it("rejects empty Link KYC success bodies", () => {
		expect(logsHaveKycPayload({ status: "success", result: {} })).toBe(false)
		expect(logsHaveKycPayload({ status: "success" })).toBe(false)
	})

	it("accepts results, details, or userDetails", () => {
		expect(logsHaveKycPayload({ status: "success", result: { results: [{ module: "id" }] } })).toBe(
			true
		)
		expect(
			logsHaveKycPayload({ status: "success", result: { details: [{ moduleId: "m" }] } })
		).toBe(true)
		expect(
			logsHaveKycPayload({ status: "success", result: { userDetails: { doe: "13-08-2035" } } })
		).toBe(true)
	})
})

describe("isHypervergeTransactionNotFound", () => {
	it("matches Link KYC 422 TransactionId not found", () => {
		expect(
			isHypervergeTransactionNotFound(
				422,
				JSON.stringify({
					status: "failure",
					statusCode: 422,
					result: { error: "TransactionId not found" },
				})
			)
		).toBe(true)
	})

	it("matches 404", () => {
		expect(isHypervergeTransactionNotFound(404, "")).toBe(true)
	})

	it("ignores other 422s", () => {
		expect(
			isHypervergeTransactionNotFound(422, JSON.stringify({ result: { error: "Invalid payload" } }))
		).toBe(false)
	})
})

describe("HypervergeKycLogsService.getKycLogs", () => {
	const originalFetch = global.fetch
	const service = new HypervergeKycLogsService()

	afterEach(() => {
		global.fetch = originalFetch
		jest.restoreAllMocks()
	})

	it("returns Link KYC results when the transaction exists there", async () => {
		const payload = { status: "success", result: { results: [{ module: "id_validation" }] } }
		global.fetch = jest
			.fn()
			.mockResolvedValue(jsonResponse(200, payload)) as unknown as typeof fetch

		await expect(service.getKycLogs("tid-link")).resolves.toEqual(payload)
		expect(global.fetch).toHaveBeenCalledTimes(1)
		expect(String((global.fetch as jest.Mock).mock.calls[0]?.[0])).toContain("/v1/link-kyc/results")
	})

	it("falls back to /v1/output for Web SDK transaction IDs missing from Link KYC", async () => {
		const outputPayload = {
			status: "success",
			result: {
				applicationStatus: "auto_approved",
				details: [{ moduleId: "module_id" }],
			},
		}
		global.fetch = jest.fn(async (url: string | URL) => {
			const href = String(url)
			if (href.includes("/v1/link-kyc/results")) {
				return jsonResponse(422, {
					status: "failure",
					statusCode: 422,
					result: { error: "TransactionId not found" },
				})
			}
			if (href.includes("/v1/output")) {
				return jsonResponse(200, outputPayload)
			}
			throw new Error(`unexpected url ${href}`)
		}) as unknown as typeof fetch

		await expect(service.getKycLogs("tid-sdk")).resolves.toEqual(outputPayload)
		const urls = (global.fetch as jest.Mock).mock.calls.map(call => String(call[0]))
		expect(urls.some(url => url.includes("/v1/link-kyc/results"))).toBe(true)
		expect(urls.some(url => url.includes("/v1/output"))).toBe(true)
	})

	it("falls back to /v1/output when Link KYC 200s with an empty result", async () => {
		const outputPayload = {
			status: "success",
			result: {
				applicationStatus: "auto_approved",
				details: [{ moduleId: "module_id" }],
			},
		}
		global.fetch = jest.fn(async (url: string | URL) => {
			const href = String(url)
			if (href.includes("/v1/link-kyc/results")) {
				return jsonResponse(200, { status: "success", statusCode: 200, result: {} })
			}
			if (href.includes("/v1/output")) {
				return jsonResponse(200, outputPayload)
			}
			throw new Error(`unexpected url ${href}`)
		}) as unknown as typeof fetch

		await expect(service.getKycLogs("tid-empty-link")).resolves.toEqual(outputPayload)
		const urls = (global.fetch as jest.Mock).mock.calls.map(call => String(call[0]))
		expect(urls.some(url => url.includes("/v1/output"))).toBe(true)
	})

	it("does not fall back to /v1/output on unrelated Link KYC errors", async () => {
		global.fetch = jest
			.fn()
			.mockResolvedValue(
				jsonResponse(401, { status: "failure", result: { error: "Unauthorized" } })
			) as unknown as typeof fetch

		await expect(service.getKycLogs("tid-auth")).rejects.toThrow(/401/)
		expect(global.fetch).toHaveBeenCalledTimes(1)
	})

	it("throws HypervergeTransactionNotFoundError when both endpoints miss the transaction", async () => {
		const missing = {
			status: "failure",
			statusCode: 400,
			result: { error: "TransactionId not found" },
		}
		global.fetch = jest.fn(async () => jsonResponse(400, missing)) as unknown as typeof fetch

		await expect(service.getKycLogs("missing-tid")).rejects.toBeInstanceOf(
			HypervergeTransactionNotFoundError
		)
		const urls = (global.fetch as jest.Mock).mock.calls.map(call => String(call[0]))
		expect(urls.some(url => url.includes("/v1/link-kyc/results"))).toBe(true)
		expect(urls.some(url => url.includes("/v1/output"))).toBe(true)
	})

	it("throws HypervergeRateLimitError on 429 without falling back", async () => {
		global.fetch = jest.fn(async () =>
			jsonResponse(429, {
				statusCode: 429,
				status: "failure",
				message: "Requests rate limit exceeded",
			})
		) as unknown as typeof fetch

		await expect(service.getKycLogs("tid-rl")).rejects.toBeInstanceOf(HypervergeRateLimitError)
		expect(global.fetch).toHaveBeenCalledTimes(1)
	})
})
