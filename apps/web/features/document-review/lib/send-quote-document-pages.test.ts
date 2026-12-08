import { describe, expect, it } from "vitest"

import { FEE_REMARKS_REQUIRED_MESSAGE } from "@repo/contracts"

import {
	canShowNextQuoteDocument,
	canShowPreviousQuoteDocument,
	clampQuoteDocumentPage,
	findFirstInvalidQuoteLine,
	QUOTE_FEE_INVALID_MESSAGE,
	QUOTE_FEE_REQUIRED_MESSAGE,
	validateQuotedFeeInput,
	pageIndexForDocumentId,
	patchQuoteLineById,
	quoteDocumentPositionLabel,
	quoteLinePatchClearsFieldError,
	quoteSubmitToastForIssue,
	removeQuoteLineById,
	reorderQuoteLines,
	shouldPaginateQuoteDocuments,
	sumQuotedFeePhp,
	type QuoteLineValidationInput,
} from "./send-quote-document-pages"

function line(
	fileObjectId: string,
	patch: Partial<QuoteLineValidationInput> = {}
): QuoteLineValidationInput {
	return {
		fileObjectId,
		label: fileObjectId,
		documentType: "Certificate of Employment",
		documentTypeConfirmed: true,
		signingStatusConfirmed: true,
		feePhp: "500",
		feeRemarks: "Standard Rate",
		notarizationType: "acknowledgment",
		edstCount: 1,
		edstStamps: [{ amountPhp: "30", atcCode: "DS2114" }],
		...patch,
	}
}

describe("send quote document pages", () => {
	it("paginates only when two or more documents are present and clamps the ends", () => {
		expect(shouldPaginateQuoteDocuments(0)).toBe(false)
		expect(shouldPaginateQuoteDocuments(1)).toBe(false)
		expect(shouldPaginateQuoteDocuments(2)).toBe(true)
		expect(clampQuoteDocumentPage(-4, 3)).toBe(0)
		expect(clampQuoteDocumentPage(0, 3)).toBe(0)
		expect(clampQuoteDocumentPage(8, 3)).toBe(2)
		expect(canShowPreviousQuoteDocument(0)).toBe(false)
		expect(canShowPreviousQuoteDocument(1)).toBe(true)
		expect(canShowNextQuoteDocument(0, 3)).toBe(true)
		expect(canShowNextQuoteDocument(2, 3)).toBe(false)
		expect(quoteDocumentPositionLabel(0, 3)).toBe("Document 1 of 3")
		expect(quoteDocumentPositionLabel(2, 3)).toBe("Document 3 of 3")
		expect(quoteLinePatchClearsFieldError("feeRemarks", { feeRemarks: "Aid" })).toBe(true)
		expect(quoteLinePatchClearsFieldError("feeRemarks", { feePhp: "0" })).toBe(false)
	})

	it("keeps edits on the document id across patches, reorders, and removal", () => {
		const original = [
			line("doc-a", { feePhp: "111", feeRemarks: "Aid", documentTypeConfirmed: true }),
			line("doc-b", {
				feePhp: "222",
				signingStatusConfirmed: false,
				edstStamps: [{ amountPhp: "45", atcCode: "DS2114" }],
			}),
			line("doc-c", {
				feePhp: "333",
				edstStamps: [{ amountPhp: "30", atcCode: "DS0100" }],
			}),
		]

		const patched = patchQuoteLineById(original, "doc-b", { feePhp: "900", feeRemarks: "Kept" })
		expect(patched.find(item => item.fileObjectId === "doc-a")).toMatchObject({
			feePhp: "111",
			feeRemarks: "Aid",
		})
		expect(patched.find(item => item.fileObjectId === "doc-b")).toMatchObject({
			feePhp: "900",
			feeRemarks: "Kept",
			edstStamps: [{ amountPhp: "45", atcCode: "DS2114" }],
		})
		expect(patched.find(item => item.fileObjectId === "doc-c")?.edstStamps[0]?.atcCode).toBe(
			"DS0100"
		)

		const reordered = reorderQuoteLines(patched, 2, 0)
		expect(reordered.map(item => item.fileObjectId)).toEqual(["doc-c", "doc-a", "doc-b"])
		expect(reordered.find(item => item.fileObjectId === "doc-b")?.feePhp).toBe("900")
		expect(
			pageIndexForDocumentId(
				reordered.map(item => item.fileObjectId),
				"doc-b",
				1
			)
		).toBe(2)

		const removed = removeQuoteLineById(reordered, "doc-b")
		expect(removed.map(item => item.fileObjectId)).toEqual(["doc-c", "doc-a"])
		expect(removed.find(item => item.fileObjectId === "doc-a")?.feeRemarks).toBe("Aid")
		expect(
			pageIndexForDocumentId(
				removed.map(item => item.fileObjectId),
				null,
				2
			)
		).toBe(1)
		expect(
			pageIndexForDocumentId(
				removed.map(item => item.fileObjectId),
				"doc-a",
				0
			)
		).toBe(1)
	})

	it("sums every document fee, including lines that are not on the current page", () => {
		expect(sumQuotedFeePhp(["500", "0", "700", "", "abc", -20])).toBe(1200)
		const lines = [line("doc-a", { feePhp: "500" }), line("doc-b", { feePhp: "0" })]
		expect(sumQuotedFeePhp(lines.map(item => item.feePhp))).toBe(500)
		expect(sumQuotedFeePhp([lines[1]!.feePhp])).toBe(0)
	})

	it("jumps to the earliest document that fails the existing send checks", () => {
		const lines = [
			line("doc-a", { feePhp: "0", feeRemarks: "" }),
			line("doc-b", { documentTypeConfirmed: false, signingStatusConfirmed: false }),
			line("doc-c", { edstCount: 0 }),
		]

		const issue = findFirstInvalidQuoteLine(lines, { isConsultation: false })
		expect(issue).toMatchObject({
			fileObjectId: "doc-b",
			field: "documentTypeConfirmed",
		})
		expect(quoteSubmitToastForIssue(issue!, lines, false)).toBe(
			"Confirm the document type and signing status for doc-b before sending the quote."
		)

		const afterConfirmations = findFirstInvalidQuoteLine(
			lines.map(item =>
				item.fileObjectId === "doc-b"
					? { ...item, documentTypeConfirmed: true, signingStatusConfirmed: true }
					: item
			),
			{ isConsultation: false }
		)
		expect(afterConfirmations).toMatchObject({
			fileObjectId: "doc-a",
			field: "feeRemarks",
			message: FEE_REMARKS_REQUIRED_MESSAGE,
		})

		const removed = removeQuoteLineById(
			[line("doc-a"), line("doc-b", { signingStatusConfirmed: false })],
			"doc-b"
		)
		expect(findFirstInvalidQuoteLine(removed, { isConsultation: false })).toBeNull()

		expect(
			findFirstInvalidQuoteLine([line("doc-a", { feePhp: "100", feeRemarks: "" })], {
				isConsultation: false,
			})
		).toMatchObject({
			fileObjectId: "doc-a",
			field: "feeRemarks",
			message: FEE_REMARKS_REQUIRED_MESSAGE,
		})
		expect(
			quoteSubmitToastForIssue(
				findFirstInvalidQuoteLine([line("doc-a", { feeRemarks: "Other" })], {
					isConsultation: false,
				})!,
				[line("doc-a", { feeRemarks: "Other" })],
				false
			)
		).toBe("doc-a: Please add remarks for Other.")
	})

	it("reports eDST and signer failures on the document that owns them", () => {
		const lines = [
			line("doc-a"),
			line("doc-b", { edstStamps: [{ amountPhp: "", atcCode: "" }] }),
			line("doc-c", { edstStamps: [{ amountPhp: "30", atcCode: "" }] }),
		]
		expect(findFirstInvalidQuoteLine(lines, { isConsultation: false })?.field).toBe("edstAmount")
		expect(
			findFirstInvalidQuoteLine(
				[line("doc-a"), line("doc-b", { edstStamps: [{ amountPhp: "30", atcCode: "not valid" }] })],
				{
					isConsultation: false,
				}
			)
		).toMatchObject({ fileObjectId: "doc-b", field: "edstAtc" })
		// One shared amount/ATC is enough for any stamp quantity.
		expect(
			findFirstInvalidQuoteLine(
				[
					line("doc-a", {
						edstCount: 3,
						edstStamps: [{ amountPhp: "30", atcCode: "DS114" }],
					}),
				],
				{ isConsultation: false }
			)
		).toBeNull()
		expect(
			findFirstInvalidQuoteLine([line("doc-a"), line("doc-b")], {
				isConsultation: false,
				signerError: current =>
					current.fileObjectId === "doc-b"
						? "This schedule is in the past. Choose a new date and time in the future — once the original appointment time has passed, that slot can no longer be used."
						: null,
			})
		).toMatchObject({
			fileObjectId: "doc-b",
			field: "sessionSigners",
			message:
				"This schedule is in the past. Choose a new date and time in the future — once the original appointment time has passed, that slot can no longer be used.",
		})
		expect(
			findFirstInvalidQuoteLine([line("doc-a", { documentType: "  " })], {
				isConsultation: true,
			})?.field
		).toBe("documentType")
	})

	it("requires a Fee (PHP) entry and a whole number, allowing an explicit 0", () => {
		expect(validateQuotedFeeInput("")).toBe(QUOTE_FEE_REQUIRED_MESSAGE)
		expect(validateQuotedFeeInput("   ")).toBe(QUOTE_FEE_REQUIRED_MESSAGE)
		expect(validateQuotedFeeInput("abc")).toBe(QUOTE_FEE_INVALID_MESSAGE)
		expect(validateQuotedFeeInput("12.5")).toBe(QUOTE_FEE_INVALID_MESSAGE)
		expect(validateQuotedFeeInput("-5")).toBe(QUOTE_FEE_INVALID_MESSAGE)
		expect(validateQuotedFeeInput("0")).toBeNull()
		expect(validateQuotedFeeInput("1500")).toBeNull()

		expect(
			findFirstInvalidQuoteLine([line("doc-a", { feePhp: "" })], { isConsultation: false })
		).toMatchObject({ fileObjectId: "doc-a", field: "feePhp", message: QUOTE_FEE_REQUIRED_MESSAGE })
		expect(
			findFirstInvalidQuoteLine([line("doc-a", { feePhp: "0" })], { isConsultation: false })
		).toBeNull()
	})
})
