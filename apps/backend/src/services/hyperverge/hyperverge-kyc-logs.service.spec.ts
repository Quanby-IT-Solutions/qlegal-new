import { Logger } from "@nestjs/common"

import {
	HV_LOGS_HTTP,
	HV_LOGS_RATE_LIMIT,
	HypervergeKycLogsService,
	HypervergeRateLimitError,
	HypervergeTransactionNotFoundError,
	isHypervergeTransactionNotFound,
	logsHaveKycPayload,
	resetHypervergeKycLogsCacheForTests,
} from "./hyperverge-kyc-logs.service"
import {
	resetHypervergeResultsRateLimitForTests,
	setHypervergeResultsSharedLimiter,
} from "./hyperverge-results-rate-limit"

jest.mock("@/config/env.config", () => ({
	env: {
		HYPERVERGE_APP_ID: "test-app-id",
		HYPERVERGE_APP_KEY: "test-app-key",
		HYPERVERGE_API_URL: "https://sgp.idv.hyperverge.co",
	},
}))

type SnapshotEntry = { logs: { status: string; result?: Record<string, unknown> }; at: string }
type LookupState = {
	skipped: boolean
	source: "output" | "link_kyc" | null
	linkKycModulesAbsent?: boolean
	createdAt: Date | null
	snapshot?: { default?: SnapshotEntry; modules?: SnapshotEntry } | null
}
const mockLoadLookupState = jest.fn<Promise<LookupState>, [string]>()
const mockMarkNotFound = jest.fn<Promise<void>, [string]>()
const mockClearNotFound = jest.fn<Promise<boolean>, [string]>()
const mockRememberSource = jest.fn<Promise<void>, [string, string]>()
const mockRememberModulesAbsent = jest.fn<Promise<void>, [string]>()
jest.mock("@/modules/v1/onboarding/lib/hyperverge-txn-not-found", () => ({
	loadHypervergeLogsLookupState: (id: string) => mockLoadLookupState(id),
	markHypervergeTxnNotFound: (id: string) => mockMarkNotFound(id),
	clearHypervergeTxnNotFound: (id: string) => mockClearNotFound(id),
	rememberHypervergeLogsSource: (id: string, source: string) => mockRememberSource(id, source),
	rememberHypervergeLinkKycModulesAbsent: (id: string) => mockRememberModulesAbsent(id),
}))
const mockSaveSnapshot = jest.fn<Promise<void>, [string, string, unknown]>()
jest.mock("@/modules/v1/onboarding/lib/hyperverge-results-snapshot", () => {
	const actual = jest.requireActual("@/modules/v1/onboarding/lib/hyperverge-results-snapshot")
	return {
		logsHaveFinalApplicationStatus: actual.logsHaveFinalApplicationStatus,
		logsHaveSettledApplicationStatus: actual.logsHaveSettledApplicationStatus,
		saveHypervergeResultsSnapshot: (id: string, slot: string, entry: unknown) =>
			mockSaveSnapshot(id, slot, entry),
	}
})
jest.mock("@/common/database/database.client", () => ({ db: {} }))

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
	const prevRpm = process.env.HYPERVERGE_RESULTS_MAX_RPM

	const detailedOutput = {
		status: "success",
		result: { applicationStatus: "auto_approved", details: [{ moduleId: "module_id" }] },
	}
	const linkMissingBody = {
		status: "failure",
		statusCode: 422,
		result: { error: "TransactionId not found" },
	}
	const calledUrls = () => (global.fetch as jest.Mock).mock.calls.map(call => String(call[0]))

	beforeEach(() => {
		mockLoadLookupState.mockResolvedValue({ skipped: false, source: null, createdAt: null })
		mockMarkNotFound.mockResolvedValue(undefined)
		mockRememberSource.mockResolvedValue(undefined)
		mockRememberModulesAbsent.mockResolvedValue(undefined)
		mockSaveSnapshot.mockResolvedValue(undefined)
		resetHypervergeResultsRateLimitForTests()
		resetHypervergeKycLogsCacheForTests()
		delete process.env.HYPERVERGE_RESULTS_MAX_RPM
	})

	describe("stored results snapshot", () => {
		const recent = () => new Date().toISOString()
		const stale = () => new Date(Date.now() - 60 * 60_000).toISOString()

		it("serves a final snapshot without calling HyperVerge, even when fresh", async () => {
			mockLoadLookupState.mockResolvedValue({
				skipped: false,
				source: "output",
				createdAt: null,
				snapshot: { default: { logs: detailedOutput, at: stale() } },
			})
			global.fetch = jest.fn() as unknown as typeof fetch

			await expect(service.getKycLogs("tid-snap", { fresh: true })).resolves.toEqual(detailedOutput)
			expect(global.fetch).not.toHaveBeenCalled()
		})

		it("saves the payload once the application status is final", async () => {
			global.fetch = jest.fn(async () =>
				jsonResponse(200, detailedOutput)
			) as unknown as typeof fetch

			await service.getKycLogs("tid-save")
			expect(mockSaveSnapshot).toHaveBeenCalledWith("tid-save", "default", {
				logs: detailedOutput,
				source: "output",
			})
		})

		it("serves a stored review snapshot without calling HyperVerge, even when fresh", async () => {
			const review = {
				status: "success",
				result: { applicationStatus: "needs_review", details: [{ moduleId: "m" }] },
			}
			mockLoadLookupState.mockResolvedValue({
				skipped: false,
				source: "output",
				createdAt: null,
				snapshot: { default: { logs: review, at: stale() } },
			})
			global.fetch = jest.fn() as unknown as typeof fetch

			await expect(service.getKycLogs("tid-review", { fresh: true })).resolves.toEqual(review)
			expect(global.fetch).not.toHaveBeenCalled()
		})

		it("re-asks HyperVerge about a stored review snapshot only when recheckReview is set", async () => {
			const review = {
				status: "success",
				result: { applicationStatus: "needs_review", details: [{ moduleId: "m" }] },
			}
			const approved = {
				status: "success",
				result: { applicationStatus: "manually_approved", details: [{ moduleId: "m" }] },
			}
			mockLoadLookupState.mockResolvedValue({
				skipped: false,
				source: "output",
				createdAt: null,
				snapshot: { default: { logs: review, at: stale() } },
			})
			global.fetch = jest.fn(async () => jsonResponse(200, approved)) as unknown as typeof fetch

			await expect(
				service.getKycLogs("tid-recheck", { fresh: true, recheckReview: true })
			).resolves.toEqual(approved)
			expect(global.fetch).toHaveBeenCalledTimes(1)
		})

		it("keeps serving a final snapshot when recheckReview is set", async () => {
			mockLoadLookupState.mockResolvedValue({
				skipped: false,
				source: "output",
				createdAt: null,
				snapshot: { default: { logs: detailedOutput, at: stale() } },
			})
			global.fetch = jest.fn() as unknown as typeof fetch

			await service.getKycLogs("tid-recheck-final", { fresh: true, recheckReview: true })
			expect(global.fetch).not.toHaveBeenCalled()
		})

		it("saves a payload that is under review", async () => {
			const review = {
				status: "success",
				result: { applicationStatus: "needs_review", details: [{ moduleId: "m" }] },
			}
			global.fetch = jest.fn(async () => jsonResponse(200, review)) as unknown as typeof fetch

			await service.getKycLogs("tid-review-save")
			expect(mockSaveSnapshot).toHaveBeenCalledWith("tid-review-save", "default", {
				logs: review,
				source: "output",
			})
		})

		it("saves a status-only review payload", async () => {
			mockLoadLookupState.mockResolvedValue({ skipped: false, source: "output", createdAt: null })
			const statusOnly = { status: "success", result: { applicationStatus: "needs_review" } }
			global.fetch = jest.fn(async () => jsonResponse(200, statusOnly)) as unknown as typeof fetch

			await service.getKycLogs("tid-status-save")
			expect(mockSaveSnapshot).toHaveBeenCalledWith("tid-status-save", "default", {
				logs: statusOnly,
				source: "output",
			})
		})

		it("does not save or serve an in-flight status", async () => {
			const started = {
				status: "success",
				result: { applicationStatus: "kyc_in_progress", details: [{ moduleId: "m" }] },
			}
			mockLoadLookupState.mockResolvedValue({
				skipped: false,
				source: "output",
				createdAt: null,
				snapshot: { default: { logs: started, at: recent() } },
			})
			global.fetch = jest.fn(async () => jsonResponse(200, started)) as unknown as typeof fetch

			await service.getKycLogs("tid-started")
			expect(global.fetch).toHaveBeenCalledTimes(1)
			expect(mockSaveSnapshot).not.toHaveBeenCalled()
		})

		it("refetches a stale snapshot when its image URLs may have expired", async () => {
			const withImages = {
				status: "success",
				result: {
					applicationStatus: "auto_approved",
					results: [
						{
							module: "ID Card Validation front",
							croppedDocumentImage: "https://hv.example/front.jpg",
						},
					],
				},
			}
			mockLoadLookupState.mockResolvedValue({
				skipped: false,
				source: "output",
				createdAt: null,
				snapshot: { default: { logs: withImages, at: stale() } },
			})
			global.fetch = jest.fn(async () => jsonResponse(200, withImages)) as unknown as typeof fetch

			await service.getKycLogs("tid-img", { needsImageUrls: true })
			expect(global.fetch).toHaveBeenCalledTimes(1)
		})

		it("serves a stale settled snapshot without image URLs instead of asking HyperVerge again", async () => {
			mockLoadLookupState.mockResolvedValue({
				skipped: false,
				source: "output",
				createdAt: null,
				snapshot: { default: { logs: detailedOutput, at: stale() } },
			})
			global.fetch = jest.fn() as unknown as typeof fetch

			const logs = await service.getKycLogs("tid-img-none", { needsImageUrls: true })
			expect(logs).toEqual(detailedOutput)
			expect(global.fetch).not.toHaveBeenCalled()
		})

		it("serves a recent snapshot to image URL callers", async () => {
			mockLoadLookupState.mockResolvedValue({
				skipped: false,
				source: "output",
				createdAt: null,
				snapshot: { default: { logs: detailedOutput, at: recent() } },
			})
			global.fetch = jest.fn() as unknown as typeof fetch

			await service.getKycLogs("tid-img-recent", { needsImageUrls: true })
			expect(global.fetch).not.toHaveBeenCalled()
		})

		it("serves module lookups from the modules slot", async () => {
			const modules = {
				status: "success",
				result: { applicationStatus: "auto_approved", results: [{ moduleId: "module_dedupe" }] },
			}
			mockLoadLookupState.mockResolvedValue({
				skipped: false,
				source: "output",
				createdAt: null,
				snapshot: {
					default: { logs: detailedOutput, at: stale() },
					modules: { logs: modules, at: stale() },
				},
			})
			global.fetch = jest.fn() as unknown as typeof fetch

			await expect(service.getKycLogs("tid-mod-snap", { requireModules: true })).resolves.toEqual(
				modules
			)
			expect(global.fetch).not.toHaveBeenCalled()
		})

		it("saves Link KYC modules to the modules slot", async () => {
			const modules = {
				status: "success",
				result: { applicationStatus: "auto_approved", results: [{ moduleId: "module_dedupe" }] },
			}
			global.fetch = jest.fn(async () => jsonResponse(200, modules)) as unknown as typeof fetch

			await service.getKycLogs("tid-mod-save", { requireModules: true })
			expect(mockSaveSnapshot).toHaveBeenCalledWith("tid-mod-save", "modules", {
				logs: modules,
				source: "link_kyc",
			})
		})
	})

	afterEach(() => {
		global.fetch = originalFetch
		jest.clearAllMocks()
		resetHypervergeResultsRateLimitForTests()
		resetHypervergeKycLogsCacheForTests()
		if (prevRpm === undefined) delete process.env.HYPERVERGE_RESULTS_MAX_RPM
		else process.env.HYPERVERGE_RESULTS_MAX_RPM = prevRpm
	})

	it("calls /v1/output first and never touches Link KYC when output has the payload", async () => {
		global.fetch = jest.fn(async () => jsonResponse(200, detailedOutput)) as unknown as typeof fetch

		await expect(service.getKycLogs("tid-sdk")).resolves.toEqual(detailedOutput)
		expect(calledUrls()).toHaveLength(1)
		expect(calledUrls()[0]).toContain("sgp.idv.hyperverge.co")
		expect(calledUrls()[0]).toContain("/v1/output")
		expect(mockRememberSource).toHaveBeenCalledWith("tid-sdk", "output")
	})

	it("falls back to Link KYC when output has no payload and remembers link_kyc", async () => {
		const linkPayload = { status: "success", result: { results: [{ module: "id_validation" }] } }
		global.fetch = jest.fn(async (url: string | URL) => {
			const href = String(url)
			if (href.includes("/v1/output")) return jsonResponse(200, { status: "success", result: {} })
			if (href.includes("/v1/link-kyc/results")) return jsonResponse(200, linkPayload)
			throw new Error(`unexpected url ${href}`)
		}) as unknown as typeof fetch

		await expect(service.getKycLogs("tid-link")).resolves.toEqual(linkPayload)
		expect(calledUrls()).toHaveLength(2)
		expect(mockRememberSource).toHaveBeenCalledWith("tid-link", "link_kyc")
	})

	it("skips Link KYC entirely when the stored source is output", async () => {
		mockLoadLookupState.mockResolvedValue({ skipped: false, source: "output", createdAt: null })
		const statusOnly = { status: "success", result: { applicationStatus: "needs_review" } }
		global.fetch = jest.fn(async () => jsonResponse(200, statusOnly)) as unknown as typeof fetch

		await expect(service.getKycLogs("tid-known")).resolves.toEqual(statusOnly)
		expect(calledUrls()).toEqual([expect.stringContaining("/v1/output")])
		expect(mockRememberSource).not.toHaveBeenCalled()
	})

	it("calls Link KYC first when it is the stored source", async () => {
		mockLoadLookupState.mockResolvedValue({ skipped: false, source: "link_kyc", createdAt: null })
		const linkPayload = { status: "success", result: { results: [{ module: "id" }] } }
		global.fetch = jest.fn(async () => jsonResponse(200, linkPayload)) as unknown as typeof fetch

		await service.getKycLogs("tid-link-known")
		expect(calledUrls()).toEqual([expect.stringContaining("/v1/link-kyc/results")])
	})

	it("remembers output when Link KYC reports the transaction missing", async () => {
		const statusOnly = { status: "success", result: { applicationStatus: "needs_review" } }
		global.fetch = jest.fn(async (url: string | URL) =>
			String(url).includes("/v1/output")
				? jsonResponse(200, statusOnly)
				: jsonResponse(422, linkMissingBody)
		) as unknown as typeof fetch

		await expect(service.getKycLogs("tid-status")).resolves.toEqual(statusOnly)
		expect(mockRememberSource).toHaveBeenCalledWith("tid-status", "output")
	})

	describe("requireModules", () => {
		const modulePayload = {
			status: "success",
			result: { results: [{ moduleId: "module_dedupe", apiResponse: { result: {} } }] },
		}
		const outputSummary = {
			status: "success",
			result: { userDetails: { dedupeMatchCount: 1, dedupeBlockCount: 0 } },
		}

		it("reads Link KYC modules even when output is the remembered source", async () => {
			mockLoadLookupState.mockResolvedValue({ skipped: false, source: "output", createdAt: null })
			global.fetch = jest.fn(async () =>
				jsonResponse(200, modulePayload)
			) as unknown as typeof fetch

			await expect(service.getKycLogs("tid-mod", { requireModules: true })).resolves.toEqual(
				modulePayload
			)
			expect(calledUrls()).toEqual([expect.stringContaining("/v1/link-kyc/results")])
			expect(mockRememberSource).not.toHaveBeenCalled()
		})

		it("falls back to output and marks Link KYC absent on 422", async () => {
			global.fetch = jest.fn(async (url: string | URL) =>
				String(url).includes("/v1/output")
					? jsonResponse(200, outputSummary)
					: jsonResponse(422, linkMissingBody)
			) as unknown as typeof fetch

			await expect(service.getKycLogs("tid-mod-422", { requireModules: true })).resolves.toEqual(
				outputSummary
			)
			expect(calledUrls()).toEqual([
				expect.stringContaining("/v1/link-kyc/results"),
				expect.stringContaining("/v1/output"),
			])
			expect(mockRememberModulesAbsent).toHaveBeenCalledWith("tid-mod-422")
		})

		it("skips Link KYC once it is known to have no modules", async () => {
			mockLoadLookupState.mockResolvedValue({
				skipped: false,
				source: "output",
				linkKycModulesAbsent: true,
				createdAt: null,
			})
			global.fetch = jest.fn(async () =>
				jsonResponse(200, outputSummary)
			) as unknown as typeof fetch

			await service.getKycLogs("tid-mod-absent", { requireModules: true })
			expect(calledUrls()).toEqual([expect.stringContaining("/v1/output")])
		})

		it("caches module lookups separately from normal lookups", async () => {
			global.fetch = jest.fn(async (url: string | URL) =>
				String(url).includes("/v1/output")
					? jsonResponse(200, outputSummary)
					: jsonResponse(200, modulePayload)
			) as unknown as typeof fetch

			await expect(service.getKycLogs("tid-mixed")).resolves.toEqual(outputSummary)
			await expect(service.getKycLogs("tid-mixed", { requireModules: true })).resolves.toEqual(
				modulePayload
			)
			expect(calledUrls()).toHaveLength(2)
		})
	})

	it("does not fall back on unrelated output errors", async () => {
		global.fetch = jest
			.fn()
			.mockResolvedValue(
				jsonResponse(401, { status: "failure", result: { error: "Unauthorized" } })
			) as unknown as typeof fetch

		await expect(service.getKycLogs("tid-auth")).rejects.toThrow(/401/)
		expect(global.fetch).toHaveBeenCalledTimes(1)
		expect(mockMarkNotFound).not.toHaveBeenCalled()
	})

	it("logs only status, code, and transaction id when the Logs API returns a body", async () => {
		const secret = "PII-SECRET-hv-body-9f3c-do-not-log"
		const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)
		const log = jest.spyOn(Logger.prototype, "log").mockImplementation(() => undefined)
		const error = jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined)
		const debug = jest.spyOn(Logger.prototype, "debug").mockImplementation(() => undefined)
		const verbose = jest.spyOn(Logger.prototype, "verbose").mockImplementation(() => undefined)
		const logged = () =>
			[warn, log, error, debug, verbose].flatMap(spy =>
				spy.mock.calls.map(args => args.map(arg => String(arg)).join(" "))
			)
		try {
			global.fetch = jest.fn(async () =>
				jsonResponse(500, {
					status: "failure",
					message: secret,
					result: { raw: secret, documentNumber: "P1234567" },
				})
			) as unknown as typeof fetch

			let thrown: Error | undefined
			try {
				await service.getKycLogs("tid-pii-500")
			} catch (caught) {
				thrown = caught as Error
			}
			expect(thrown).toBeInstanceOf(Error)
			expect(thrown?.message).toContain("status=500")
			expect(thrown?.message).toContain(`code=${HV_LOGS_HTTP}`)
			expect(thrown?.message).toContain("transactionId=tid-pii-500")
			expect(logged().join("\n")).toContain("status=500")
			expect(logged().join("\n")).toContain(`code=${HV_LOGS_HTTP}`)
			expect(logged().join("\n")).toContain("transactionId=tid-pii-500")
			for (const line of [thrown?.message ?? "", ...logged()]) {
				expect(line).not.toContain(secret)
				expect(line).not.toContain("P1234567")
			}

			warn.mockClear()
			log.mockClear()
			error.mockClear()
			debug.mockClear()
			verbose.mockClear()
			global.fetch = jest.fn(async () =>
				jsonResponse(429, { status: "failure", message: secret, documentNumber: "P1234567" })
			) as unknown as typeof fetch
			let rateError: Error | undefined
			try {
				await service.getKycLogs("tid-pii-429")
			} catch (caught) {
				rateError = caught as Error
			}
			expect(rateError).toBeInstanceOf(HypervergeRateLimitError)
			expect(rateError?.message).toContain("status=429")
			expect(rateError?.message).toContain(`code=${HV_LOGS_RATE_LIMIT}`)
			expect(rateError?.message).toContain("transactionId=tid-pii-429")
			expect(logged().join("\n")).toContain("status=429")
			expect(logged().join("\n")).toContain(`code=${HV_LOGS_RATE_LIMIT}`)
			expect(logged().join("\n")).toContain("transactionId=tid-pii-429")
			for (const line of [rateError?.message ?? "", ...logged()]) {
				expect(line).not.toContain(secret)
				expect(line).not.toContain("P1234567")
			}
		} finally {
			warn.mockRestore()
			log.mockRestore()
			error.mockRestore()
			debug.mockRestore()
			verbose.mockRestore()
		}
	})

	it("marks the transaction not-found when both endpoints miss it, so the next call is free", async () => {
		const missing = {
			status: "failure",
			statusCode: 400,
			result: { error: "TransactionId not found" },
		}
		global.fetch = jest.fn(async () => jsonResponse(400, missing)) as unknown as typeof fetch

		await expect(service.getKycLogs("missing-tid")).rejects.toBeInstanceOf(
			HypervergeTransactionNotFoundError
		)
		expect(calledUrls()).toHaveLength(2)
		expect(mockMarkNotFound).toHaveBeenCalledWith("missing-tid")

		mockLoadLookupState.mockResolvedValue({ skipped: true, source: null, createdAt: null })
		await expect(service.getKycLogs("missing-tid")).rejects.toBeInstanceOf(
			HypervergeTransactionNotFoundError
		)
		expect(calledUrls()).toHaveLength(2)
	})

	it("does not permanently mark a fresh transaction whose output is still empty", async () => {
		mockLoadLookupState.mockResolvedValue({ skipped: false, source: null, createdAt: new Date() })
		global.fetch = jest.fn(async (url: string | URL) =>
			String(url).includes("/v1/output")
				? jsonResponse(200, { status: "success", result: {} })
				: jsonResponse(422, linkMissingBody)
		) as unknown as typeof fetch

		await expect(service.getKycLogs("fresh-tid")).rejects.toBeInstanceOf(
			HypervergeTransactionNotFoundError
		)
		expect(mockMarkNotFound).not.toHaveBeenCalled()
	})

	it("does not permanently mark an old transaction whose output stays empty after Link KYC misses", async () => {
		mockLoadLookupState.mockResolvedValue({
			skipped: false,
			source: null,
			createdAt: new Date(Date.now() - 60 * 60_000),
		})
		global.fetch = jest.fn(async (url: string | URL) =>
			String(url).includes("/v1/output")
				? jsonResponse(200, { status: "success", result: {} })
				: jsonResponse(422, linkMissingBody)
		) as unknown as typeof fetch

		await expect(service.getKycLogs("old-tid")).rejects.toBeInstanceOf(
			HypervergeTransactionNotFoundError
		)
		expect(mockMarkNotFound).not.toHaveBeenCalled()
	})

	it("does not call HyperVerge when the transaction is permanently skipped", async () => {
		mockLoadLookupState.mockResolvedValue({ skipped: true, source: null, createdAt: null })
		global.fetch = jest.fn() as unknown as typeof fetch

		await expect(service.getKycLogs("skipped-tid")).rejects.toBeInstanceOf(
			HypervergeTransactionNotFoundError
		)
		expect(global.fetch).not.toHaveBeenCalled()
	})

	it("re-fetches both endpoints and clears the skip when retryNotFound is set", async () => {
		mockLoadLookupState.mockResolvedValue({ skipped: true, source: "output", createdAt: null })
		mockClearNotFound.mockResolvedValue(true)
		global.fetch = jest.fn(async (url: string | URL) =>
			String(url).includes("/v1/output")
				? jsonResponse(200, detailedOutput)
				: jsonResponse(422, linkMissingBody)
		) as unknown as typeof fetch

		await expect(
			service.getKycLogs("retry-tid", { fresh: true, retryNotFound: true })
		).resolves.toEqual(detailedOutput)
		expect(calledUrls().some(url => url.includes("/v1/output"))).toBe(true)
		expect(mockClearNotFound).toHaveBeenCalledWith("retry-tid")
		expect(mockMarkNotFound).not.toHaveBeenCalled()
	})

	it("shares one HTTP fetch between concurrent callers", async () => {
		let release: () => void = () => {}
		const gate = new Promise<void>(resolve => {
			release = resolve
		})
		global.fetch = jest.fn(async () => {
			await gate
			return jsonResponse(200, detailedOutput)
		}) as unknown as typeof fetch

		const calls = Promise.all([
			service.getKycLogs("tid-shared"),
			service.getKycLogs("tid-shared"),
			service.getKycLogs("tid-shared"),
		])
		await new Promise(resolve => setImmediate(resolve))
		release()
		const results = await calls
		expect(results).toEqual([detailedOutput, detailedOutput, detailedOutput])
		expect(global.fetch).toHaveBeenCalledTimes(1)
	})

	it("reuses cached logs unless fresh is requested", async () => {
		global.fetch = jest.fn(async () => jsonResponse(200, detailedOutput)) as unknown as typeof fetch

		await service.getKycLogs("tid-cache")
		await service.getKycLogs("tid-cache")
		expect(global.fetch).toHaveBeenCalledTimes(1)

		await service.getKycLogs("tid-cache", { fresh: true })
		expect(global.fetch).toHaveBeenCalledTimes(2)
	})

	it("throws HypervergeRateLimitError when the local Results RPM budget is exhausted", async () => {
		process.env.HYPERVERGE_RESULTS_MAX_RPM = "1"
		resetHypervergeResultsRateLimitForTests()
		global.fetch = jest.fn(async () => jsonResponse(200, detailedOutput)) as unknown as typeof fetch
		await service.getKycLogs("tid-budget-1")

		global.fetch = jest.fn() as unknown as typeof fetch
		await expect(service.getKycLogs("tid-budget-2")).rejects.toBeInstanceOf(
			HypervergeRateLimitError
		)
		expect(global.fetch).not.toHaveBeenCalled()
	})

	it("uses the shared limiter when registered and throws when it denies", async () => {
		const limiter = jest.fn(async () => false)
		setHypervergeResultsSharedLimiter(limiter)
		global.fetch = jest.fn() as unknown as typeof fetch

		await expect(service.getKycLogs("tid-shared-deny")).rejects.toBeInstanceOf(
			HypervergeRateLimitError
		)
		expect(limiter).toHaveBeenCalledWith(80)
		expect(global.fetch).not.toHaveBeenCalled()
	})

	it("falls back to the in-process budget when the shared limiter errors", async () => {
		setHypervergeResultsSharedLimiter(async () => {
			throw new Error("redis down")
		})
		global.fetch = jest.fn(async () => jsonResponse(200, detailedOutput)) as unknown as typeof fetch

		await expect(service.getKycLogs("tid-shared-err")).resolves.toEqual(detailedOutput)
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
		expect(mockMarkNotFound).not.toHaveBeenCalled()
	})
})
