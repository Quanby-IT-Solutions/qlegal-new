import { afterEach, describe, expect, it, vi } from "vitest"

import { renderTypedSignatureImage } from "./render-typed-signature-image"

describe("renderTypedSignatureImage", () => {
	afterEach(() => {
		vi.restoreAllMocks()
	})

	it("returns null for blank text", () => {
		expect(renderTypedSignatureImage("   ")).toBeNull()
	})

	it("draws the name in a serif font and returns a PNG data URL", () => {
		const fillText = vi.fn()
		const fillRect = vi.fn()
		vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
			fillRect,
			fillText,
			measureText: (text: string) => ({ width: text.length * 20 }),
			font: "",
			fillStyle: "",
			textAlign: "center",
			textBaseline: "middle",
		} as unknown as CanvasRenderingContext2D)
		vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
			"data:image/png;base64,TYPEDSIGNATUREIMAGE"
		)

		expect(renderTypedSignatureImage("Elena Reyes")).toBe(
			"data:image/png;base64,TYPEDSIGNATUREIMAGE"
		)
		expect(fillText).toHaveBeenCalledWith("Elena Reyes", 600, 180)
		expect(fillRect).toHaveBeenCalled()
	})
})
