import { formatAltPayNetMdrHint, resolveAltPayNetMdr } from "./altpaynet-mdr"
import {
	computeCashMeetingPaymentBreakdown,
	computeMeetingPaymentBreakdown,
	computeTokensMeetingPaymentBreakdown,
	estimateAppointmentQreditsConsumed,
} from "./meeting-payment-breakdown"

jest.mock("@/config/env.config", () => ({
	env: {
		MEETING_QRPH_MDR_FLAT_PHP: 15,
		MEETING_PESONET_MDR_FLAT_PHP: 120,
		MEETING_CONVENIENCE_FEE_BPS: 500,
		MEETING_VAT_BPS: 1200,
	},
}))

describe("resolveAltPayNetMdr", () => {
	it("uses card MDR by default", () => {
		expect(resolveAltPayNetMdr(null)).toEqual({
			kind: "percent",
			bps: 300,
			label: "Card",
		})
	})

	it("uses QR Ph flat fee when brand is QR Ph", () => {
		expect(resolveAltPayNetMdr("QR Ph")).toEqual({
			kind: "flat",
			amountPhp: 15,
			label: "QR Ph",
		})
	})

	it("maps Maya to 1.90%", () => {
		expect(resolveAltPayNetMdr("Maya")).toEqual({
			kind: "percent",
			bps: 190,
			label: "Maya",
		})
	})

	it("maps GCash to 2.25%", () => {
		expect(resolveAltPayNetMdr("GCash")).toEqual({
			kind: "percent",
			bps: 225,
			label: "GCash",
		})
	})

	it("maps Visa to 3.0%", () => {
		expect(resolveAltPayNetMdr("VISA")).toEqual({
			kind: "percent",
			bps: 300,
			label: "Card",
		})
	})
})

describe("estimateAppointmentQreditsConsumed", () => {
	it("counts the 50 MB upload limit as 1 Qredit, charged to the ENP and never to the client", () => {
		const base = { expectedSessionSignerCount: 2, sessionMode: "remote" as const }
		expect(estimateAppointmentQreditsConsumed(base)).toBe(2)
		expect(estimateAppointmentQreditsConsumed({ ...base, uploadLimitMb: 25 })).toBe(2)

		const qreditsConsumed = estimateAppointmentQreditsConsumed({ ...base, uploadLimitMb: 50 })
		expect(qreditsConsumed).toBe(3)
		const breakdown = computeTokensMeetingPaymentBreakdown(500, qreditsConsumed)
		expect(breakdown.qreditsConsumed).toBe(3)
		expect(breakdown.qreditsFeePhp).toBe(0)
		// client pays 500 + 12% VAT (60) only
		expect(breakdown.vatPhp).toBe(60)
		expect(breakdown.totalPhp).toBe(560)
	})
})

describe("computeMeetingPaymentBreakdown", () => {
	it("applies card processing fee and VAT with no convenience fee", () => {
		const breakdown = computeMeetingPaymentBreakdown(1_000)
		expect(breakdown.notarialFeePhp).toBe(1_000)
		expect(breakdown.qreditsConsumed).toBe(0)
		expect(breakdown.qreditsFeePhp).toBe(0)
		expect(breakdown.convenienceFeePhp).toBe(0)
		expect(breakdown.processingFeePhp).toBe(30)
		expect(breakdown.processingFeeLabel).toBe("Card · 3%")
		expect(breakdown.vatPhp).toBe(124)
		expect(breakdown.totalPhp).toBe(1_154)
	})

	it("keeps Qredits out of the MDR / VAT base (client pays fee + processing + VAT)", () => {
		const breakdown = computeMeetingPaymentBreakdown(300, { qreditsConsumed: 2 })
		expect(breakdown.qreditsConsumed).toBe(2)
		expect(breakdown.qreditsFeePhp).toBe(0)
		// base 300 → card 3% = 9 → vat base 309 → VAT 37 → total 346
		expect(breakdown.convenienceFeePhp).toBe(0)
		expect(breakdown.processingFeePhp).toBe(9)
		expect(breakdown.vatPhp).toBe(37)
		expect(breakdown.totalPhp).toBe(346)
		expect(breakdown.totalPhp).toBe(
			breakdown.notarialFeePhp + breakdown.processingFeePhp + breakdown.vatPhp
		)
		expect(computeMeetingPaymentBreakdown(300, { qreditsConsumed: 0 }).totalPhp).toBe(346)
	})

	it("applies QR Ph flat processing fee when brand is QR Ph", () => {
		const breakdown = computeMeetingPaymentBreakdown(1_000, { paymentBrandLabel: "QR Ph" })
		expect(breakdown.processingFeePhp).toBe(15)
		expect(breakdown.processingFeeLabel).toBe("QR Ph · ₱15")
		expect(breakdown.vatPhp).toBe(122)
		expect(breakdown.totalPhp).toBe(1_137)
	})

	it("uses percent MDR when brand is Maya", () => {
		const breakdown = computeMeetingPaymentBreakdown(1_000, { paymentBrandLabel: "Maya" })
		expect(breakdown.processingFeePhp).toBe(19)
		expect(breakdown.processingFeeLabel).toBe("Maya · 1.9%")
	})

	it("uses percent MDR when brand is GCash", () => {
		const breakdown = computeMeetingPaymentBreakdown(1_000, { paymentBrandLabel: "GCash" })
		expect(breakdown.processingFeePhp).toBe(23)
		expect(formatAltPayNetMdrHint("GCash")).toBe("GCash · 2.25%")
	})

	it("omits VAT for a Non-VAT ENP quote but keeps the processing fee", () => {
		const breakdown = computeMeetingPaymentBreakdown(300, {
			qreditsConsumed: 2,
			vatApplicable: false,
		})
		// base 300 (Qredits are the ENP's cost, PAL-73) → card 3% = 9 → no VAT → total 309
		expect(breakdown.processingFeePhp).toBe(9)
		expect(breakdown.vatPhp).toBe(0)
		expect(breakdown.totalPhp).toBe(309)
	})

	it("adds no MDR when no payment method is chosen yet (e-invoice)", () => {
		const breakdown = computeMeetingPaymentBreakdown(330, {
			qreditsConsumed: 2,
			vatApplicable: false,
			includeProcessingFee: false,
		})
		expect(breakdown.processingFeePhp).toBe(0)
		expect(breakdown.processingFeeLabel).toBeUndefined()
		expect(breakdown.totalPhp).toBe(330)
	})
})

describe("computeCashMeetingPaymentBreakdown", () => {
	it("totals notarial fees only", () => {
		const breakdown = computeCashMeetingPaymentBreakdown(100)
		expect(breakdown).toEqual({
			notarialFeePhp: 100,
			qreditsConsumed: 0,
			qreditsFeePhp: 0,
			convenienceFeePhp: 0,
			processingFeePhp: 0,
			vatPhp: 0,
			totalPhp: 100,
			processingFeeLabel: "Cash",
		})
	})

	it("does not add Qredit ₱ to the client total", () => {
		const breakdown = computeCashMeetingPaymentBreakdown(300, 2)
		expect(breakdown.qreditsConsumed).toBe(2)
		expect(breakdown.qreditsFeePhp).toBe(0)
		expect(breakdown.vatPhp).toBe(0)
		expect(breakdown.totalPhp).toBe(300)
	})
})

describe("computeTokensMeetingPaymentBreakdown", () => {
	it("skips processing fee and applies VAT on the notarial fee only", () => {
		const breakdown = computeTokensMeetingPaymentBreakdown(60)
		expect(breakdown.notarialFeePhp).toBe(60)
		expect(breakdown.qreditsConsumed).toBe(0)
		expect(breakdown.qreditsFeePhp).toBe(0)
		expect(breakdown.convenienceFeePhp).toBe(0)
		expect(breakdown.processingFeePhp).toBe(0)
		expect(breakdown.vatPhp).toBe(7)
		expect(breakdown.totalPhp).toBe(67)
		expect(breakdown.processingFeeLabel).toBe("Tokens")
	})

	it("keeps Qredit ₱ out of the VAT base (300 + 36 = 336)", () => {
		const breakdown = computeTokensMeetingPaymentBreakdown(300, 2)
		expect(breakdown.notarialFeePhp).toBe(300)
		expect(breakdown.qreditsConsumed).toBe(2)
		expect(breakdown.qreditsFeePhp).toBe(0)
		expect(breakdown.convenienceFeePhp).toBe(0)
		expect(breakdown.processingFeePhp).toBe(0)
		expect(breakdown.vatPhp).toBe(36)
		expect(breakdown.totalPhp).toBe(336)
	})

	it("omits VAT for a Non-VAT ENP quote (300, no Qredit charge)", () => {
		const breakdown = computeTokensMeetingPaymentBreakdown(300, 2, false)
		expect(breakdown.qreditsFeePhp).toBe(0)
		expect(breakdown.vatPhp).toBe(0)
		expect(breakdown.totalPhp).toBe(300)
	})
})

describe("₱0 notarial quote", () => {
	it.each([
		["card", () => computeMeetingPaymentBreakdown(0, { qreditsConsumed: 2 })],
		[
			"QR Ph flat MDR",
			() => computeMeetingPaymentBreakdown(0, { qreditsConsumed: 2, paymentBrandLabel: "QR Ph" }),
		],
		["tokens", () => computeTokensMeetingPaymentBreakdown(0, 2)],
		["cash", () => computeCashMeetingPaymentBreakdown(0, 2)],
	])("bills the client ₱0 but keeps the Qredit count (%s)", (_label, compute) => {
		const breakdown = compute()
		expect(breakdown.notarialFeePhp).toBe(0)
		expect(breakdown.qreditsConsumed).toBe(2)
		expect(breakdown.qreditsFeePhp).toBe(0)
		expect(breakdown.processingFeePhp).toBe(0)
		expect(breakdown.vatPhp).toBe(0)
		expect(breakdown.totalPhp).toBe(0)
	})
})
