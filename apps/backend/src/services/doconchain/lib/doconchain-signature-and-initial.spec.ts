import {
	markHasRenderableContent,
	markHasRenderableImage,
	parseDoconchainSignatureAndInitialResponse,
	parseDoconchainSignatureMark,
	textMarkToSvgDataUrl,
} from "./doconchain-signature-and-initial"

describe("parseDoconchainSignatureMark", () => {
	it("parses nested url marks", () => {
		expect(
			parseDoconchainSignatureMark({ type: "drawn", url: "https://cdn.example/sig.png" })
		).toEqual({
			type: "drawn",
			imageUrl: "https://cdn.example/sig.png",
			imageDataUrl: null,
			text: null,
		})
	})

	it("wraps bare base64", () => {
		const b64 = "a".repeat(80)
		const mark = parseDoconchainSignatureMark(b64)
		expect(mark?.imageDataUrl).toBe(`data:image/png;base64,${b64}`)
	})
})

describe("parseDoconchainSignatureAndInitialResponse", () => {
	it("reads data.signature / data.initial", () => {
		const out = parseDoconchainSignatureAndInitialResponse({
			data: {
				signature: { type: "upload", image_url: "https://cdn.example/s.png" },
				initial: { type: "text", text: "CM" },
			},
		})
		expect(out.signature?.imageUrl).toBe("https://cdn.example/s.png")
		expect(out.initial?.text).toBe("CM")
		expect(markHasRenderableImage(out.signature)).toBe(true)
		expect(markHasRenderableImage(out.initial)).toBe(false)
		expect(markHasRenderableContent(out.initial)).toBe(true)
	})
})

describe("textMarkToSvgDataUrl", () => {
	it("renders typed text as an svg data url", () => {
		const url = textMarkToSvgDataUrl("Chano M.")
		expect(url?.startsWith("data:image/svg+xml;base64,")).toBe(true)
		expect(
			Buffer.from(url!.slice("data:image/svg+xml;base64,".length), "base64").toString("utf8")
		).toContain("Chano M.")
	})

	it("rejects empty text", () => {
		expect(textMarkToSvgDataUrl("   ")).toBeNull()
	})
})
