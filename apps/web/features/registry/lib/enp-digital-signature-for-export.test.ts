import { describe, expect, it } from "vitest"

import { enpDigitalSignatureForExport } from "./enp-digital-signature-for-export"

const LEDGER = "data:image/png;base64,ledger"
const PROFILE = "data:image/png;base64,profile"

describe("enpDigitalSignatureForExport", () => {
	it("prefers the resolved image so profile fallback is used when the ledger is empty", () => {
		expect(
			enpDigitalSignatureForExport({
				imageData: null,
				resolvedImageData: PROFILE,
			})
		).toBe(PROFILE)
	})

	it("falls back to the ledger image when resolved fields are absent", () => {
		expect(enpDigitalSignatureForExport({ imageData: LEDGER })).toBe(LEDGER)
	})

	it("returns null when neither image is present", () => {
		expect(enpDigitalSignatureForExport({ imageData: null, resolvedImageData: null })).toBeNull()
		expect(enpDigitalSignatureForExport(undefined)).toBeNull()
	})
})
