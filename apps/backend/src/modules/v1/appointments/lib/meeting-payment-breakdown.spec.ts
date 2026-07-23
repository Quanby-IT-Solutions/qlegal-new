import { formatAltPayNetMdrHint, resolveAltPayNetMdr } from "./altpaynet-mdr"
import {
	computeCashMeetingPaymentBreakdown,
	computeFirmSponsoredMeetingPaymentBreakdown,
	computeMeetingPaymentBreakdown,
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

describe("computeMeetingPaymentBreakdown", () => {
	it("applies card processing fee on top of convenience and VAT by default", () => {
		const breakdown = computeMeetingPaymentBreakdown(1_000)
		expect(breakdown.notarialFeePhp).toBe(1_000)
		expect(breakdown.convenienceFeePhp).toBe(50)
		expect(breakdown.processingFeePhp).toBe(32)
		expect(breakdown.processingFeeLabel).toBe("Card · 3%")
		expect(breakdown.vatPhp).toBe(130)
		expect(breakdown.totalPhp).toBe(1_212)
	})

	it("applies QR Ph flat processing fee when brand is QR Ph", () => {
		const breakdown = computeMeetingPaymentBreakdown(1_000, { paymentBrandLabel: "QR Ph" })
		expect(breakdown.processingFeePhp).toBe(15)
		expect(breakdown.processingFeeLabel).toBe("QR Ph · ₱15")
		expect(breakdown.vatPhp).toBe(128)
		expect(breakdown.totalPhp).toBe(1_193)
	})

	it("uses percent MDR when brand is Maya", () => {
		const breakdown = computeMeetingPaymentBreakdown(1_000, { paymentBrandLabel: "Maya" })
		expect(breakdown.processingFeePhp).toBe(20)
		expect(breakdown.processingFeeLabel).toBe("Maya · 1.9%")
	})

	it("uses percent MDR when brand is GCash", () => {
		const breakdown = computeMeetingPaymentBreakdown(1_000, { paymentBrandLabel: "GCash" })
		expect(breakdown.processingFeePhp).toBe(24)
		expect(formatAltPayNetMdrHint("GCash")).toBe("GCash · 2.25%")
	})
})

describe("computeCashMeetingPaymentBreakdown", () => {
	it("totals notarial fees only", () => {
		const breakdown = computeCashMeetingPaymentBreakdown(100)
		expect(breakdown).toEqual({
			notarialFeePhp: 100,
			convenienceFeePhp: 0,
			processingFeePhp: 0,
			vatPhp: 0,
			totalPhp: 100,
			processingFeeLabel: "Cash",
		})
	})
})

describe("computeFirmSponsoredMeetingPaymentBreakdown", () => {
	it("waives convenience fee and still applies MDR + VAT on notarial", () => {
		const breakdown = computeFirmSponsoredMeetingPaymentBreakdown(1_000)
		expect(breakdown.notarialFeePhp).toBe(1_000)
		expect(breakdown.convenienceFeePhp).toBe(0)
		expect(breakdown.processingFeePhp).toBe(30)
		expect(breakdown.processingFeeLabel).toBe("Card · 3%")
		expect(breakdown.vatPhp).toBe(124)
		expect(breakdown.totalPhp).toBe(1_154)
	})

	it("applies QR Ph flat MDR on notarial only", () => {
		const breakdown = computeFirmSponsoredMeetingPaymentBreakdown(1_000, {
			paymentBrandLabel: "QR Ph",
		})
		expect(breakdown.convenienceFeePhp).toBe(0)
		expect(breakdown.processingFeePhp).toBe(15)
		expect(breakdown.vatPhp).toBe(122)
		expect(breakdown.totalPhp).toBe(1_137)
	})
})
