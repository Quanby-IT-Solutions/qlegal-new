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

const richDecision = {
	isLive: true,
	actionPassed: true,
	isApproved: true,
	message: "Live face confirmed",
	qualityIssues: [] as string[],
	liveFaceValue: "yes" as const,
	summaryAction: "pass" as const,
}

describe("SessionLivenessService complete* (webhook-first + Output fallback)", () => {
	const mockDb = require("@/common/database/database.client").db as {
		select: jest.Mock
	}
	const applyLivenessDecisionFromHypervergeOutput =
		require("@/modules/v1/onboarding/lib/apply-liveness-from-hyperverge-output")
			.applyLivenessDecisionFromHypervergeOutput as jest.Mock

	const getWorkflowOutput = jest.fn()
	let service: SessionLivenessService

	beforeEach(() => {
		jest.clearAllMocks()
		service = new SessionLivenessService({ getWorkflowOutput } as never)
	})

	function selectLimit(rows: unknown[]) {
		return {
			from: () => ({
				where: () => ({
					limit: async () => rows,
				}),
			}),
		}
	}

	it("returns VERIFIED from rich DB decision without calling Output", async () => {
		mockDb.select.mockReturnValueOnce(
			selectLimit([
				{
					id: "daily-1",
					userId: "u1",
					transactionId: "TID_1",
					status: "pass",
					decisionJson: richDecision,
				},
			])
		)

		const result = await service.completeDailyLiveness("u1", "TID_1")

		expect(result).toEqual({
			transactionId: "TID_1",
			status: "VERIFIED",
			decision: richDecision,
		})
		expect(getWorkflowOutput).not.toHaveBeenCalled()
		expect(applyLivenessDecisionFromHypervergeOutput).not.toHaveBeenCalled()
	})

	it("calls Output fallback when webhook has not arrived and returns VERIFIED", async () => {
		mockDb.select
			.mockReturnValueOnce(
				selectLimit([
					{
						id: "daily-1",
						userId: "u1",
						transactionId: "TID_2",
						status: "pending",
						decisionJson: null,
					},
				])
			)
			.mockReturnValueOnce(
				selectLimit([
					{
						id: "daily-1",
						status: "pass",
						decisionJson: richDecision,
					},
				])
			)

		applyLivenessDecisionFromHypervergeOutput.mockResolvedValue({
			applied: true,
			scope: "daily",
		})

		const result = await service.completeDailyLiveness("u1", "TID_2")

		expect(applyLivenessDecisionFromHypervergeOutput).toHaveBeenCalledTimes(1)
		expect(applyLivenessDecisionFromHypervergeOutput).toHaveBeenCalledWith(
			expect.objectContaining({ liveness: expect.anything() }),
			"TID_2"
		)
		expect(getWorkflowOutput).not.toHaveBeenCalled()
		expect(result).toEqual({
			transactionId: "TID_2",
			status: "VERIFIED",
			decision: richDecision,
		})
	})

	it("returns PENDING when Output fallback has no decision yet", async () => {
		mockDb.select
			.mockReturnValueOnce(
				selectLimit([
					{
						id: "daily-1",
						userId: "u1",
						transactionId: "TID_3",
						status: "pending",
						decisionJson: null,
					},
				])
			)
			.mockReturnValueOnce(
				selectLimit([
					{
						id: "daily-1",
						status: "pending",
						decisionJson: null,
					},
				])
			)

		applyLivenessDecisionFromHypervergeOutput.mockResolvedValue({
			applied: false,
			scope: "daily",
		})

		const result = await service.completeDailyLiveness("u1", "TID_3")

		expect(applyLivenessDecisionFromHypervergeOutput).toHaveBeenCalledTimes(1)
		expect(result).toEqual({
			transactionId: "TID_3",
			status: "PENDING",
			decision: null,
		})
	})

	it("enriches when decision is still sparse (webhook or fallback path)", async () => {
		mockDb.select
			.mockReturnValueOnce(
				selectLimit([
					{
						id: "daily-1",
						userId: "u1",
						transactionId: "TID_4",
						status: "pending",
						decisionJson: null,
					},
				])
			)
			.mockReturnValueOnce(
				selectLimit([
					{
						id: "daily-1",
						status: "pass",
						decisionJson: richDecision,
					},
				])
			)

		applyLivenessDecisionFromHypervergeOutput.mockResolvedValue({
			applied: true,
			scope: "daily",
		})

		const result = await service.completeDailyLiveness("u1", "TID_4")

		expect(applyLivenessDecisionFromHypervergeOutput).toHaveBeenCalledTimes(1)
		expect(result).toEqual({
			transactionId: "TID_4",
			status: "VERIFIED",
			decision: richDecision,
		})
	})
})
