import { describe, expect, it } from "vitest"

import {
	buildCopyRequestVerificationPdfBytes,
	isCopyRequestVerificationComplete,
	validateCopyRequestVerification,
} from "./copy-request-verification-pdf"
import { defaultCopyRequestVerification } from "../types"

describe("copy-request-verification-pdf", () => {
	it("requires the core letter fields before the form can be the session document", () => {
		expect(isCopyRequestVerificationComplete(defaultCopyRequestVerification)).toBe(false)
		expect(validateCopyRequestVerification(defaultCopyRequestVerification).errors[0]).toMatch(
			/date of request/i
		)

		expect(
			isCopyRequestVerificationComplete({
				...defaultCopyRequestVerification,
				dateOfRequest: "4 November 2026",
				requestingPartyName: "Ana Cruz",
				enpName: "Atty. Simon Simone",
				purpose: "Due diligence",
			})
		).toBe(true)
	})

	it("builds a PDF from the filled letter", async () => {
		const bytes = await buildCopyRequestVerificationPdfBytes({
			...defaultCopyRequestVerification,
			dateOfRequest: "4 November 2026",
			requestingPartyName: "Ana Cruz",
			enpName: "Atty. Simon Simone",
			purpose: "Due diligence",
			documentType: "Deed of Absolute Sale",
		})
		expect(bytes.byteLength).toBeGreaterThan(500)
		expect(String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!)).toBe("%PDF")
	})
})
