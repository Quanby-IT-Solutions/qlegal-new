import { describe, expect, it } from "vitest"

import {
	CtcPaymentStatusSchema,
	PayCtcFromWalletResultSchema,
	SignedDocumentCtcRequestSchema,
} from "./signed.schema.js"

const emptyBreakdown = {
	notarialFeePhp: 0,
	qreditsConsumed: 0,
	qreditsFeePhp: 0,
	convenienceFeePhp: 0,
	processingFeePhp: 0,
	vatPhp: 0,
	totalPhp: 0,
}

describe("certified true copy quote and payment schemas", () => {
	it("keeps legacy unquoted requests readable and explicitly pending", () => {
		const request = SignedDocumentCtcRequestSchema.safeParse({
			id: "ctc-legacy",
			outcome: "pending",
			refusalReason: null,
			requestedAt: "2026-09-20T00:00:00.000Z",
			decidedAt: null,
			requesterPaymentMethod: "online",
			quotedFeePhp: null,
			quoteSentAt: null,
		})
		const status = CtcPaymentStatusSchema.safeParse({
			requestId: "ctc-legacy",
			required: true,
			quotePending: true,
			quotedFeePhp: null,
			totalFeePhp: 0,
			walletBalancePhp: 500,
			breakdown: emptyBreakdown,
			paid: false,
			paymentIntentId: null,
			status: null,
			qrCode: null,
			checkoutUrl: null,
		})

		expect(request.success).toBe(true)
		expect(status.success).toBe(true)
	})

	it("accepts a positive ENP quote with wallet status", () => {
		const result = CtcPaymentStatusSchema.safeParse({
			requestId: "ctc-quoted",
			required: true,
			quotePending: false,
			quotedFeePhp: 250,
			totalFeePhp: 250,
			walletBalancePhp: 1_000,
			breakdown: { ...emptyBreakdown, notarialFeePhp: 250, totalPhp: 250 },
			paid: false,
			paymentIntentId: null,
			status: null,
			qrCode: null,
			checkoutUrl: null,
			paymentProvider: "wallet",
		})

		expect(result.success).toBe(true)
	})

	it("requires a succeeded wallet result with the remaining balance", () => {
		const result = PayCtcFromWalletResultSchema.safeParse({
			requestId: "ctc-paid",
			required: true,
			quotePending: false,
			quotedFeePhp: 250,
			totalFeePhp: 250,
			walletBalancePhp: 750,
			breakdown: { ...emptyBreakdown, notarialFeePhp: 250, totalPhp: 250 },
			paid: true,
			paymentIntentId: "payment-1",
			status: "succeeded",
			qrCode: null,
			checkoutUrl: null,
			paymentProvider: "wallet",
			availableBalancePhp: 750,
		})

		expect(result.success).toBe(true)
	})
})
