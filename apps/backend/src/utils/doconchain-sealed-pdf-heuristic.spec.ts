import {
	isAcceptableSealedNotarizedPdf,
	looksLikePdfMissingDoconchainNotarialSeal,
	looksLikePdfStrictlyMissingDoconchainNotarialSeal,
	pdfHasDoconchainNotarialSeal,
	pdfHasDoconchainSealedExportEvidence,
} from "./doconchain-sealed-pdf-heuristic"
import { pdfBufferLooksEncrypted } from "./decrypt-doconchain-pdf"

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

	it("strict mode rejects sign-only copies even without blank underscores", () => {
		const fakePdf = Buffer.from(
			`%PDF-1.4\n…signed body only…\n/Type /Page\n/Type /Page\n/Type /Page\n`
		)
		expect(looksLikePdfStrictlyMissingDoconchainNotarialSeal(fakePdf)).toBe(true)
	})

	it("pdfHasDoconchainNotarialSeal requires readable seal markers", () => {
		const sealed = Buffer.from(`%PDF-1.4\nELECTRONIC NOTARY PUBLIC\n`)
		const interim = Buffer.from(`%PDF-1.4\nDoc. No. 57;\nPage No. 57;\n`)
		expect(pdfHasDoconchainNotarialSeal(sealed)).toBe(true)
		expect(pdfHasDoconchainNotarialSeal(interim)).toBe(false)
	})

	it("pdfHasDoconchainSealedExportEvidence accepts seal text or /Encrypt, not page count", () => {
		const multiPageSignOnly = Buffer.from(
			`%PDF-1.4\n/Type /Page\n/Type /Page\n/Type /Page\nByteRange [0]\n`
		)
		const encryptedSealed = Buffer.from(`%PDF-1.4\n/Encrypt 9 0 R\n/Type /Page\n`)
		const withSeal = Buffer.from(`%PDF-1.4\nELECTRONIC NOTARY PUBLIC\n`)

		expect(pdfHasDoconchainSealedExportEvidence(multiPageSignOnly)).toBe(false)
		expect(looksLikePdfStrictlyMissingDoconchainNotarialSeal(multiPageSignOnly)).toBe(true)
		expect(pdfHasDoconchainSealedExportEvidence(encryptedSealed)).toBe(true)
		expect(pdfHasDoconchainSealedExportEvidence(withSeal)).toBe(true)
	})

	it("isAcceptableSealedNotarizedPdf trusts DocOnChain when streams are compressed", () => {
		const compressedLike = Buffer.from(`%PDF-1.4\n/Filter/FlateDecode\n`)
		expect(isAcceptableSealedNotarizedPdf(compressedLike, false)).toBe(false)
		expect(isAcceptableSealedNotarizedPdf(compressedLike, true)).toBe(true)
	})

	it("a sealed PDF can fail both strict routes at once, which is why the vault is trusted", () => {
		// The shape that stalled registry View on a real notarization: DocOnChain compressed the
		// seal text out of latin1 reach, and the project carried no `document_password`, so there
		// was no `/Encrypt` either. Both strict acceptance routes say no — and they keep saying no
		// on every retry, because neither condition can change after the project is created.
		const compressedUnencrypted = Buffer.from(`%PDF-1.4\n/Filter/FlateDecode\n/Type /Page\n`)

		expect(pdfHasDoconchainNotarialSeal(compressedUnencrypted)).toBe(false)
		expect(pdfBufferLooksEncrypted(compressedUnencrypted)).toBe(false)
		expect(pdfHasDoconchainSealedExportEvidence(compressedUnencrypted)).toBe(false)

		// Trusting the published source is what makes it viewable…
		expect(isAcceptableSealedNotarizedPdf(compressedUnencrypted, true)).toBe(true)

		// …and trust is not blanket: the audit certificate and the blank template stay rejected,
		// so a sign-only interim copy cannot ride in on the same allowance.
		const certificate = Buffer.from(`%PDF-1.4\nCERTIFICATE OF COMPLETION\nRecipient Activity\n`)
		const blankTemplate = Buffer.from(
			`%PDF-1.4\nRoll of Attorneys No. ____\nPTR No. ____\nIBP No. ____\n`
		)
		expect(isAcceptableSealedNotarizedPdf(certificate, true)).toBe(false)
		expect(isAcceptableSealedNotarizedPdf(blankTemplate, true)).toBe(false)
	})
})
