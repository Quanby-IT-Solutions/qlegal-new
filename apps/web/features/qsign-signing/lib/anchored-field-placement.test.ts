import { describe, expect, it } from "vitest"

import { anchoredFieldPlacement } from "./anchored-field-placement"

const container = { top: 100, left: 50, width: 800, height: 600 }

describe("anchoredFieldPlacement", () => {
	it("sits just below the field, centred on it", () => {
		const placement = anchoredFieldPlacement({
			container,
			field: { top: 200, left: 450, width: 100, height: 30 },
			cardHeight: 200,
		})
		expect(placement.side).toBe("below")
		expect(placement.top).toBe(200 - 100 + 30 + 8)
		expect(placement.left).toBe(450 - 50 + 50 - 190)
		expect(placement.width).toBe(380)
	})

	it("flips above a field near the bottom", () => {
		const placement = anchoredFieldPlacement({
			container,
			field: { top: 620, left: 100, width: 100, height: 30 },
			cardHeight: 200,
		})
		expect(placement.side).toBe("above")
		expect(placement.top).toBe(620 - 100 - 8 - 200)
		expect(placement.left).toBe(8)
	})

	it("centres when the field is not on screen", () => {
		const placement = anchoredFieldPlacement({ container, field: null, cardHeight: 200 })
		expect(placement).toEqual({ side: "center", top: 200, left: 210, width: 380 })
		const offscreen = anchoredFieldPlacement({
			container,
			field: { top: 2000, left: 100, width: 100, height: 30 },
			cardHeight: 200,
		})
		expect(offscreen.side).toBe("center")
	})

	it("is a bottom sheet in a phone-width container", () => {
		const placement = anchoredFieldPlacement({
			container: { top: 0, left: 0, width: 360, height: 700 },
			field: { top: 100, left: 300, width: 50, height: 20 },
			cardHeight: 300,
		})
		expect(placement).toEqual({ side: "sheet", top: 400, left: 0, width: 360 })
	})

	it("clamps a card on a narrow desktop container", () => {
		const placement = anchoredFieldPlacement({
			container: { top: 0, left: 0, width: 700, height: 700 },
			field: { top: 100, left: 650, width: 40, height: 20 },
			cardHeight: 300,
		})
		expect(placement.width).toBe(380)
		expect(placement.left).toBe(700 - 380 - 8)
	})
})
