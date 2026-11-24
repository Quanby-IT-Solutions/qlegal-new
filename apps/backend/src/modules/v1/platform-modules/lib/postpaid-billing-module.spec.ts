import {
	assertPostpaidStatementPaymentEnabled,
	isPostpaidStatementPaymentEnabled,
	POSTPAID_STATEMENT_PAYMENT_DISABLED_MESSAGE,
} from "./postpaid-billing-module"

const selectLimit = jest.fn()

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: () => ({
			from: () => ({
				where: () => ({
					limit: (...args: unknown[]) => selectLimit(...args),
				}),
			}),
		}),
	},
}))

describe("postpaid statement payment module flag", () => {
	beforeEach(() => {
		selectLimit.mockReset()
	})

	it("defaults to disabled when no flags row exists", async () => {
		selectLimit.mockResolvedValueOnce([])
		await expect(isPostpaidStatementPaymentEnabled()).resolves.toBe(false)
	})

	it("returns the stored flag value", async () => {
		selectLimit.mockResolvedValueOnce([{ enabled: true }])
		await expect(isPostpaidStatementPaymentEnabled()).resolves.toBe(true)
	})

	it("assert throws FORBIDDEN when payment is off", async () => {
		selectLimit.mockResolvedValueOnce([{ enabled: false }])
		await expect(assertPostpaidStatementPaymentEnabled()).rejects.toMatchObject({
			code: "FORBIDDEN",
			message: POSTPAID_STATEMENT_PAYMENT_DISABLED_MESSAGE,
		})
	})
})
