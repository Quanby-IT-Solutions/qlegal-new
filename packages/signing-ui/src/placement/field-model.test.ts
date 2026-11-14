import { describe, expect, it } from "vitest"

import {
	fieldTypeLabel,
	NOTARY_CERTIFICATE_FIELD_LABEL,
	numberRepeatedLabels,
	signerFieldLabel,
} from "./field-model.js"

describe("signerFieldLabel", () => {
	it("names the signer and the field type", () => {
		expect(signerFieldLabel({ type: "SIGNATURE", signerName: "Jane Doe" })).toBe(
			"Jane Doe — Signature"
		)
		expect(signerFieldLabel({ type: "INITIAL", signerName: "Jane Doe" })).toBe(
			"Jane Doe — Initials"
		)
		expect(signerFieldLabel({ type: "DATE", signerName: " Jane Doe " })).toBe("Jane Doe — Date")
	})

	it("names the notary on the locked certificate slot", () => {
		expect(
			signerFieldLabel({
				type: "SIGNATURE",
				signerName: "Jane Doe",
				purpose: "notary_certificate_signature",
				fallbackLabel: NOTARY_CERTIFICATE_FIELD_LABEL,
			})
		).toBe("Notary Jane Doe — Certificate")
	})

	it("falls back to the stored label, then the type, when no name is known", () => {
		expect(signerFieldLabel({ type: "SIGNATURE", fallbackLabel: "Signature 3" })).toBe(
			"Signature 3"
		)
		expect(signerFieldLabel({ type: "SIGNATURE", signerName: "  ", fallbackLabel: "" })).toBe(
			"Signature"
		)
		expect(signerFieldLabel({ type: "SIGNATURE", signerName: null })).toBe("Signature")
		expect(signerFieldLabel({ type: "SIGNATURE", purpose: "notary_certificate_signature" })).toBe(
			NOTARY_CERTIFICATE_FIELD_LABEL
		)
	})

	it("keeps an unknown type readable", () => {
		expect(fieldTypeLabel("STAMP")).toBe("STAMP")
		expect(signerFieldLabel({ type: "STAMP", signerName: "Jane Doe" })).toBe("Jane Doe — STAMP")
	})
})

describe("numberRepeatedLabels", () => {
	it("numbers only the labels that repeat, in order", () => {
		expect(
			numberRepeatedLabels(["Jane Doe — Signature", "Jane Doe — Initials", "Jane Doe — Signature"])
		).toEqual(["Jane Doe — Signature 1", "Jane Doe — Initials", "Jane Doe — Signature 2"])
	})

	it("leaves unique labels untouched", () => {
		expect(numberRepeatedLabels(["A", "B"])).toEqual(["A", "B"])
		expect(numberRepeatedLabels([])).toEqual([])
	})
})
