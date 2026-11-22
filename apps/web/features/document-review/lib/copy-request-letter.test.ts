import { describe, expect, it } from "vitest"

import { defaultCopyRequestVerification } from "@/features/legal-templates/types"

import {
	COPY_REQUEST_INCOMPLETE_MESSAGE,
	copyRequestLetterError,
	copyRequestLetterPayload,
} from "./notarization-request-details"

const signed = {
	...defaultCopyRequestVerification,
	dateOfRequest: "November 22, 2026",
	requestingPartyName: "Juan Dela Cruz",
	purpose: "Bank requirement",
	signature: { imageDataUrl: "data:image/png;base64,AAAA", signatureType: "drawn" as const },
}

describe("Copy Request letter (RON-127)", () => {
	it("is not required for other acts", () => {
		expect(copyRequestLetterError({ notarizationType: "jurat" })).toBeNull()
		expect(copyRequestLetterPayload({ notarizationType: "jurat", copyRequest: signed })).toBeUndefined()
	})

	it("blocks a Certified True Copy until the letter is filled in and signed", () => {
		expect(copyRequestLetterError({ notarizationType: "copy_certification" })).toBe(
			COPY_REQUEST_INCOMPLETE_MESSAGE
		)
		expect(
			copyRequestLetterError({
				notarizationType: "copy_certification",
				copyRequest: { ...signed, signature: null },
			})
		).toBe(COPY_REQUEST_INCOMPLETE_MESSAGE)
		expect(
			copyRequestLetterError({
				notarizationType: "copy_certification",
				copyRequest: { ...signed, purpose: " " },
			})
		).toBe(COPY_REQUEST_INCOMPLETE_MESSAGE)
	})

	it("builds the contract payload from a signed letter", () => {
		const payload = copyRequestLetterPayload({
			notarizationType: "copy_certification",
			copyRequest: signed,
		})
		expect(payload?.signature).toEqual(signed.signature)
		expect(payload?.requestingPartyName).toBe("Juan Dela Cruz")
	})
})
