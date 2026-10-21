import { db } from "@/common/database/database.client"

import { syncPlatformNameFromKyc } from "./sync-platform-name-from-kyc"

const mockIsSkipped = jest.fn(async (_hvId?: unknown) => false)

jest.mock("./hyperverge-txn-not-found", () => ({
	isHypervergeTxnPermanentlySkippedByHvId: (hvId: unknown) => mockIsSkipped(hvId),
}))

jest.mock("@/config/env.config", () => ({
	env: {
		NODE_ENV: "test",
		HYPERVERGE_APP_ID: "test",
		HYPERVERGE_APP_KEY: "test",
		HYPERVERGE_BASE_URL: "https://example.test",
	},
}))

jest.mock("@/services/hyperverge/hyperverge-kyc-logs.service", () => ({
	HypervergeTransactionNotFoundError: class HypervergeTransactionNotFoundError extends Error {},
	HypervergeRateLimitError: class HypervergeRateLimitError extends Error {},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		update: jest.fn(),
		insert: jest.fn(),
		transaction: jest.fn(),
	},
}))

jest.mock("@repo/db/schema", () => ({
	__esModule: true,
	auditEvents: {},
	clientProfiles: { userId: "clientProfiles.userId" },
	enpProfiles: { userId: "enpProfiles.userId", subOrgId: "enpProfiles.subOrgId" },
	userIdentityNames: { userId: "userIdentityNames.userId" },
	users: { id: "users.id", name: "users.name" },
}))

type MockDb = {
	select: jest.Mock
	update: jest.Mock
	insert: jest.Mock
	transaction: jest.Mock
}

function chainSelect(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	return { from, where, limit }
}

describe("syncPlatformNameFromKyc", () => {
	const mockDb = db as unknown as MockDb
	const kycLogs = {
		getKycLogs: jest.fn(),
	}

	beforeEach(() => {
		jest.clearAllMocks()
		mockIsSkipped.mockResolvedValue(false)
		mockDb.transaction.mockImplementation(async (fn: (tx: MockDb) => Promise<unknown>) =>
			fn(mockDb)
		)
		mockDb.update.mockReturnValue({
			set: jest.fn().mockReturnValue({
				where: jest.fn().mockResolvedValue(undefined),
			}),
		})
		mockDb.insert.mockReturnValue({
			values: jest.fn().mockResolvedValue(undefined),
		})
	})

	it("updates users + profile and audits when OCR name differs", async () => {
		kycLogs.getKycLogs.mockResolvedValue({
			status: "success",
			result: {
				results: [
					{
						module: "id_validation",
						fieldsExtracted: { fullName: "DOE, JANE A" },
					},
				],
			},
		})

		mockDb.select
			.mockReturnValueOnce(chainSelect([{ name: "Old Name" }]))
			.mockReturnValueOnce(chainSelect([]))
			.mockReturnValueOnce(chainSelect([{ userId: "u1", subOrgId: "org1" }]))
			.mockReturnValueOnce(chainSelect([]))

		const result = await syncPlatformNameFromKyc(kycLogs as never, "u1", "hv-1")

		expect(result).toEqual({ saved: true, displayName: "DOE, JANE A" })
		expect(mockDb.transaction).toHaveBeenCalled()
		expect(mockDb.update).toHaveBeenCalled()
		expect(mockDb.insert).toHaveBeenCalled()
	})

	it("preserves an existing canonical name when OCR returns a different name", async () => {
		kycLogs.getKycLogs.mockResolvedValue({
			status: "success",
			result: {
				results: [{ module: "id_validation", fieldsExtracted: { fullName: "DOE, JANE A" } }],
			},
		})

		mockDb.select
			.mockReturnValueOnce(chainSelect([{ name: "Jane Santos" }]))
			.mockReturnValueOnce(chainSelect([{ userId: "u1" }]))

		await expect(syncPlatformNameFromKyc(kycLogs as never, "u1", "hv-1")).resolves.toEqual({
			saved: false,
			displayName: "DOE, JANE A",
		})
		expect(mockDb.transaction).not.toHaveBeenCalled()
	})

	it("is a no-op when name already matches", async () => {
		kycLogs.getKycLogs.mockResolvedValue({
			status: "success",
			result: {
				results: [
					{
						module: "id_validation",
						fieldsExtracted: { firstName: "Jane", lastName: "Doe" },
					},
				],
			},
		})

		mockDb.select.mockReturnValueOnce(chainSelect([{ name: "Jane Doe" }]))

		const result = await syncPlatformNameFromKyc(kycLogs as never, "u1", "hv-1")

		expect(result).toEqual({ saved: false, displayName: "Jane Doe" })
		expect(mockDb.transaction).not.toHaveBeenCalled()
	})

	it("soft-fails when OCR has no name", async () => {
		kycLogs.getKycLogs.mockResolvedValue({
			status: "success",
			result: {
				results: [
					{
						module: "id_validation",
						fieldsExtracted: { expiryDate: "2030-01-01" },
					},
				],
			},
		})

		const result = await syncPlatformNameFromKyc(kycLogs as never, "u1", "hv-1")

		expect(result).toEqual({ saved: false, displayName: null })
		expect(mockDb.transaction).not.toHaveBeenCalled()
	})

	it("soft-fails when getKycLogs throws", async () => {
		jest.useFakeTimers()
		kycLogs.getKycLogs.mockRejectedValue(new Error("network"))

		const pending = syncPlatformNameFromKyc(kycLogs as never, "u1", "hv-1")
		await jest.runAllTimersAsync()
		const result = await pending

		expect(result).toEqual({ saved: false, displayName: null })
		jest.useRealTimers()
	})

	it("returns transactionNotFound without calling Logs when already skipped", async () => {
		mockIsSkipped.mockResolvedValueOnce(true)

		const result = await syncPlatformNameFromKyc(kycLogs as never, "u1", "hv-skipped")

		expect(kycLogs.getKycLogs).not.toHaveBeenCalled()
		expect(result).toEqual({
			saved: false,
			displayName: null,
			transactionNotFound: true,
		})
	})
})
