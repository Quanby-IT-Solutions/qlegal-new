import { ORPCError } from "@orpc/server"

import { HypervergeManualReviewSyncService } from "./hyperverge-manual-review-sync.service"
import { loadKycProfilePair } from "./lib/displayed-kyc-identity"

jest.mock("@/config/env.config", () => ({ env: {} }))

jest.mock("@/services/hyperverge/hyperverge-kyc-logs.service", () => ({
	__esModule: true,
	HypervergeKycLogsService: class HypervergeKycLogsService {},
	HypervergeTransactionNotFoundError: class extends Error {},
	HypervergeRateLimitError: class extends Error {},
}))

jest.mock("./hyperverge-webhook.service", () => ({
	__esModule: true,
	HypervergeWebhookService: class HypervergeWebhookService {},
}))

jest.mock("@/common/rate-limit/sliding-window-rate-limit.service", () => ({
	__esModule: true,
	SlidingWindowRateLimitService: class SlidingWindowRateLimitService {},
}))

jest.mock("@/modules/v1/files/files.service", () => ({
	__esModule: true,
	FilesService: class FilesService {},
}))

jest.mock("./lib/sync-kyc-artifacts-from-hyperverge", () => ({
	syncKycArtifactsFromHyperverge: jest.fn(),
}))

jest.mock("./lib/displayed-kyc-identity", () => ({
	loadKycProfilePair: jest.fn(),
}))

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), insert: jest.fn(), update: jest.fn() },
}))

type Row = Record<string, unknown>

describe("HypervergeManualReviewSyncService.approveDeclinedByAdmin", () => {
	const mockDb = require("@/common/database/database.client").db as {
		select: jest.Mock
		insert: jest.Mock
		update: jest.Mock
	}
	const loadPair = loadKycProfilePair as jest.Mock
	const getKycLogs = jest.fn()
	const handleVerifiedJsonPayload = jest.fn(async () => ({}))
	const rateLimitCheck = jest.fn(async () => undefined)
	const auditRows: Row[] = []
	const updates: Row[] = []
	let service: HypervergeManualReviewSyncService

	const declinedTxn = (overrides: Row = {}): Row => ({
		id: "txn-1",
		userId: "u1",
		hvTransactionId: "hv-1",
		source: "hyperverge",
		status: "fail",
		createdAt: new Date("2026-12-15T00:00:00Z"),
		updatedAt: new Date("2026-12-15T01:00:00Z"),
		rawResponseJson: { workflowKind: "onboarding", applicationStatus: "manually_declined" },
		...overrides,
	})

	function mockSelects(
		txn: Row | undefined,
		user: Row | undefined = { id: "u1", deletedAt: null }
	) {
		const results = [txn ? [txn] : [], user ? [user] : []]
		mockDb.select.mockImplementation(() => ({
			from: () => ({ where: () => ({ limit: async () => results.shift() ?? [] }) }),
		}))
	}

	function profile(identityStatus: string, identityLastExpiredAt: Date | null = null) {
		const row = { identityStatus, identityLastExpiredAt }
		return { enp: undefined, client: row, target: { kind: "client", row } }
	}

	beforeEach(() => {
		jest.clearAllMocks()
		auditRows.length = 0
		updates.length = 0
		mockDb.insert.mockReturnValue({
			values: async (row: Row) => {
				auditRows.push(row)
			},
		})
		mockDb.update.mockReturnValue({
			set: (row: Row) => ({
				where: async () => {
					updates.push(row)
				},
			}),
		})
		loadPair.mockResolvedValueOnce(profile("failed")).mockResolvedValueOnce(profile("verified"))
		service = new HypervergeManualReviewSyncService(
			{ getKycLogs } as never,
			{ handleVerifiedJsonPayload } as never,
			{ check: rateLimitCheck } as never,
			{} as never
		)
	})

	it("applies a manual approval through the reviewer-approval path and keeps history", async () => {
		mockSelects(declinedTxn())
		const out = await service.approveDeclinedByAdmin("txn-1", "admin-1", "  ID is valid  ")

		expect(getKycLogs).not.toHaveBeenCalled()
		expect(handleVerifiedJsonPayload).toHaveBeenCalledWith(
			{
				transactionId: "hv-1",
				applicationStatus: "manually_approved",
				status: "manually_approved",
			},
			expect.objectContaining({
				adminSync: true,
				keepResultsSnapshot: true,
				logsReady: true,
				origin: "admin_action",
			})
		)
		const raw = updates[0]?.rawResponseJson as Row
		expect(raw.applicationStatus).toBe("manually_declined")
		expect(raw.adminDecisionHistory).toEqual([
			expect.objectContaining({
				action: "admin_approved",
				previousStatus: "fail",
				previousApplicationStatus: "manually_declined",
				previousIdentityStatus: "failed",
				appliedStatus: "manually_approved",
				actorUserId: "admin-1",
				reason: "ID is valid",
			}),
		])
		expect(auditRows).toEqual([
			expect.objectContaining({
				actorUserId: "admin-1",
				eventType: "admin_identity_audit_approved",
				targetTable: "hyperverge_transactions",
				targetId: "txn-1",
				payload: expect.objectContaining({
					targetUserId: "u1",
					reason: "ID is valid",
					previousApplicationStatus: "manually_declined",
					identityStatus: "verified",
				}),
			}),
		])
		expect(out).toEqual(
			expect.objectContaining({
				ok: true,
				status: "manually_approved",
				previousStatus: "manually_declined",
				identityStatus: "verified",
				approvedByUserId: "admin-1",
			})
		)
	})

	it("requires a reason", async () => {
		mockSelects(declinedTxn())
		await expect(service.approveDeclinedByAdmin("txn-1", "admin-1", "   ")).rejects.toBeInstanceOf(
			ORPCError
		)
		expect(handleVerifiedJsonPayload).not.toHaveBeenCalled()
	})

	it.each([
		["approved", { status: "success", rawResponseJson: { applicationStatus: "auto_approved" } }],
		[
			"under review",
			{ status: "needs_review", rawResponseJson: { applicationStatus: "needs_review" } },
		],
		["cancelled", { status: "fail", rawResponseJson: { applicationStatus: "user_cancelled" } }],
		[
			"liveness",
			{ rawResponseJson: { workflowKind: "liveness", applicationStatus: "auto_declined" } },
		],
	])("refuses a %s record", async (_label, overrides) => {
		mockSelects(declinedTxn(overrides))
		await expect(service.approveDeclinedByAdmin("txn-1", "admin-1", "why")).rejects.toMatchObject({
			code: "BAD_REQUEST",
		})
		expect(handleVerifiedJsonPayload).not.toHaveBeenCalled()
		expect(updates).toHaveLength(0)
	})

	it("returns NOT_FOUND for an unknown record", async () => {
		mockSelects(undefined)
		await expect(service.approveDeclinedByAdmin("nope", "admin-1", "why")).rejects.toMatchObject({
			code: "NOT_FOUND",
		})
	})

	it("refuses when the user is already verified, deactivated, or reset after the attempt", async () => {
		loadPair.mockReset().mockResolvedValue(profile("verified"))
		mockSelects(declinedTxn())
		await expect(service.approveDeclinedByAdmin("txn-1", "a", "why")).rejects.toMatchObject({
			code: "BAD_REQUEST",
		})

		mockSelects(declinedTxn(), { id: "u1", deletedAt: new Date() })
		await expect(service.approveDeclinedByAdmin("txn-1", "a", "why")).rejects.toMatchObject({
			code: "BAD_REQUEST",
		})

		loadPair.mockReset().mockResolvedValue(profile("failed", new Date("2026-12-16T00:00:00Z")))
		mockSelects(declinedTxn())
		await expect(service.approveDeclinedByAdmin("txn-1", "a", "why")).rejects.toMatchObject({
			code: "BAD_REQUEST",
		})
		expect(handleVerifiedJsonPayload).not.toHaveBeenCalled()
	})
})
