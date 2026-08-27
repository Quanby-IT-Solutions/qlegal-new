import { syncGovernmentIdExpiryFromKyc } from "./sync-government-id-expiry-from-kyc"

const mockUpdateSet = jest.fn()
const mockUpdateWhere = jest.fn()
const mockSelectLimit = jest.fn()

jest.mock("@repo/db/schema", () => ({
	enpProfiles: { userId: "userId" },
	clientProfiles: { userId: "userId" },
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
	HYPERVERGE_KYC_LOGS_RETRY_DELAYS_MS: [0],
	sleepMs: jest.fn(async () => undefined),
}))

describe("syncGovernmentIdExpiryFromKyc", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		mockSelectLimit.mockResolvedValueOnce([{ userId: "u1" }]) // enp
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
			})
		)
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
