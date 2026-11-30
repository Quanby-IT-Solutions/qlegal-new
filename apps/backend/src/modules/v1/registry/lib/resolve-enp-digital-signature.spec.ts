import {
	exportPartsFromSavedSignature,
	resolveEnpDigitalSignature,
	toEnpLedgerSignatureDto,
	typedSignatureSvgDataUrl,
} from "./resolve-enp-digital-signature"

const LEDGER_PNG = "data:image/png;base64,ledger"
const PROFILE_PNG = "data:image/png;base64,profile"

describe("resolveEnpDigitalSignature", () => {
	it("prefers the stored ledger signature when both exist", () => {
		expect(
			resolveEnpDigitalSignature({
				ledgerImageData: LEDGER_PNG,
				profile: { type: "uploaded", value: PROFILE_PNG },
			})
		).toEqual({ source: "ledger", imageDataUrl: LEDGER_PNG, typedText: null })
	})

	it("falls back to a profile image when no ledger signature is saved", () => {
		expect(
			resolveEnpDigitalSignature({
				ledgerImageData: null,
				profile: { type: "drawn", value: PROFILE_PNG },
			})
		).toEqual({ source: "profile", imageDataUrl: PROFILE_PNG, typedText: null })
	})

	it("falls back to a typed profile signature as an SVG with the typed name", () => {
		const resolved = resolveEnpDigitalSignature({
			ledgerImageData: "   ",
			profile: { type: "typed", value: "Atty. Ana Cruz" },
		})
		expect(resolved?.source).toBe("profile")
		expect(resolved?.typedText).toBe("Atty. Ana Cruz")
		expect(resolved?.imageDataUrl).toBe(typedSignatureSvgDataUrl("Atty. Ana Cruz"))
		expect(resolved?.imageDataUrl).toMatch(/^data:image\/svg\+xml/)
		expect(decodeURIComponent(resolved!.imageDataUrl.split(",", 2)[1] ?? "")).toContain(
			"Atty. Ana Cruz"
		)
	})

	it("treats a typed value that is already an image as an image", () => {
		expect(
			resolveEnpDigitalSignature({
				ledgerImageData: null,
				profile: { type: "typed", value: PROFILE_PNG },
			})
		).toEqual({ source: "profile", imageDataUrl: PROFILE_PNG, typedText: null })
	})

	it("returns null when neither store has a usable signature", () => {
		expect(resolveEnpDigitalSignature({ ledgerImageData: "", profile: null })).toBeNull()
		expect(
			resolveEnpDigitalSignature({
				ledgerImageData: null,
				profile: { type: "typed", value: "  " },
			})
		).toBeNull()
	})
})

describe("toEnpLedgerSignatureDto", () => {
	it("keeps imageData as the ledger row so Remove only clears the register signature", () => {
		const dto = toEnpLedgerSignatureDto({
			ledgerImageData: LEDGER_PNG,
			ledgerUpdatedAt: new Date("2026-11-21T13:00:00.000Z"),
			profile: { type: "uploaded", value: PROFILE_PNG },
		})
		expect(dto).toEqual({
			imageData: LEDGER_PNG,
			updatedAt: "2026-11-21T13:00:00.000Z",
			profileImageData: PROFILE_PNG,
			resolvedImageData: LEDGER_PNG,
			resolvedSource: "ledger",
		})
	})

	it("exposes the profile as the resolved export image when the ledger is empty", () => {
		const dto = toEnpLedgerSignatureDto({
			ledgerImageData: null,
			ledgerUpdatedAt: null,
			profile: { type: "uploaded", value: PROFILE_PNG },
		})
		expect(dto.imageData).toBeNull()
		expect(dto.profileImageData).toBe(PROFILE_PNG)
		expect(dto.resolvedImageData).toBe(PROFILE_PNG)
		expect(dto.resolvedSource).toBe("profile")
	})
})

describe("exportPartsFromSavedSignature", () => {
	it("ignores a non-image drawn value", () => {
		expect(exportPartsFromSavedSignature({ type: "drawn", value: "not-an-image" })).toEqual({
			imageDataUrl: null,
			typedText: null,
		})
	})
})
