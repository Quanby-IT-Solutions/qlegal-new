import { afterEach, describe, expect, it, vi } from "vitest"

import { typedSignatureDataUrl } from "./typed-signature-image"

describe("typedSignatureDataUrl", () => {
	afterEach(() => vi.restoreAllMocks())

	it("renders the typed name to a PNG data URL", () => {
		const fillText = vi.fn()
		vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
			font: "",
			fillStyle: "",
			textBaseline: "",
			measureText: () => ({ width: 200 }),
			fillText,
		} as unknown as CanvasRenderingContext2D)
		vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
			"data:image/png;base64,QUJD"
		)
		expect(typedSignatureDataUrl("  Juan Dela Cruz ")).toBe("data:image/png;base64,QUJD")
		expect(fillText).toHaveBeenCalledWith("Juan Dela Cruz", 12, expect.any(Number), expect.any(Number))
	})

	it("returns null for an empty name or when there is no canvas", () => {
		expect(typedSignatureDataUrl("   ")).toBeNull()
		vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null)
		expect(typedSignatureDataUrl("Juan")).toBeNull()
	})
})
