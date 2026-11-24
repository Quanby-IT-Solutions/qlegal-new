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

jest.mock("@/modules/v1/platform-modules/lib/daily-liveness-module", () => ({
	isDailyLivenessModuleEnabled: jest.fn(async () => true),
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
	let service: SessionLivenessService
	const inserted: unknown[] = []

	beforeEach(() => {
		jest.clearAllMocks()
		inserted.length = 0
		const { isDailyLivenessModuleEnabled } = require("@/modules/v1/platform-modules/lib/daily-liveness-module")
		isDailyLivenessModuleEnabled.mockResolvedValue(true)
		// Later selects (identity, hearing host) must still expose `.from`.
		mockDb.select.mockImplementation(() => selectLimit([]))
		mockDb.insert.mockImplementation(() => ({
			values: async (vals: unknown) => {
				inserted.push(vals)
			},
		}))
		startHostedWorkflow.mockResolvedValue({
			status: "success",
			result: { startKycUrl: "https://hv.example/start" },
		})
		service = new SessionLivenessService({
			getWorkflowOutput: jest.fn(),
			faceAuthWorkflowId: () => "workflow_liveness_faceauth",
			faceAuthInputs: (uid: string) => ({ uid }),
			startHostedWorkflow,
		} as never)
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

	it("asks a verified user without a face-auth enrollment to verify again, without calling HyperVerge", async () => {
		const enp = {
			userId: "u1",
			identityStatus: "verified",
			latestHypervergeTxnId: "hv-row-1",
			subOrgId: "so1",
		}

		mockDb.select
			// hasDailyLivenessPass
			.mockReturnValueOnce(selectLimit([]))
			// startDaily: enp, client, user
			.mockReturnValueOnce(selectLimit([enp]))
			.mockReturnValueOnce(selectLimit([]))
			.mockReturnValueOnce(selectLimit([{ platformRole: "client" }]))

		await expect(service.startDailyLiveness("u1", "/profile?focus=liveness")).rejects.toMatchObject(
			{ code: "PRECONDITION_FAILED" }
		)
		expect(startHostedWorkflow).not.toHaveBeenCalled()
		expect(inserted).toHaveLength(0)
	})

	it("uses face auth against the dedupe-enrolled UID", async () => {
		const enp = {
			userId: "u1",
			identityStatus: "verified",
			latestHypervergeTxnId: "hv-row-1",
			subOrgId: "so1",
			hypervergeDedupeEnrolledAt: new Date("2026-09-01T00:00:00Z"),
			hypervergeDedupeUid: "KYC_TXN_1",
		}
		const user = { platformRole: "client" }

		mockDb.select
			// hasDailyLivenessPass
			.mockReturnValueOnce(selectLimit([]))
			// startDaily: enp, client, user
			.mockReturnValueOnce(selectLimit([enp]))
			.mockReturnValueOnce(selectLimit([]))
			.mockReturnValueOnce(selectLimit([user]))

		const result = await service.startDailyLiveness("u1", "/profile?focus=liveness")

		expect(result.workflowId).toBe("workflow_liveness_faceauth")
		expect(result.redirectUrl).toBe("https://hv.example/start")
		expect(startHostedWorkflow).toHaveBeenCalledTimes(1)
		expect(startHostedWorkflow.mock.calls[0]?.[0]).toMatchObject({
			workflowId: "workflow_liveness_faceauth",
			inputs: { uid: "KYC_TXN_1" },
		})

		const hvInsert = inserted.find((row): row is Record<string, unknown> =>
			Boolean(row && typeof row === "object" && "hvTransactionId" in row)
		)
		expect(hvInsert?.rawResponseJson).toEqual({
			workflowKind: "faceauth",
			workflowId: "workflow_liveness_faceauth",
			faceAuthUid: "KYC_TXN_1",
		})
	})

	it("does not retry face auth without the UID when HyperVerge rejects the inputs", async () => {
		const enp = {
			userId: "u1",
			identityStatus: "verified",
			subOrgId: "so1",
			hypervergeDedupeEnrolledAt: new Date("2026-09-01T00:00:00Z"),
			hypervergeDedupeUid: "KYC_TXN_1",
		}
		mockDb.select
			.mockReturnValueOnce(selectLimit([]))
			.mockReturnValueOnce(selectLimit([enp]))
			.mockReturnValueOnce(selectLimit([]))
			.mockReturnValueOnce(selectLimit([{ platformRole: "client" }]))
		startHostedWorkflow.mockRejectedValueOnce(new Error("Invalid workflow inputs"))

		await expect(service.startDailyLiveness("u1")).rejects.toThrow("Invalid workflow inputs")
		expect(startHostedWorkflow).toHaveBeenCalledTimes(1)
	})

	it("auto-passes a commission-hearing admin host without a face-auth enrollment", async () => {
		const internals = service as unknown as Record<string, unknown>
		internals.assertLobbyLivenessAccess = jest.fn(async () => ({
			kind: "commission_hearing",
			enpUserId: "admin-1",
		}))
		internals.hasDailyLivenessPass = jest.fn(async () => false)
		internals.loadFaceAuthUid = jest.fn(async () => null)

		mockDb.select
			.mockReturnValueOnce(selectLimit([{ kind: "commission_hearing" }]))
			.mockReturnValueOnce(selectLimit([{ platformRole: "admin" }]))

		const result = await service.startHostedLiveness("admin-1", "apt-1")

		expect(result).toMatchObject({
			redirectUrl: null,
			workflowId: "commission_hearing_host",
			alreadyVerified: true,
		})
		expect(startHostedWorkflow).not.toHaveBeenCalled()
		expect(inserted).toContainEqual(
			expect.objectContaining({ userId: "admin-1", status: "pass", validForDate: "2026-09-18" })
		)
	})

	it("short-circuits daily start when the daily-liveness module is off", async () => {
		const { isDailyLivenessModuleEnabled } = require("@/modules/v1/platform-modules/lib/daily-liveness-module")
		isDailyLivenessModuleEnabled.mockResolvedValue(false)

		const result = await service.startDailyLiveness("u1", "/profile?focus=liveness")

		expect(result).toMatchObject({
			redirectUrl: null,
			alreadyVerified: true,
			workflowId: "daily_liveness",
			transactionId: "DAILY_LIVENESS_MODULE_OFF",
		})
		expect(startHostedWorkflow).not.toHaveBeenCalled()
		expect(inserted).toHaveLength(0)
	})
})
