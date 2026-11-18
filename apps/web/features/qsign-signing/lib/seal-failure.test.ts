import { describe, expect, it } from "vitest"

import { describeSealFailure, sealFailureText } from "./seal-failure"

function orpc(message: string, data?: Record<string, unknown>, status = 400) {
	return Object.assign(new Error(message), { code: "BAD_REQUEST", status, data })
}

describe("describeSealFailure (QUA-631 AC5)", () => {
	it("names the file and quotes the server's reason and code", () => {
		const failure = describeSealFailure(
			orpc(
				"This file has more than 500 pages, which is the limit for signing. Split it into smaller files and re-upload.",
				{
					code: "PDF_TOO_MANY_PAGES",
					fileName: "Deed of Sale.pdf",
				}
			),
			"Could not complete signing."
		)
		expect(failure).toEqual({
			code: "PDF_TOO_MANY_PAGES",
			fileName: "Deed of Sale.pdf",
			incidentId: null,
			reason:
				"This file has more than 500 pages, which is the limit for signing. Split it into smaller files and re-upload.",
		})
		expect(sealFailureText(failure)).toBe(
			"Deed of Sale.pdf: This file has more than 500 pages, which is the limit for signing. Split it into smaller files and re-upload."
		)
	})

	it("leaves the text as the server sent it when no file is named", () => {
		const failure = describeSealFailure(
			orpc("This PDF is password-protected."),
			"Could not complete signing."
		)
		expect(failure).toMatchObject({ code: null, fileName: null })
		expect(sealFailureText(failure)).toBe("This PDF is password-protected.")
	})

	it("falls back to friendly text for the code when the server sent only a generic message", () => {
		const failure = describeSealFailure(
			orpc("Internal server error", { code: "SEAL_TIMEOUT", fileName: "Deed A.pdf" }, 500),
			"Could not complete signing."
		)
		expect(failure.reason).toMatch(/took too long/)
		expect(failure.fileName).toBe("Deed A.pdf")
	})

	it("falls back to the caller's text for a plain error with no code", () => {
		expect(
			describeSealFailure(new Error("Internal server error"), "Could not complete signing.")
		).toEqual({
			code: null,
			fileName: null,
			incidentId: null,
			reason: "Internal server error",
		})
		expect(describeSealFailure(undefined, "Could not complete signing.").reason).toBe(
			"Could not complete signing."
		)
	})

	it("keeps the incident id a generic seal failure sends back", () => {
		const failure = describeSealFailure(
			orpc(
				"Notario.PH by Qlegal could not seal this document.",
				{
					code: "SEAL_FAILED",
					fileName: "Deed of Sale.pdf",
					incidentId: "8c1d0b2e-6a4f-4c2a-9d11-0a0b0c0d0e0f",
				},
				500
			),
			"Could not complete signing."
		)
		expect(failure.incidentId).toBe("8c1d0b2e-6a4f-4c2a-9d11-0a0b0c0d0e0f")
		expect(failure.code).toBe("SEAL_FAILED")
	})

	it("knows every code the backend raises on this path", () => {
		for (const code of [
			"PDF_TOO_LARGE",
			"PDF_TOO_MANY_PAGES",
			"PDF_TOO_SLOW",
			"PDF_ENCRYPTED",
			"PDF_UNREADABLE",
			"PDF_UNUSUAL_STRUCTURE",
			"SEAL_TIMEOUT",
			"SEAL_FAILED",
			"SIGNING_BUSY",
		]) {
			const failure = describeSealFailure(orpc("Internal server error", { code }, 500), "fallback")
			expect(failure.reason, code).not.toBe("fallback")
			expect(failure.reason, code).not.toBe("Internal server error")
		}
	})
})
