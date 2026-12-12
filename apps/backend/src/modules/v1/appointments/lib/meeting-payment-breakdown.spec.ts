import { isExternalPaymentIntent } from "../../quote-external-payment/external-quote-payment-state"
import { formatAltPayNetMdrHint, resolveAltPayNetMdr } from "./altpaynet-mdr"
import {
	computeCashMeetingPaymentBreakdown,
	computeMeetingPaymentBreakdown,
	computeTokensMeetingPaymentBreakdown,
	estimateAppointmentQreditsConsumed,
	estimateQuoteAppointmentQreditsConsumed,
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
	it("counts the 50 MB upload limit as 1 Qredit billed in the Platform fee with VAT", () => {
		const base = { expectedSessionSignerCount: 2, sessionMode: "remote" as const }
		expect(estimateAppointmentQreditsConsumed(base)).toBe(2)
		expect(estimateAppointmentQreditsConsumed({ ...base, uploadLimitMb: 25 })).toBe(2)

		const qreditsConsumed = estimateAppointmentQreditsConsumed({ ...base, uploadLimitMb: 50 })
		expect(qreditsConsumed).toBe(3)
		const breakdown = computeTokensMeetingPaymentBreakdown(500, qreditsConsumed)
		expect(breakdown.qreditsFeePhp).toBe(150)
		expect(breakdown.vatPhp).toBe(78)
		expect(breakdown.totalPhp).toBe(728)
	})
})

describe("estimateQuoteAppointmentQreditsConsumed (RON-190)", () => {
	const ctcLike = {
		expectedSessionSignerCount: 1,
		sessionMode: "in_person" as const,
		appointmentPurpose: "notarization" as const,
	}

	it("drops the session Qredit surcharge for CTC so the principal pays the quote exactly", () => {
		expect(estimateQuoteAppointmentQreditsConsumed({ ...ctcLike, isCtc: true })).toBe(0)
		const nonVat = computeMeetingPaymentBreakdown(200, {
			qreditsConsumed: 0,
			vatApplicable: false,
			includeProcessingFee: false,
		})
		expect(nonVat.totalPhp).toBe(200)
		const withVat = computeMeetingPaymentBreakdown(300, {
			qreditsConsumed: 0,
			vatApplicable: true,
			includeProcessingFee: false,
		})
		expect(withVat.qreditsFeePhp).toBe(0)
		expect(withVat.totalPhp).toBe(336)
	})

	it("keeps the normal signer-floor estimate for booking / session quotes", () => {
		expect(estimateQuoteAppointmentQreditsConsumed({ ...ctcLike, isCtc: false })).toBe(
			estimateAppointmentQreditsConsumed(ctcLike)
		)
		expect(estimateQuoteAppointmentQreditsConsumed(ctcLike)).toBeGreaterThanOrEqual(2)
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

	it("includes Qredit ₱ in the MDR / VAT base", () => {
		const breakdown = computeMeetingPaymentBreakdown(300, { qreditsConsumed: 2 })
		expect(breakdown.qreditsConsumed).toBe(2)
		expect(breakdown.qreditsFeePhp).toBe(100)
		// base 400 → card 3% = 12 → vat base 412 → VAT 49 → total 461
		expect(breakdown.convenienceFeePhp).toBe(0)
		expect(breakdown.processingFeePhp).toBe(12)
		expect(breakdown.vatPhp).toBe(49)
		expect(breakdown.totalPhp).toBe(461)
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
		// base 400 → card 3% = 12 → no VAT → total 412
		expect(breakdown.processingFeePhp).toBe(12)
		expect(breakdown.vatPhp).toBe(0)
		expect(breakdown.totalPhp).toBe(412)
	})

	it("adds no MDR when no payment method is chosen yet (e-invoice)", () => {
		const breakdown = computeMeetingPaymentBreakdown(330, {
			qreditsConsumed: 2,
			vatApplicable: false,
			includeProcessingFee: false,
		})
		expect(breakdown.processingFeePhp).toBe(0)
		expect(breakdown.processingFeeLabel).toBeUndefined()
		expect(breakdown.totalPhp).toBe(430)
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

	it("adds Qredit ₱ with no VAT", () => {
		const breakdown = computeCashMeetingPaymentBreakdown(300, 2)
		expect(breakdown.qreditsFeePhp).toBe(100)
		expect(breakdown.vatPhp).toBe(0)
		expect(breakdown.totalPhp).toBe(400)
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

	it("bills Qredit ₱ into the VAT base (300 + 100 + 48 = 448)", () => {
		const breakdown = computeTokensMeetingPaymentBreakdown(300, 2)
		expect(breakdown.notarialFeePhp).toBe(300)
		expect(breakdown.qreditsConsumed).toBe(2)
		expect(breakdown.qreditsFeePhp).toBe(100)
		expect(breakdown.convenienceFeePhp).toBe(0)
		expect(breakdown.processingFeePhp).toBe(0)
		expect(breakdown.vatPhp).toBe(48)
		expect(breakdown.totalPhp).toBe(448)
	})

	it("omits VAT for a Non-VAT ENP quote (300 + 100 = 400)", () => {
		const breakdown = computeTokensMeetingPaymentBreakdown(300, 2, false)
		expect(breakdown.vatPhp).toBe(0)
		expect(breakdown.totalPhp).toBe(400)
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

describe("direct-to-ENP (external) receipt breakdown", () => {
	it("matches the quote amount with no AltPayNet processing fee", () => {
		const external = { provider: "external" } as const
		const receipt = computeMeetingPaymentBreakdown(1_000, {
			includeProcessingFee: !isExternalPaymentIntent(external),
		})
		const card = computeMeetingPaymentBreakdown(1_000)
		expect(receipt.processingFeePhp).toBe(0)
		expect(card.processingFeePhp).toBeGreaterThan(0)
		expect(receipt.totalPhp).toBeLessThan(card.totalPhp)
	})
})
