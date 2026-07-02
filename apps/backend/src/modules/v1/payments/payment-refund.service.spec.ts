jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		constructor(
			readonly code: string,
			options: { message?: string } = {}
		) {
			super(options.message)
		}
	},
}))

jest.mock("@/config/env.config", () => ({
	env: {
		PAYMENT_SETTLEMENT_DAYS: 3,
		PAYMENT_SETTLEMENT_USE_BUSINESS_DAYS: "false",
	},
}))

jest.mock("@/services/tlpe/tlpe.service", () => ({
	TlpeService: jest.fn(),
}))

jest.mock("@repo/db/schema", () => {
	const table = new Proxy(
		{},
		{
			get: (_target, property) => String(property),
		}
	)
	return {
		paymentIntents: table,
		paymentRefundAttempts: table,
		paymentRefundRequests: table,
	}
})

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
	},
}))

import { preferredTlpeUndoAction } from "./lib/payment-settlement"

describe("payment refund routing helper", () => {
	it("routes pending settlement to reversal", () => {
		expect(preferredTlpeUndoAction({ settlementStatus: "pending" })).toBe("reversal")
	})

	it("routes settled payments to refund", () => {
		expect(preferredTlpeUndoAction({ settlementStatus: "settled" })).toBe("refund")
	})

	it("routes payments still inside the settlement window to reversal", () => {
		expect(
			preferredTlpeUndoAction({
				settlementStatus: null,
				settlementDueAt: new Date(Date.now() + 86_400_000),
			})
		).toBe("reversal")
	})

	it("routes recent paidAt without settlement tracking to reversal", () => {
		expect(
			preferredTlpeUndoAction({
				settlementStatus: "not_applicable",
				paidAt: new Date(),
			})
		).toBe("reversal")
	})
})
