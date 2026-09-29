import {
	applyLivenessDecisionFromHypervergeOutput,
	isLivenessWebhookDeferredStatus,
} from "./apply-liveness-from-hyperverge-output"
import { escalateRepeatedFaceAuthFailures } from "./escalate-face-auth-failures"
import { resetLivenessOutputCooldownForTests } from "./liveness-output-cooldown"

jest.mock("./escalate-face-auth-failures", () => ({
	escalateRepeatedFaceAuthFailures: jest.fn(async () => ({ reset: false, failures: 1 })),
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		update: jest.fn(),
	},
}))

jest.mock("@/config/env.config", () => ({
	env: {
		NODE_ENV: "test",
		HYPERVERGE_APP_ID: "app",
		HYPERVERGE_APP_KEY: "key",
		HYPERVERGE_BASE_URL: "https://example.hyperverge.co",
		HYPERVERGE_LIVENESS_WORKFLOW_ID: "wf_liveness",
	},
}))

jest.mock("@/services/hyperverge/hyperverge-liveness.service", () => ({
	isSparseFailDecision: (
		decision:
			| {
					isApproved?: boolean
					qualityIssues?: string[]
					liveFaceValue?: string
					message?: string
			  }
			| null
			| undefined
	) => {
		if (!decision || decision.isApproved) return false
		if ((decision.qualityIssues?.length ?? 0) > 0) return false
		return (
			decision.liveFaceValue === "unknown" ||
			(decision.message ?? "").toLowerCase().includes("no live face detected")
		)
	},
	HypervergeLivenessService: class {},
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

describe("isLivenessWebhookDeferredStatus", () => {
	it("defers intermediate / still-in-progress statuses", () => {
		expect(isLivenessWebhookDeferredStatus("kyc_in_progress")).toBe(true)
		expect(isLivenessWebhookDeferredStatus("KYC In Progress")).toBe(true)
		expect(isLivenessWebhookDeferredStatus("needs_review")).toBe(true)
		expect(isLivenessWebhookDeferredStatus("started")).toBe(true)
	})

	it("does not defer finishing statuses", () => {
		expect(isLivenessWebhookDeferredStatus("auto_approved")).toBe(false)
		expect(isLivenessWebhookDeferredStatus("auto_declined")).toBe(false)
		expect(isLivenessWebhookDeferredStatus("user_cancelled")).toBe(false)
		expect(isLivenessWebhookDeferredStatus("error")).toBe(false)
		expect(isLivenessWebhookDeferredStatus("manually_approved")).toBe(false)
	})
})

describe("applyLivenessDecisionFromHypervergeOutput", () => {
	const mockDb = require("@/common/database/database.client").db as {
		select: jest.Mock
		update: jest.Mock
	}

	const getWorkflowOutput = jest.fn()
	const deps = { liveness: { getWorkflowOutput } as never }

	beforeEach(() => {
		jest.clearAllMocks()
		resetLivenessOutputCooldownForTests()
		mockDb.update.mockReturnValue({
			set: () => ({
				where: async () => undefined,
			}),
		})
	})

	function selectChain(rows: unknown[]) {
		return {
			from: () => ({
				where: () => ({
					limit: async () => rows,
				}),
			}),
		}
	}

	it("skips Output when a rich pass/fail decision already exists", async () => {
		mockDb.select.mockReturnValueOnce(
			selectChain([
				{
					id: "daily-1",
					status: "pass",
					decisionJson: richDecision,
					transactionId: "LIVENESS_1",
				},
			])
		)

		const result = await applyLivenessDecisionFromHypervergeOutput(deps, "LIVENESS_1")

		expect(result).toEqual({ applied: false, scope: "daily" })
		expect(getWorkflowOutput).not.toHaveBeenCalled()
		expect(mockDb.update).not.toHaveBeenCalled()
	})

	it("fetches Output and persists daily pass", async () => {
		mockDb.select.mockReturnValueOnce(
			selectChain([
				{
					id: "daily-1",
					status: "pending",
					decisionJson: null,
					transactionId: "LIVENESS_1",
				},
			])
		)
		getWorkflowOutput.mockResolvedValue({ decision: richDecision, raw: {} })

		const result = await applyLivenessDecisionFromHypervergeOutput(deps, "LIVENESS_1")

		expect(result).toEqual({ applied: true, scope: "daily" })
		expect(getWorkflowOutput).toHaveBeenCalledWith("LIVENESS_1")
		expect(mockDb.update).toHaveBeenCalled()
	})

	it("skips Output when per-txn cooldown has not elapsed", async () => {
		const pendingRow = {
			id: "daily-1",
			status: "pending",
			decisionJson: null,
			transactionId: "LIVENESS_COOL",
		}
		mockDb.select
			.mockReturnValueOnce(selectChain([pendingRow]))
			.mockReturnValueOnce(selectChain([pendingRow]))
		getWorkflowOutput.mockResolvedValue({ decision: richDecision, raw: {} })

		await applyLivenessDecisionFromHypervergeOutput(deps, "LIVENESS_COOL")
		const second = await applyLivenessDecisionFromHypervergeOutput(deps, "LIVENESS_COOL")

		expect(getWorkflowOutput).toHaveBeenCalledTimes(1)
		expect(second).toEqual({ applied: false, scope: "daily" })
	})

	it("persists session liveness when no daily row exists", async () => {
		mockDb.select.mockReturnValueOnce(selectChain([])).mockReturnValueOnce(
			selectChain([
				{
					id: "sess-1",
					status: "pending",
					decisionJson: null,
					transactionId: "LIVENESS_2",
				},
			])
		)
		getWorkflowOutput.mockResolvedValue({
			decision: {
				...richDecision,
				isApproved: false,
				message: "No live face",
				summaryAction: "fail",
			},
			raw: {},
		})

		const result = await applyLivenessDecisionFromHypervergeOutput(deps, "LIVENESS_2")

		expect(result).toEqual({ applied: true, scope: "session" })
		expect(getWorkflowOutput).toHaveBeenCalledWith("LIVENESS_2")
		expect(mockDb.update).toHaveBeenCalled()
		expect(escalateRepeatedFaceAuthFailures).not.toHaveBeenCalled()
	})

	it("escalates only after a face-auth mismatch is persisted", async () => {
		mockDb.select.mockReturnValueOnce(
			selectChain([
				{
					id: "daily-2",
					userId: "user-1",
					status: "pending",
					decisionJson: null,
					transactionId: "LIVENESS_FA",
				},
			])
		)
		getWorkflowOutput.mockResolvedValue({
			decision: {
				...richDecision,
				isApproved: false,
				faceAuthMatch: "no",
				summaryAction: "fail",
			},
			raw: {},
		})

		await applyLivenessDecisionFromHypervergeOutput(deps, "LIVENESS_FA")

		expect(escalateRepeatedFaceAuthFailures).toHaveBeenCalledWith("user-1", expect.any(Date))
	})

	it("returns applied false when no liveness row exists", async () => {
		mockDb.select.mockReturnValueOnce(selectChain([])).mockReturnValueOnce(selectChain([]))

		const result = await applyLivenessDecisionFromHypervergeOutput(deps, "MISSING")

		expect(result).toEqual({ applied: false, scope: null })
		expect(getWorkflowOutput).not.toHaveBeenCalled()
	})
})
