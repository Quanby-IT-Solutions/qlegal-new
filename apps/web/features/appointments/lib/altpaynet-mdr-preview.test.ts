import { describe, expect, it } from "vitest"

import {
	computeAltPayNetProcessingFeePreviewPhp,
	formatAltPayNetMdrPreviewHint,
	resolveAltPayNetMdrPreview,
} from "./altpaynet-mdr-preview"

describe("altpaynet-mdr-preview", () => {
	it("defaults to card 3%", () => {
		expect(resolveAltPayNetMdrPreview(null)).toEqual({
			kind: "percent",
			bps: 300,
			label: "Card",
		})
		expect(formatAltPayNetMdrPreviewHint("MasterCard")).toBe("Card · 3%")
		expect(computeAltPayNetProcessingFeePreviewPhp(400, "MasterCard")).toBe(12)
	})

	it("maps GCash and Maya percent MDR", () => {
		expect(computeAltPayNetProcessingFeePreviewPhp(400, "GCash")).toBe(9)
		expect(formatAltPayNetMdrPreviewHint("GCash")).toBe("GCash · 2.25%")
		expect(computeAltPayNetProcessingFeePreviewPhp(400, "Maya")).toBe(8)
		expect(formatAltPayNetMdrPreviewHint("Maya")).toBe("Maya · 1.9%")
	})

	it("uses QR Ph flat fee", () => {
		expect(computeAltPayNetProcessingFeePreviewPhp(400, "QR Ph")).toBe(15)
		expect(formatAltPayNetMdrPreviewHint("QR Ph")).toBe("QR Ph · ₱15")
	})
})
