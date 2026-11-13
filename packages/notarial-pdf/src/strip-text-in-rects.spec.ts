import { stripTextShowingInRects } from "./strip-text-in-rects.js"

describe("stripTextShowingInRects", () => {
	it("blanks a text run whose origin is inside the rect and leaves the one outside", () => {
		const preview = Buffer.from("13th day of November, 2026", "latin1").toString("hex")
		const keep = Buffer.from("SUBSCRIBED AND SWORN", "latin1").toString("hex")
		const content = [
			"q",
			"BT",
			"/F1 9 Tf",
			"1 0 0 1 120 400 Tm",
			`<${preview}> Tj`,
			"ET",
			"Q",
			"q",
			"BT",
			"1 0 0 1 40 400 Tm",
			`<${keep}> Tj`,
			"ET",
			"Q",
		].join("\n")

		const stripped = stripTextShowingInRects(content, [{ x: 100, y: 390, width: 180, height: 20 }])

		expect(stripped).not.toContain(preview)
		expect(stripped).toContain("() Tj")
		expect(stripped).toContain(keep)
	})
})
