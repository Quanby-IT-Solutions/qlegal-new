import {
	buildHyperbotForwardBodyFor,
	buildHyperbotKycForwardBody,
	forwardDecisionFor,
	HYPERBOT_FORWARD_TIMEOUT_MS,
	loadHyperbotForwardContext,
	postHyperbotForward,
	resetHyperbotKycForwardForTests,
	resolveHyperbotForwardSettings,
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
			source: "live",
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

	it.each(["kyc_in_progress", "error"])("skips %s", applicationStatus => {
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
			source: "live",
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

describe("forwardDecisionFor", () => {
	it("maps decided statuses and keeps user_cancelled as its own label", () => {
		expect(forwardDecisionFor("auto_approved")).toBe("success")
		expect(forwardDecisionFor("manually_declined")).toBe("fail")
		expect(forwardDecisionFor("needs_review")).toBe("needs_review")
		expect(forwardDecisionFor("user_cancelled")).toBe("user_cancelled")
		expect(forwardDecisionFor("User Cancelled")).toBe("user_cancelled")
	})

	it("returns null for in-progress statuses", () => {
		expect(forwardDecisionFor("started")).toBeNull()
		expect(forwardDecisionFor("kyc_in_progress")).toBeNull()
		expect(forwardDecisionFor(null)).toBeNull()
	})
})

describe("Hyper Bot payload labels", () => {
	it("marks live sends with source live and no historical flag", () => {
		const body = buildHyperbotKycForwardBody(
			{ transactionId: "hv-1", applicationStatus: "auto_approved" },
			onboardingContext
		)
		expect(body).toMatchObject({ source: "live", decisionStatus: "success" })
		expect(body).not.toHaveProperty("historical")
		expect(body).not.toHaveProperty("notarioRecord")
	})

	it("marks backfill sends historical", () => {
		const body = buildHyperbotKycForwardBody(
			{ transactionId: "hv-1", applicationStatus: "needs_review" },
			onboardingContext,
			{ source: "backfill" }
		)
		expect(body).toMatchObject({ source: "backfill", historical: true })
	})

	it("forwards a cancel with applicationStatus user_cancelled", () => {
		const body = buildHyperbotKycForwardBody(
			{ transactionId: "hv-1", applicationStatus: "user_cancelled" },
			onboardingContext
		)
		expect(body).toMatchObject({
			transactionId: "hv-1",
			applicationStatus: "user_cancelled",
			decisionStatus: "user_cancelled",
			source: "live",
		})
	})

	it("adds notarioRecord false and HyperVerge's raw fields for an unknown transaction", async () => {
		const loadContext = jest.fn()
		const body = await buildHyperbotForwardBodyFor(
			{
				transactionId: "c6cbbec0-x",
				applicationStatus: "auto_declined",
				status: "auto_declined",
				workflowId: "workflow_abc",
				metadata: { appId: "app_xyz" },
				userDetails: { fullName: "Jane Doe" },
			},
			{ notarioRecord: false, loadContext, log: logger() }
		)
		expect(loadContext).not.toHaveBeenCalled()
		expect(body).toEqual({
			transactionId: "c6cbbec0-x",
			hypervergeTransactionId: "c6cbbec0-x",
			applicationStatus: "auto_declined",
			decisionStatus: "fail",
			source: "live",
			notarioRecord: false,
			status: "auto_declined",
			workflowId: "workflow_abc",
			appId: "app_xyz",
		})
		expect(JSON.stringify(body)).not.toContain("Jane")
	})
})

describe("resolveHyperbotForwardSettings", () => {
	beforeEach(() => resetHyperbotKycForwardForTests())

	it("uses the env URL and secret", () => {
		expect(resolveHyperbotForwardSettings({}, logger())).toEqual({
			url: "https://hyperbot.example/hook",
			secret: SECRET,
		})
	})

	it("is off when the URL or secret is blank", () => {
		expect(resolveHyperbotForwardSettings({ url: " " }, logger())).toBeNull()
		expect(resolveHyperbotForwardSettings({ secret: " " }, logger())).toBeNull()
	})

	it("refuses plain http except to a loopback test receiver", () => {
		const log = logger()
		expect(resolveHyperbotForwardSettings({ url: "http://hyperbot.example/hook" }, log)).toBeNull()
		expect(log.warn).toHaveBeenCalledWith("HYPERBOT_FORWARD_DISABLED reason=non_https")
		expect(resolveHyperbotForwardSettings({ url: "http://127.0.0.1:18765/hyperbot" }, log)).toEqual(
			{
				url: "http://127.0.0.1:18765/hyperbot",
				secret: SECRET,
			}
		)
	})

	it("refuses credentials in the URL", () => {
		expect(
			resolveHyperbotForwardSettings({ url: "https://a:b@hyperbot.example/x" }, logger())
		).toBeNull()
	})
})

describe("postHyperbotForward", () => {
	const body = {
		transactionId: "hv-1",
		hypervergeTransactionId: "hv-1",
		applicationStatus: "auto_approved",
		decisionStatus: "success" as const,
	}

	it("posts the bearer token with a 10s timeout and classifies the answer", async () => {
		const fetchImpl = jest.fn().mockResolvedValue(response(200))
		const result = await postHyperbotForward(
			"https://hyperbot.example/hook",
			SECRET,
			body,
			fetchImpl
		)
		expect(result).toMatchObject({ kind: "ok", status: 200 })
		const init = fetchImpl.mock.calls[0]?.[1] as RequestInit & { headers: Record<string, string> }
		expect(init.method).toBe("POST")
		expect(init.headers.Authorization).toBe(`Bearer ${SECRET}`)
		expect(init.redirect).toBe("manual")
		expect(init.signal).toBeDefined()
		expect(HYPERBOT_FORWARD_TIMEOUT_MS).toBe(10_000)
		expect(JSON.parse(String(init.body))).toEqual(body)
	})

	it("treats 5xx as server, 4xx and 3xx as client", async () => {
		const post = (status: number) =>
			postHyperbotForward(
				"https://h.example/x",
				SECRET,
				body,
				jest.fn().mockResolvedValue(response(status))
			)
		await expect(post(503)).resolves.toMatchObject({ kind: "server", status: 503 })
		await expect(post(401)).resolves.toMatchObject({ kind: "client", status: 401 })
		await expect(post(302)).resolves.toMatchObject({ kind: "client", status: 302 })
	})

	it("treats a network error as server and keeps the secret out of the error", async () => {
		const fetchImpl = jest.fn().mockRejectedValue(new Error(`connect failed ${SECRET}`))
		const result = await postHyperbotForward("https://h.example/x", SECRET, body, fetchImpl)
		expect(result.kind).toBe("server")
		expect(result.status).toBeNull()
		expect(result.error).not.toContain(SECRET)
	})
})

describe("loadHyperbotForwardContext", () => {
	it("loads the local KYC row so the body carries Notario ids", async () => {
		const mockDb = require("@/common/database/database.client").db as { select: jest.Mock }
		mockDb.select.mockReturnValue({
			from: () => ({ where: () => ({ limit: async () => [onboardingContext] }) }),
		})
		await expect(loadHyperbotForwardContext("hv-1")).resolves.toEqual(onboardingContext)
		const body = await buildHyperbotForwardBodyFor(
			{ transactionId: "hv-1", applicationStatus: "auto_approved" },
			{ log: logger() }
		)
		expect(body).toMatchObject({ notarioUserId: "user-1", notarioKycId: "kyc-1" })
	})
})
