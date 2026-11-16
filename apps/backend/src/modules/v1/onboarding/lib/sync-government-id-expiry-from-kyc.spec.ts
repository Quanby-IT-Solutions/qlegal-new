import { HypervergeTransactionNotFoundError } from "@/services/hyperverge/hyperverge-kyc-logs.service"

import { syncGovernmentIdExpiryFromKyc } from "./sync-government-id-expiry-from-kyc"

const mockUpdateSet = jest.fn()
const mockUpdateWhere = jest.fn()
const mockSelectLimit = jest.fn()
const mockIsSkipped = jest.fn(async () => false)

jest.mock("@/modules/v1/auth-profile/lib/government-id-intake-hold", () => ({
	releaseClearedGovernmentIdIntakeHolds: jest.fn(async () => 0),
}))

jest.mock("./hyperverge-txn-not-found", () => ({
	isHypervergeTxnPermanentlySkippedByHvId: () => mockIsSkipped(),
}))

jest.mock("@repo/db/schema", () => ({
	enpProfiles: { userId: "userId" },
	clientProfiles: { userId: "userId" },
	users: { id: "id", platformRole: "platformRole" },
	hypervergeTransactions: { id: "id" },
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(() => ({
			from: jest.fn(() => ({
				where: jest.fn(() => ({
					limit: (...args: unknown[]) => mockSelectLimit(...args),
				})),
			})),
		})),
		update: jest.fn(() => ({
			set: (patch: unknown) => {
				mockUpdateSet(patch)
				return {
					where: (...args: unknown[]) => mockUpdateWhere(...args),
				}
			},
		})),
	},
}))

jest.mock("drizzle-orm", () => ({
	eq: jest.fn((...args: unknown[]) => args),
}))

jest.mock("@/services/hyperverge/hyperverge-kyc-logs-retry", () => ({
	HYPERVERGE_KYC_LOGS_RETRY_DELAYS_MS: [0, 1, 1],
	sleepMs: jest.fn(async () => undefined),
}))

jest.mock("@/services/hyperverge/hyperverge-kyc-logs.service", () => {
	class HypervergeTransactionNotFoundError extends Error {
		transactionId: string
		status: number
		constructor(transactionId: string, status: number, body: string) {
			super(body)
			this.name = "HypervergeTransactionNotFoundError"
			this.transactionId = transactionId
			this.status = status
		}
	}
	return { HypervergeTransactionNotFoundError }
})

describe("syncGovernmentIdExpiryFromKyc", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		mockIsSkipped.mockResolvedValue(false)
		mockSelectLimit.mockReset()
		mockSelectLimit.mockResolvedValue([])
		mockSelectLimit.mockResolvedValueOnce([{ userId: "u1" }])
		mockUpdateWhere.mockResolvedValue(undefined)
	})

	it("persists dated expiry and type for driver's license", async () => {
		const kycLogs = {
			getKycLogs: jest.fn(async () => ({
				status: "success",
				result: {
					results: [
						{
							module: "id_validation",
							fieldsExtracted: {
								documentType: "Driver License",
								expiryDate: "2031-06-01",
							},
						},
					],
				},
			})),
		}

		const result = await syncGovernmentIdExpiryFromKyc(kycLogs as never, "u1", "txn-1")
		expect(result).toEqual({
			saved: true,
			expiryYmd: "2031-06-01",
			typeLabel: "LTO Driver's License",
			expiryKind: "dated",
		})
		expect(mockUpdateSet).toHaveBeenCalledWith(
			expect.objectContaining({
				governmentIdType: "LTO Driver's License",
				governmentIdExpiryKind: "dated",
				governmentIdValidUntil: new Date("2031-06-01T12:00:00.000Z"),
				governmentIdReviewStatus: null,
			})
		)
	})

	it("marks Philippine National ID without expiry as none", async () => {
		const kycLogs = {
			getKycLogs: jest.fn(async () => ({
				status: "success",
				result: {
					results: [
						{
							module: "philid_validation",
							fieldsExtracted: {
								documentType: "PhilID",
							},
						},
					],
				},
			})),
		}

		const result = await syncGovernmentIdExpiryFromKyc(kycLogs as never, "u1", "txn-2")
		// OCR without an expiry is final: no retry waits
		expect(kycLogs.getKycLogs).toHaveBeenCalledTimes(1)
		expect(result).toEqual({
			saved: true,
			expiryYmd: null,
			typeLabel: "Philippine National ID",
			expiryKind: "none",
		})
		expect(mockUpdateSet).toHaveBeenCalledWith(
			expect.objectContaining({
				governmentIdType: "Philippine National ID",
				governmentIdExpiryKind: "none",
				governmentIdValidUntil: null,
				governmentIdReviewStatus: "pending",
			})
		)
	})

	it("stops calling Logs after HypervergeTransactionNotFoundError", async () => {
		const getKycLogs = jest.fn(async () => {
			throw new HypervergeTransactionNotFoundError("txn-missing", 404, "transaction id not found")
		})

		const result = await syncGovernmentIdExpiryFromKyc({ getKycLogs } as never, "u1", "txn-missing")
		expect(getKycLogs).toHaveBeenCalledTimes(1)
		expect(result).toEqual({
			saved: false,
			expiryYmd: null,
			typeLabel: null,
			expiryKind: "unknown",
			transactionNotFound: true,
		})
	})

	it("does not call Logs when txn is already permanently skipped", async () => {
		mockIsSkipped.mockResolvedValueOnce(true)
		const getKycLogs = jest.fn()

		const result = await syncGovernmentIdExpiryFromKyc({ getKycLogs } as never, "u1", "txn-skipped")
		expect(getKycLogs).not.toHaveBeenCalled()
		expect(result.transactionNotFound).toBe(true)
		expect(result.saved).toBe(false)
	})

	it("marks license without expiry as unknown", async () => {
		const kycLogs = {
			getKycLogs: jest.fn(async () => ({
				status: "success",
				result: {
					results: [
						{
							module: "id_validation",
							fieldsExtracted: {
								documentType: "Driver License",
							},
						},
					],
				},
			})),
		}

		const result = await syncGovernmentIdExpiryFromKyc(kycLogs as never, "u1", "txn-3")
		expect(result.expiryKind).toBe("unknown")
		expect(result.typeLabel).toBe("LTO Driver's License")
		expect(mockUpdateSet).toHaveBeenCalledWith(
			expect.objectContaining({
				governmentIdExpiryKind: "unknown",
				governmentIdValidUntil: null,
			})
		)
	})
})
