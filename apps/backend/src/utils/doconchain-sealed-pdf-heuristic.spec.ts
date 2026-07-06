import {
	isAcceptableSealedNotarizedPdf,
	looksLikePdfMissingDoconchainNotarialSeal,
	looksLikePdfStrictlyMissingDoconchainNotarialSeal,
	pdfHasDoconchainNotarialSeal,
} from "./doconchain-sealed-pdf-heuristic"

describe("looksLikePdfMissingDoconchainNotarialSeal", () => {
	it("flags interim PDFs with blank notarial template lines", () => {
		const fakePdf = Buffer.from(
			`%PDF-1.4\n…Roll of Attorneys No. _____\nPTR No. _____,\nIBP No. _____,\nDoc. No. _____\nPage No. _____\nBook No. _____\n`
		)
		expect(looksLikePdfMissingDoconchainNotarialSeal(fakePdf)).toBe(true)
	})

	it("accepts PDFs with the DocOnChain electronic notarial seal block", () => {
		const fakePdf = Buffer.from(
			`%PDF-1.4\n…ELECTRONIC NOTARY PUBLIC\nENP Name: Mavis Montesor\nCommission No. & Validity of Commission: NPN-2026-00013\nMode of Electronic Notarization: REN\n`
		)
		expect(looksLikePdfMissingDoconchainNotarialSeal(fakePdf)).toBe(false)
	})

	it("does not block unknown PDFs on the permissive view path", () => {
		const fakePdf = Buffer.from(`%PDF-1.4\n…signed body only…\n`)
		expect(looksLikePdfMissingDoconchainNotarialSeal(fakePdf)).toBe(false)
	})

	it("strict mode only flags blank template PDFs, not compressed sealed copies", () => {
		const fakePdf = Buffer.from(`%PDF-1.4\n…signed body only…\n`)
		expect(looksLikePdfStrictlyMissingDoconchainNotarialSeal(fakePdf)).toBe(false)
	})

	it("pdfHasDoconchainNotarialSeal requires readable seal markers", () => {
		const sealed = Buffer.from(`%PDF-1.4\nELECTRONIC NOTARY PUBLIC\n`)
		const interim = Buffer.from(`%PDF-1.4\nDoc. No. 57;\nPage No. 57;\n`)
		expect(pdfHasDoconchainNotarialSeal(sealed)).toBe(true)
		expect(pdfHasDoconchainNotarialSeal(interim)).toBe(false)
	})

	it("isAcceptableSealedNotarizedPdf trusts DocOnChain when streams are compressed", () => {
		const compressedLike = Buffer.from(`%PDF-1.4\n/Filter/FlateDecode\n`)
		expect(isAcceptableSealedNotarizedPdf(compressedLike, false)).toBe(false)
		expect(isAcceptableSealedNotarizedPdf(compressedLike, true)).toBe(true)
	})

	it("accepts ENB-footer PDF when DocOnChain publish is trusted (seal may be compressed)", () => {
		const enbStamped = Buffer.from(`%PDF-1.4\nqlegal-notarial-book-footer\nDoc. No. 57;\n`)
		expect(isAcceptableSealedNotarizedPdf(enbStamped, false)).toBe(false)
		expect(isAcceptableSealedNotarizedPdf(enbStamped, true)).toBe(true)
	})
})
