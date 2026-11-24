import { edstAmountForRegistryAct, type QuoteEdstSource } from "./quoted-edst"
import { resolveQuotedEdstAmountPhp } from "./resolve-registry-fee-php"

describe("resolveQuotedEdstAmountPhp", () => {
	it("uses the appointment eDST when that quote waived the fee", () => {
		expect(
			resolveQuotedEdstAmountPhp({
				appointmentDocumentFeePhp: 0,
				appointmentDocumentEdstAmountPhp: 30,
				reviewDocumentFeePhp: 0,
				reviewDocumentEdstAmountPhp: 80,
			})
		).toBe(30)
	})

	it("uses the review quote when the appointment fee was never set", () => {
		expect(
			resolveQuotedEdstAmountPhp({
				appointmentDocumentFeePhp: null,
				reviewDocumentFeePhp: 0,
				reviewDocumentEdstCount: 1,
			})
		).toBe(30)
	})

	it("returns null when no quote set a fee", () => {
		expect(
			resolveQuotedEdstAmountPhp({
				appointmentDocumentEdstAmountPhp: 30,
				reviewDocumentEdstCount: 1,
			})
		).toBeNull()
	})
})

describe("edstAmountForRegistryAct", () => {
	const appointment: QuoteEdstSource = {
		fileObjectId: "file-1",
		appointmentId: "appt-1",
		feePhp: 0,
		edstCount: 1,
		edstAmountPhp: 30,
	}

	it("reads eDST for a waived fee on the matching document", () => {
		expect(
			edstAmountForRegistryAct(
				{ feePhp: 0, documentFileObjectId: "file-1", appointmentId: "appt-1" },
				[appointment],
				[]
			)
		).toBe(30)
	})

	it("skips eDST lookup when the book fee is already positive", () => {
		expect(
			edstAmountForRegistryAct(
				{ feePhp: 500, documentFileObjectId: "file-1", appointmentId: "appt-1" },
				[appointment],
				[]
			)
		).toBeNull()
	})

	it("returns null for a waived fee with no stored eDST", () => {
		expect(
			edstAmountForRegistryAct(
				{ feePhp: 0, documentFileObjectId: "file-1", appointmentId: "appt-1" },
				[{ ...appointment, edstCount: 0, edstAmountPhp: null }],
				[]
			)
		).toBeNull()
	})
})
