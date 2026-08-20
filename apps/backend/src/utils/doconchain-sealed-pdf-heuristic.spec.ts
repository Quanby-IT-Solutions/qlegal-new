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

	it("multi-page originals without seal markers are not treated as sealed by strict missing-seal check", () => {
		// Slide decks have many pages but no blank Doc./Page/Book template — must not look "sealed".
		const deck = Buffer.from(
			`%PDF-1.4\n/Type /Page\n/Type /Page\n/Type /Page\nALIGNMENT MEETING WITH ENF PROVIDERS\n`
		)
		expect(pdfHasDoconchainNotarialSeal(deck)).toBe(false)
		expect(looksLikePdfStrictlyMissingDoconchainNotarialSeal(deck)).toBe(false)
	})

	it("isAcceptableSealedNotarizedPdf trusts DocOnChain when streams are compressed", () => {
		const compressedLike = Buffer.from(`%PDF-1.4\n/Filter/FlateDecode\n`)
		expect(isAcceptableSealedNotarizedPdf(compressedLike, false)).toBe(false)
		expect(isAcceptableSealedNotarizedPdf(compressedLike, true)).toBe(true)
	})
})
