import { env } from "@/config/env.config"

import {
	buildHyperbotKycForwardBody,
	claimHyperbotKycForward,
	deliverHyperbotKycForward,
	HYPERBOT_FORWARD_CLAIM_EVENT,
	HYPERBOT_FORWARD_CLAIM_TARGET,
	HYPERBOT_FORWARD_RETRY_DELAYS_MS,
	HYPERBOT_FORWARD_TIMEOUT_MS,
	loadHyperbotForwardContext,
	resetHyperbotKycForwardForTests,
	scheduleHyperbotForwardForDecision,
	scheduleHyperbotKycForward,
	type HyperbotForwardContext,
	type HyperbotForwardLog,
} from "./hyperbot-kyc-forward"

jest.mock("@/config/env.config", () => ({
	env: {
		HYPERBOT_FORWARD_URL: "https://hyperbot.example/hook",
		HYPERBOT_WEBHOOK_SECRET: "super-secret-value",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), transaction: jest.fn() },
}))

type ClaimRow = {
	eventType: string
	targetTable: string
	targetId: string
	payload: { decisionStatus: string }
}

/** In-memory stand-in for the audit_events ledger. Transactions run one at a time, like the advisory lock. */
const claimRows: ClaimRow[] = []
const claimExecutes: unknown[] = []
function installClaimLedger(): void {
	claimRows.length = 0
	claimExecutes.length = 0
	let lock: Promise<unknown> = Promise.resolve()
	const mockDb = require("@/common/database/database.client").db as { transaction: jest.Mock }
	mockDb.transaction.mockImplementation((fn: (tx: unknown) => Promise<unknown>) => {
		const tx = {
			execute: async (query: unknown) => {
				claimExecutes.push(query)
				return []
			},
			select: () => ({
				from: () => ({
					where: () => ({
						orderBy: () => ({
							limit: async () => claimRows.slice(-1).map(row => ({ payload: row.payload })),
						}),
					}),
				}),
			}),
			insert: () => ({
				values: async (row: ClaimRow) => {
					await new Promise(resolve => setImmediate(resolve))
					claimRows.push(row)
				},
			}),
		}
		const run = lock.then(() => fn(tx))
		lock = run.catch(() => undefined)
		return run
	})
}

const mockedEnv = env as { HYPERBOT_FORWARD_URL?: string; HYPERBOT_WEBHOOK_SECRET?: string }
const SECRET = "super-secret-value"

const onboardingContext: HyperbotForwardContext = {
	id: "kyc-1",
	userId: "user-1",
	hvTransactionId: "hv-1",
	rawResponseJson: {
		workflowKind: "onboarding",
		dedupeReview: { status: "rejected", reason: "duplicate_identity" },
	},
	ocrJson: null,
	hvResultsJson: null,
}

function response(status: number): Response {
	return new Response(null, { status })
}

function logger(): HyperbotForwardLog & {
	info: jest.Mock
	warn: jest.Mock
	error: jest.Mock
	lines: () => string
} {
	const info = jest.fn()
	const warn = jest.fn()
	const error = jest.fn()
	return {
		info,
		warn,
		error,
		lines: () => [...info.mock.calls, ...warn.mock.calls, ...error.mock.calls].flat().join("\n"),
	}
}

function declinedWebhook() {
	return {
		eventType: "FINISH_TRANSACTION_WEBHOOK",
		eventTime: "2026-12-12T13:05:42.120Z",
		eventVersion: "1.0.0",
		eventId: "evt-1",
		applicationStatus: "auto_declined",
		transactionId: "hv-1",
		userDetails: {
			fullName: "Jane Doe",
			idNumber: "123456789012",
			address: "1 Rizal Street",
			idType: "philsys",
		},
		result: {
			flagsFound: [
				{ module: "module_id", flags: { blur: "Document is blurry" } },
				{ module: "module_id", flags: { name: "Name is Jane Doe" } },
			],
			results: [
				{
					moduleId: "module_liveness",
					apiResponse: {
						result: {
							details: { liveFace: { value: "yes" } },
							summary: { action: "pass" },
						},
					},
				},
				{
					moduleId: "module_facematch",
					apiResponse: {
						result: {
							details: { match: { value: "no" } },
							summary: { action: "fail" },
						},
					},
				},
			],
		},
	}
}

describe("buildHyperbotKycForwardBody", () => {
	it("forwards decided KYC results with checks and Notario ids, without personal data", () => {
		const body = buildHyperbotKycForwardBody(declinedWebhook(), onboardingContext)
		expect(body).toEqual({
			transactionId: "hv-1",
			hypervergeTransactionId: "hv-1",
			applicationStatus: "auto_declined",
			decisionStatus: "fail",
			eventType: "FINISH_TRANSACTION_WEBHOOK",
			eventTime: "2026-12-12T13:05:42.120Z",
			eventVersion: "1.0.0",
			eventId: "evt-1",
			notarioUserId: "user-1",
			notarioKycId: "kyc-1",
			idType: "Philippine National ID",
			faceMatch: { match: "no", action: "fail" },
			liveness: { liveFace: "yes", action: "pass" },
			declineReasons: ["ID: Document is blurry", "duplicate_identity"],
		})
		const encoded = JSON.stringify(body)
		expect(encoded).not.toContain("Jane Doe")
		expect(encoded).not.toContain("123456789012")
		expect(encoded).not.toContain("Rizal")
	})

	it.each(["auto_approved", "needs_review", "manually_approved", "manually_declined"])(
		"includes %s",
		applicationStatus => {
			const body = buildHyperbotKycForwardBody(
				{ transactionId: "hv-1", applicationStatus },
				onboardingContext
			)
			expect(body?.applicationStatus).toBe(applicationStatus)
			expect(body?.decisionStatus).toBeTruthy()
		}
	)

	it.each(["kyc_in_progress", "user_cancelled", "error"])("skips %s", applicationStatus => {
		expect(
			buildHyperbotKycForwardBody({ transactionId: "hv-1", applicationStatus }, onboardingContext)
		).toBeNull()
	})

	it("skips liveness and face-auth workflows", () => {
		expect(
			buildHyperbotKycForwardBody(
				{ transactionId: "hv-1", applicationStatus: "auto_approved" },
				{ ...onboardingContext, rawResponseJson: { workflowKind: "liveness" } }
			)
		).toBeNull()
		expect(
			buildHyperbotKycForwardBody(
				{ transactionId: "hv-1", applicationStatus: "auto_declined" },
				{ ...onboardingContext, rawResponseJson: { workflowKind: "faceauth" } }
			)
		).toBeNull()
	})

	it("still forwards when the local row is missing", () => {
		const body = buildHyperbotKycForwardBody(
			{
				transactionId: "hv-9",
				applicationStatus: "needs_review",
				eventType: "MANUAL_REVIEW_STATUS_UPDATE",
			},
			null
		)
		expect(body).toEqual({
			transactionId: "hv-9",
			hypervergeTransactionId: "hv-9",
			applicationStatus: "needs_review",
			decisionStatus: "needs_review",
			eventType: "MANUAL_REVIEW_STATUS_UPDATE",
		})
	})

	it("puts a needs_review flag and dedupe reason on reviewReasons", () => {
		const body = buildHyperbotKycForwardBody(
			{
				transactionId: "hv-1",
				applicationStatus: "needs_review",
				reviewReason: "blurred_id",
				result: { flagsFound: [{ module: "module_id", flags: { blur: "Document is blurry" } }] },
			},
			{
				...onboardingContext,
				rawResponseJson: {
					workflowKind: "onboarding",
					dedupeReview: { status: "pending", reason: "duplicate_suspected" },
				},
			}
		)
		expect(body?.reviewReasons).toEqual([
			"blurred_id",
			"ID: Document is blurry",
			"duplicate_suspected",
		])
		expect(body?.declineReasons).toBeUndefined()
	})
})

describe("deliverHyperbotKycForward", () => {
	beforeEach(() => {
		resetHyperbotKycForwardForTests()
		installClaimLedger()
		mockedEnv.HYPERBOT_FORWARD_URL = "https://hyperbot.example/hook"
		mockedEnv.HYPERBOT_WEBHOOK_SECRET = SECRET
	})

	it("is a no-op when the URL or secret is unset", async () => {
		const fetchImpl = jest.fn()
		const log = logger()
		mockedEnv.HYPERBOT_FORWARD_URL = ""
		await deliverHyperbotKycForward(declinedWebhook(), {
			fetch: fetchImpl,
			loadContext: async () => onboardingContext,
			log,
		})
		mockedEnv.HYPERBOT_FORWARD_URL = "https://hyperbot.example/hook"
		mockedEnv.HYPERBOT_WEBHOOK_SECRET = "   "
		await deliverHyperbotKycForward(declinedWebhook(), {
			fetch: fetchImpl,
			loadContext: async () => onboardingContext,
			log,
		})
		expect(fetchImpl).not.toHaveBeenCalled()
		expect(log.lines()).not.toContain(SECRET)
	})

	it("does not call Hyper Bot over http", async () => {
		mockedEnv.HYPERBOT_FORWARD_URL = "http://hyperbot.example/hook"
		const fetchImpl = jest.fn()
		const log = logger()
		await deliverHyperbotKycForward(declinedWebhook(), {
			fetch: fetchImpl,
			loadContext: async () => onboardingContext,
			log,
		})
		expect(fetchImpl).not.toHaveBeenCalled()
		expect(log.warn).toHaveBeenCalledWith("HYPERBOT_FORWARD_DISABLED reason=non_https")
		expect(log.lines()).not.toContain(SECRET)
	})

	it("posts the bearer token with a 10s timeout and does not log it", async () => {
		const fetchImpl = jest.fn().mockResolvedValue(response(202))
		const log = logger()
		await deliverHyperbotKycForward(declinedWebhook(), {
			fetch: fetchImpl,
			loadContext: async () => onboardingContext,
			log,
		})
		expect(fetchImpl).toHaveBeenCalledTimes(1)
		const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit]
		expect(url).toBe("https://hyperbot.example/hook")
		expect(init.method).toBe("POST")
		expect(init.redirect).toBe("manual")
		const headers = init.headers as Record<string, string>
		expect(headers.Authorization).toBe(`Bearer ${SECRET}`)
		expect(headers["Content-Type"]).toBe("application/json")
		expect(init.signal).toBeInstanceOf(AbortSignal)
		const body = JSON.parse(String(init.body)) as { transactionId: string }
		expect(body.transactionId).toBe("hv-1")
		expect(log.info).toHaveBeenCalledWith(
			"HYPERBOT_FORWARD_OK transactionId=hv-1 applicationStatus=auto_declined httpStatus=202"
		)
		expect(log.lines()).not.toContain(SECRET)
		expect(log.lines()).not.toContain("Authorization")
		expect(HYPERBOT_FORWARD_TIMEOUT_MS).toBe(10_000)
	})

	it("does not retry 401, 403, or other 4xx", async () => {
		const sleep = jest.fn(async () => undefined)
		for (const status of [401, 403, 400, 422]) {
			claimRows.length = 0
			const fetchImpl = jest.fn().mockResolvedValue(response(status))
			const log = logger()
			await deliverHyperbotKycForward(declinedWebhook(), {
				fetch: fetchImpl,
				sleep,
				loadContext: async () => onboardingContext,
				log,
			})
			expect(fetchImpl).toHaveBeenCalledTimes(1)
			expect(log.lines()).not.toContain(SECRET)
			expect(log.lines()).toContain(`httpStatus=${status}`)
		}
		expect(sleep).not.toHaveBeenCalled()
	})

	it("retries 5xx, timeouts, and network errors then stops", async () => {
		const sleep = jest.fn(async () => undefined)
		const fetchImpl = jest
			.fn()
			.mockRejectedValueOnce(new Error(`connect ECONNRESET Bearer ${SECRET}`))
			.mockResolvedValueOnce(response(503))
			.mockResolvedValueOnce(response(500))
			.mockResolvedValueOnce(response(502))
		const log = logger()
		await deliverHyperbotKycForward(
			{ transactionId: "hv-1", applicationStatus: "auto_approved" },
			{
				fetch: fetchImpl,
				sleep,
				loadContext: async () => ({
					...onboardingContext,
					rawResponseJson: { workflowKind: "onboarding" },
				}),
				log,
			}
		)
		expect(fetchImpl).toHaveBeenCalledTimes(4)
		expect((sleep.mock.calls as unknown[][]).map(call => call[0])).toEqual([
			...HYPERBOT_FORWARD_RETRY_DELAYS_MS,
		])
		expect(String(log.error.mock.calls)).toContain("HYPERBOT_FORWARD_GAVE_UP")
		expect(log.lines()).not.toContain(SECRET)
		expect(log.lines()).toContain("Bearer [redacted]")
	})

	it("accepts the next 2xx after a retry", async () => {
		const sleep = jest.fn(async () => undefined)
		const fetchImpl = jest
			.fn()
			.mockResolvedValueOnce(response(500))
			.mockResolvedValueOnce(response(200))
		const log = logger()
		await deliverHyperbotKycForward(
			{ transactionId: "hv-1", applicationStatus: "needs_review" },
			{ fetch: fetchImpl, sleep, loadContext: async () => onboardingContext, log }
		)
		expect(fetchImpl).toHaveBeenCalledTimes(2)
		expect(sleep).toHaveBeenCalledTimes(1)
		expect(sleep).toHaveBeenCalledWith(30_000)
		expect(log.info).toHaveBeenCalledWith(
			"HYPERBOT_FORWARD_OK transactionId=hv-1 applicationStatus=needs_review httpStatus=200"
		)
	})

	it("forwards without Notario ids when the lookup fails", async () => {
		const fetchImpl = jest.fn().mockResolvedValue(response(200))
		const log = logger()
		await deliverHyperbotKycForward(
			{ transactionId: "hv-1", applicationStatus: "manually_declined" },
			{
				fetch: fetchImpl,
				loadContext: async () => {
					throw new Error(`db down Bearer ${SECRET}`)
				},
				log,
			}
		)
		const init = fetchImpl.mock.calls[0]?.[1] as RequestInit
		expect(JSON.parse(String(init.body))).toMatchObject({
			transactionId: "hv-1",
			applicationStatus: "manually_declined",
			decisionStatus: "fail",
			hypervergeTransactionId: "hv-1",
		})
		expect(log.lines()).not.toContain(SECRET)
		expect(log.warn).toHaveBeenCalledWith(
			expect.stringContaining("HYPERBOT_FORWARD_CONTEXT_UNAVAILABLE")
		)
	})

	it("loads the local KYC row when no loader is injected", async () => {
		const mockDb = require("@/common/database/database.client").db as { select: jest.Mock }
		mockDb.select.mockReturnValue({
			from: () => ({
				where: () => ({
					limit: async () => [onboardingContext],
				}),
			}),
		})
		await expect(loadHyperbotForwardContext("hv-1")).resolves.toEqual(onboardingContext)
		const fetchImpl = jest.fn().mockResolvedValue(response(200))
		await deliverHyperbotKycForward(
			{ transactionId: "hv-1", applicationStatus: "auto_approved" },
			{ fetch: fetchImpl, log: logger() }
		)
		const init = fetchImpl.mock.calls[0]?.[1] as RequestInit
		expect(JSON.parse(String(init.body))).toMatchObject({
			notarioUserId: "user-1",
			notarioKycId: "kyc-1",
		})
	})
})

describe("scheduleHyperbotKycForward", () => {
	beforeEach(() => {
		resetHyperbotKycForwardForTests()
		installClaimLedger()
		mockedEnv.HYPERBOT_FORWARD_URL = "https://hyperbot.example/hook"
		mockedEnv.HYPERBOT_WEBHOOK_SECRET = SECRET
	})

	it("returns before the request finishes and never throws", async () => {
		let release: (value: Response) => void = () => undefined
		const fetchImpl = jest.fn(
			() =>
				new Promise<Response>(resolve => {
					release = resolve
				})
		)
		const started = Date.now()
		expect(() =>
			scheduleHyperbotKycForward(
				{ transactionId: "hv-1", applicationStatus: "auto_approved" },
				{
					fetch: fetchImpl,
					loadContext: async () => onboardingContext,
					log: logger(),
				}
			)
		).not.toThrow()
		expect(Date.now() - started).toBeLessThan(500)
		// The claim write takes a few turns of the event loop before the request starts.
		for (let i = 0; i < 20 && fetchImpl.mock.calls.length === 0; i++) {
			await new Promise(resolve => setImmediate(resolve))
		}
		expect(fetchImpl).toHaveBeenCalledTimes(1)
		release(response(200))
		await new Promise(resolve => setImmediate(resolve))
	})
})

describe("Hyper Bot forward dedupe", () => {
	beforeEach(() => {
		resetHyperbotKycForwardForTests()
		mockedEnv.HYPERBOT_FORWARD_URL = "https://hyperbot.example/hook"
		mockedEnv.HYPERBOT_WEBHOOK_SECRET = SECRET
		installClaimLedger()
	})

	const approved = { transactionId: "hv-1", applicationStatus: "auto_approved" }
	const context = async () => ({
		...onboardingContext,
		rawResponseJson: { workflowKind: "onboarding" },
	})

	it("sends a decision once when the webhook and the SDK callback deliver it together", async () => {
		const fetchImpl = jest.fn().mockResolvedValue(response(200))
		const log = logger()
		await Promise.all([
			deliverHyperbotKycForward(
				{ ...approved, eventType: "FINISH_TRANSACTION_WEBHOOK" },
				{ fetch: fetchImpl, loadContext: context, log }
			),
			deliverHyperbotKycForward(
				{ ...approved, status: "auto_approved" },
				{ fetch: fetchImpl, loadContext: context, log }
			),
		])
		expect(fetchImpl).toHaveBeenCalledTimes(1)
		expect(claimRows).toHaveLength(1)
		expect(log.info).toHaveBeenCalledWith(
			"HYPERBOT_FORWARD_ALREADY_SENT transactionId=hv-1 decisionStatus=success"
		)
	})

	it("does not resend a repeated decision from refresh or reconcile", async () => {
		const fetchImpl = jest.fn().mockResolvedValue(response(200))
		for (let i = 0; i < 3; i++) {
			await deliverHyperbotKycForward(approved, {
				fetch: fetchImpl,
				loadContext: context,
				log: logger(),
			})
		}
		expect(fetchImpl).toHaveBeenCalledTimes(1)
	})

	it("sends a later different decision for the same transaction", async () => {
		const fetchImpl = jest.fn().mockResolvedValue(response(200))
		await deliverHyperbotKycForward(
			{ transactionId: "hv-1", applicationStatus: "needs_review" },
			{ fetch: fetchImpl, loadContext: context, log: logger() }
		)
		await deliverHyperbotKycForward(
			{ transactionId: "hv-1", applicationStatus: "manually_declined" },
			{ fetch: fetchImpl, loadContext: context, log: logger() }
		)
		expect(fetchImpl).toHaveBeenCalledTimes(2)
		expect(claimRows.map(row => row.payload.decisionStatus)).toEqual(["needs_review", "fail"])
	})

	it("writes the claim under a transaction-scoped advisory lock", async () => {
		await expect(claimHyperbotKycForward("hv-9", "fail")).resolves.toBe(true)
		await expect(claimHyperbotKycForward("hv-9", "fail")).resolves.toBe(false)
		expect(claimExecutes).toHaveLength(2)
		expect(JSON.stringify(claimExecutes[0])).toContain("pg_advisory_xact_lock")
		expect(claimRows).toHaveLength(1)
		expect(claimRows[0]).toMatchObject({
			eventType: HYPERBOT_FORWARD_CLAIM_EVENT,
			targetTable: HYPERBOT_FORWARD_CLAIM_TARGET,
			targetId: "hv-9",
			payload: { decisionStatus: "fail" },
		})
	})

	it("skips the send and keeps the secret out of logs when the claim cannot be written", async () => {
		const fetchImpl = jest.fn().mockResolvedValue(response(200))
		const log = logger()
		await deliverHyperbotKycForward(approved, {
			fetch: fetchImpl,
			loadContext: context,
			log,
			claim: async () => {
				throw new Error(`db down Bearer ${SECRET}`)
			},
		})
		expect(fetchImpl).not.toHaveBeenCalled()
		expect(String(log.error.mock.calls)).toContain("HYPERBOT_FORWARD_CLAIM_FAILED")
		expect(log.lines()).not.toContain(SECRET)
	})

	it("never claims or sends an in-progress or cancelled status", async () => {
		const fetchImpl = jest.fn().mockResolvedValue(response(200))
		const claim = jest.fn(async () => true)
		for (const applicationStatus of ["kyc_in_progress", "user_cancelled", "started"]) {
			await deliverHyperbotKycForward(
				{ transactionId: "hv-1", applicationStatus },
				{ fetch: fetchImpl, loadContext: context, log: logger(), claim }
			)
		}
		expect(claim).not.toHaveBeenCalled()
		expect(fetchImpl).not.toHaveBeenCalled()
	})
})

describe("scheduleHyperbotForwardForDecision", () => {
	beforeEach(() => {
		mockedEnv.HYPERBOT_FORWARD_URL = "https://hyperbot.example/hook"
		mockedEnv.HYPERBOT_WEBHOOK_SECRET = SECRET
		installClaimLedger()
	})

	it("does nothing for a missing or undecided status", async () => {
		const mockDb = require("@/common/database/database.client").db as { select: jest.Mock }
		mockDb.select.mockClear()
		for (const status of [null, undefined, "", "user_cancelled", "kyc_in_progress"]) {
			expect(() =>
				scheduleHyperbotForwardForDecision(
					{ transactionId: "hv-1", applicationStatus: status },
					status
				)
			).not.toThrow()
		}
		await new Promise(resolve => setImmediate(resolve))
		expect(mockDb.select).not.toHaveBeenCalled()
		expect(claimRows).toHaveLength(0)
	})
})
