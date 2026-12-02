import { typedSignatureSvgDataUrl } from "@/modules/v1/registry/lib/resolve-enp-digital-signature"

import {
	qsignSignatureImageDataUrl,
	savedQsignSignatureToImageData,
} from "./qsign-enb-signature-image"

describe("qsignSignatureImageDataUrl", () => {
	it("keeps png/jpeg data URLs", () => {
		const png =
			"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
		expect(qsignSignatureImageDataUrl(png, "drawn")).toBe(png)
	})

	it("rasterizes typed plain-text names to SVG", () => {
		expect(qsignSignatureImageDataUrl("Juan Cruz", "typed")).toBe(
			typedSignatureSvgDataUrl("Juan Cruz")
		)
	})

	it("treats untyped plain ceremony text as a typed mark", () => {
		expect(qsignSignatureImageDataUrl("Elena Reyes")).toBe(typedSignatureSvgDataUrl("Elena Reyes"))
	})

	it("does not invent an image for drawn marks that are not data URLs", () => {
		expect(qsignSignatureImageDataUrl("Juan Cruz", "drawn")).toBeNull()
	})

	it("returns null for blank values", () => {
		expect(qsignSignatureImageDataUrl("   ", "typed")).toBeNull()
	})
})

describe("savedQsignSignatureToImageData", () => {
	it("converts typed profile marks", () => {
		expect(
			savedQsignSignatureToImageData({
				kind: "signature",
				signatureType: "typed",
				value: "Atty. Ana Cruz",
				updatedAt: new Date().toISOString(),
			})
		).toBe(typedSignatureSvgDataUrl("Atty. Ana Cruz"))
	})

	it("keeps drawn profile marks", () => {
		const png =
			"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
		expect(
			savedQsignSignatureToImageData({
				kind: "signature",
				signatureType: "drawn",
				value: png,
				updatedAt: new Date().toISOString(),
			})
		).toBe(png)
	})
})
