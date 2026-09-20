import { SessionLivenessService } from "./session-liveness.service"

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		update: jest.fn(),
		insert: jest.fn(),
		transaction: jest.fn(),
	},
}))

jest.mock("@/config/env.config", () => ({
	env: {
		CORS_ORIGINS: "http://localhost:3001",
		NODE_ENV: "test",
	},
	publicAppUrl: () => "http://localhost:3001",
}))

jest.mock("@/modules/v1/auth-profile/lib/expire-enp-identity-if-needed", () => ({
	expireIdentityIfNeeded: jest.fn(),
}))

jest.mock("@/modules/v1/sessions/lib/is-dev-session-liveness-bypass", () => ({
	isDevSessionLivenessBypass: jest.fn(async () => false),
}))

jest.mock("@/modules/v1/onboarding/lib/apply-liveness-from-hyperverge-output", () => ({
	applyLivenessDecisionFromHypervergeOutput: jest.fn(),
}))

jest.mock("@/modules/v1/sessions/lib/manila-calendar-date", () => ({
	manilaCalendarDate: () => "2026-09-18",
}))

describe("SessionLivenessService startDailyLiveness (hv txn)", () => {
	const mockDb = require("@/common/database/database.client").db as {
		select: jest.Mock
		insert: jest.Mock
	}

	const startHostedWorkflow = jest.fn()
	const fetchImageUrlAsDataUrl = jest.fn()
	const getKycLogs = jest.fn()
	let service: SessionLivenessService
	const inserted: unknown[] = []

	beforeEach(() => {
		jest.clearAllMocks()
		inserted.length = 0
		mockDb.insert.mockImplementation(() => ({
			values: async (vals: unknown) => {
				inserted.push(vals)
			},
		}))
		startHostedWorkflow.mockResolvedValue({
			status: "success",
			result: { startKycUrl: "https://hv.example/start" },
		})
		getKycLogs.mockResolvedValue({
			result: {
				faceImage: "https://cdn.example/face.jpg",
			},
		})
		fetchImageUrlAsDataUrl.mockResolvedValue("data:image/jpeg;base64,abc")
		service = new SessionLivenessService(
			{
				getWorkflowOutput: jest.fn(),
				livenessWorkflowId: () => "workflow_liveness",
				startHostedWorkflow,
			} as never,
			{ getKycLogs, fetchImageUrlAsDataUrl } as never
		)
	})

	function selectLimit(rows: unknown[]) {
		return {
			from: () => ({
				where: () => ({
					limit: async () => rows,
					orderBy: () => ({
						limit: async () => rows,
					}),
				}),
			}),
		}
	}

	it("inserts hyperverge_transactions with workflowKind liveness before launch", async () => {
		const enp = {
			userId: "u1",
			identityStatus: "verified",
			latestHypervergeTxnId: "hv-row-1",
			subOrgId: "so1",
		}
		const client: unknown[] = []
		const user = { platformRole: "client" }

		mockDb.select
			// hasDailyLivenessPass
			.mockReturnValueOnce(selectLimit([]))
			// startDaily: enp, client, user
			.mockReturnValueOnce(selectLimit([enp]))
			.mockReturnValueOnce(selectLimit(client))
			.mockReturnValueOnce(selectLimit([user]))
			// resolveReferenceInputImage: enp, client
			.mockReturnValueOnce(selectLimit([enp]))
			.mockReturnValueOnce(selectLimit(client))
			// profile txn hvTransactionId
			.mockReturnValueOnce(selectLimit([{ hvTransactionId: "KYC_TXN_1" }]))

		const result = await service.startDailyLiveness("u1", "/profile?focus=liveness")

		expect(result.alreadyVerified).toBe(false)
		expect(result.redirectUrl).toBe("https://hv.example/start")
		expect(startHostedWorkflow).toHaveBeenCalled()

		const hvInsert = inserted.find(
			(row): row is Record<string, unknown> =>
				Boolean(row && typeof row === "object" && "hvTransactionId" in row)
		)
		expect(hvInsert).toBeDefined()
		expect(hvInsert?.userId).toBe("u1")
		expect(hvInsert?.status).toBe("started")
		expect(hvInsert?.hvTransactionId).toBe(result.transactionId)
		expect(hvInsert?.rawResponseJson).toEqual({
			workflowKind: "liveness",
			workflowId: "workflow_liveness",
		})
	})
})
