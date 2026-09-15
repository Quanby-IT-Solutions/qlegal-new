import {
	computeAltPayNetProcessingFeePhp,
	formatAltPayNetMdrHint,
	resolveAltPayNetMdr,
} from "./altpaynet-mdr"

jest.mock("@/config/env.config", () => ({
	env: {
		MEETING_QRPH_MDR_FLAT_PHP: 15,
		MEETING_PESONET_MDR_FLAT_PHP: 120,
	},
}))

describe("resolveAltPayNetMdr", () => {
	it("maps PESONET to the flat env fee", () => {
		expect(resolveAltPayNetMdr("PESONET")).toEqual({
			kind: "flat",
			amountPhp: 120,
			label: "PESONET",
		})
	})

	it("maps QR Ph variants and InstaPay to the QR Ph flat fee", () => {
		expect(resolveAltPayNetMdr("QRPH")).toEqual({
			kind: "flat",
			amountPhp: 15,
			label: "QR Ph",
		})
		expect(resolveAltPayNetMdr("InstaPay")).toEqual({
			kind: "flat",
			amountPhp: 15,
			label: "QR Ph",
		})
		expect(resolveAltPayNetMdr("Bank QR")).toEqual({
			kind: "flat",
			amountPhp: 15,
			label: "QR Ph",
		})
	})

	it("does not treat GCash QR as QR Ph", () => {
		expect(resolveAltPayNetMdr("GCash QR")).toEqual({
			kind: "percent",
			bps: 225,
			label: "GCash",
		})
	})

	it("maps ML Huillier spellings to 2.25%", () => {
		expect(resolveAltPayNetMdr("MLHuillier")).toEqual({
			kind: "percent",
			bps: 225,
			label: "ML Huillier",
		})
		expect(resolveAltPayNetMdr("ML Huillier")).toEqual({
			kind: "percent",
			bps: 225,
			label: "ML Huillier",
		})
	})

	it("maps GrabPay, PayMaya, and PalawanPay", () => {
		expect(resolveAltPayNetMdr("GrabPay")).toEqual({
			kind: "percent",
			bps: 225,
			label: "GrabPay",
		})
		expect(resolveAltPayNetMdr("PayMaya")).toEqual({
			kind: "percent",
			bps: 190,
			label: "Maya",
		})
		expect(resolveAltPayNetMdr("PalawanPay")).toEqual({
			kind: "percent",
			bps: 190,
			label: "PalawanPay",
		})
	})

	it.each([
		"Mastercard",
		"Amex",
		"Diners Club",
		"Discover",
		"JCB",
		"Union Pay",
		"UnionPay",
		"Debit Card",
	])("maps card brand %s to card MDR", brand => {
		expect(resolveAltPayNetMdr(brand)).toEqual({
			kind: "percent",
			bps: 300,
			label: "Card",
		})
	})

	it("defaults unknown brands to card MDR", () => {
		expect(resolveAltPayNetMdr("Unknown Wallet")).toEqual({
			kind: "percent",
			bps: 300,
			label: "Card",
		})
		expect(resolveAltPayNetMdr(undefined)).toEqual({
			kind: "percent",
			bps: 300,
			label: "Card",
		})
	})
})

describe("formatAltPayNetMdrHint", () => {
	it("formats QR Ph without the flat suffix", () => {
		expect(formatAltPayNetMdrHint("QR Ph")).toBe("QR Ph · ₱15")
	})

	it("formats other flat fees with the flat suffix", () => {
		expect(formatAltPayNetMdrHint("PESONET")).toBe("PESONET · ₱120 flat")
	})

	it("formats percent MDR and trims trailing zeros", () => {
		expect(formatAltPayNetMdrHint("VISA")).toBe("Card · 3%")
		expect(formatAltPayNetMdrHint("Maya")).toBe("Maya · 1.9%")
		expect(formatAltPayNetMdrHint("GCash")).toBe("GCash · 2.25%")
	})
})

describe("computeAltPayNetProcessingFeePhp", () => {
	it("returns the flat MDR amount for PESONET and QR Ph", () => {
		expect(computeAltPayNetProcessingFeePhp(1_000, "PESONET")).toBe(120)
		expect(computeAltPayNetProcessingFeePhp(1_000, "QR Ph")).toBe(15)
	})

	it("rounds percent MDR on the pre-processing amount", () => {
		expect(computeAltPayNetProcessingFeePhp(1_000, "VISA")).toBe(30)
		expect(computeAltPayNetProcessingFeePhp(1_050, "Maya")).toBe(20)
	})

	it("returns 0 when the amount before processing is not positive", () => {
		expect(computeAltPayNetProcessingFeePhp(0, "VISA")).toBe(0)
		expect(computeAltPayNetProcessingFeePhp(-10, "GCash")).toBe(0)
	})
})
