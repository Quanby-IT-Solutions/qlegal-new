import { pdfBufferLooksEncrypted } from "./decrypt-doconchain-pdf"

/**
 * Heuristic: DocOnChain interim PDFs often still have blank SC template underscores
 * on the last page (Roll/PTR/IBP, Doc/Page/Book). Sealed copies replace those with
 * the electronic notarial block and apply `document_password` (/Encrypt).
 *
 * Sign-only interim copies can be multi-page (signatures only) with neither seal text
 * nor encryption — never treat page count alone as proof of sealing.
 */
const MAX_SCAN_BYTES = 12 * 1024 * 1024

/** Legacy marker from when qLegal post-stamped Doc./Page/Book/Series on PDFs (no longer applied). */
const QLEGAL_NOTARIAL_BOOK_FOOTER_MARKER = "qlegal-notarial-book-footer"

/** DocOnChain renders these on the sealed notarial certification block. */
const SEAL_POSITIVE_MARKERS = [
	/ELECTRONIC\s+NOTARY\s+PUBLIC/i,
	/ENP\s*Name\s*:/i,
	/Commission\s+No\.\s*&\s*Validity/i,
	/Mode\s+of\s+Electronic\s+Notarization/i,
] as const

/** DocOnChain audit-trail PDF — not the notarized instrument. */
const CERTIFICATE_OF_COMPLETION_MARKERS = [
	/CERTIFICATE\s+OF\s+COMPLETION/i,
	/Recipient\s+Activity/i,
] as const

export type NotarizedPdfSealHeuristicOptions = {
	/** When true, only accept PDFs with readable seal text or trusted completed source. */
	strict?: boolean
	trustDocumentCompleted?: boolean
	acceptAnySignedPdf?: boolean
}

function pdfBinarySample(pdf: Buffer): string {
	const len = Math.min(pdf.length, MAX_SCAN_BYTES)
	return pdf.subarray(0, len).toString("latin1")
}

function hasDoconchainNotarialSealBlock(sample: string): boolean {
	return SEAL_POSITIVE_MARKERS.some(re => re.test(sample))
}

/** True when the PDF contains readable DocOnChain electronic notarial seal / certification text. */
export function pdfHasDoconchainNotarialSeal(pdf: Buffer): boolean {
	if (!pdf.length || pdf.subarray(0, 4).toString("ascii") !== "%PDF") return false
	return hasDoconchainNotarialSealBlock(pdfBinarySample(pdf))
}

function hasBlankNotarialTemplateLines(sample: string): boolean {
	const hasBlankRollLine = /Roll\s+of\s+Attorneys?\s+No\.\s*_{2,}/i.test(sample)
	const hasBlankPtrLine = /PTR\s+No\.\s*_{2,}/i.test(sample)
	const hasBlankIbpLine = /IBP\s+No\.\s*_{2,}/i.test(sample)
	const hasBlankDocBlock =
		/Doc\.\s*No\.\s*_{2,}/i.test(sample) &&
		/Page\s*No\.\s*_{2,}/i.test(sample) &&
		/Book\s*No\.\s*_{2,}/i.test(sample)

	const blankCredentialLines = [hasBlankRollLine, hasBlankPtrLine, hasBlankIbpLine].filter(
		Boolean
	).length
	if (blankCredentialLines >= 2) return true
	if (hasBlankDocBlock && blankCredentialLines >= 1) return true
	if (hasBlankDocBlock) return true

	return false
}

/** True when the PDF still shows blank DocOnChain notarial template underscores. */
export function pdfHasBlankNotarialTemplateLines(pdf: Buffer): boolean {
	if (!pdf.length || pdf.subarray(0, 4).toString("ascii") !== "%PDF") return false
	return hasBlankNotarialTemplateLines(pdfBinarySample(pdf))
}

/** Legacy PDFs may still carry our old footer marker without a DocOnChain seal (pre-seal interim). */
export function pdfHasQlegalFooterWithoutDoconchainSeal(pdf: Buffer): boolean {
	if (!pdf.length || pdf.subarray(0, 4).toString("ascii") !== "%PDF") return false
	const sample = pdfBinarySample(pdf)
	return (
		sample.includes(QLEGAL_NOTARIAL_BOOK_FOOTER_MARKER) && !hasDoconchainNotarialSealBlock(sample)
	)
}

/** Rough page count from PDF object markers (good enough to detect appended certification pages). */
export function pdfApproxPageCount(pdf: Buffer): number {
	if (!pdf.length || pdf.subarray(0, 4).toString("ascii") !== "%PDF") return 0
	const matches = pdfBinarySample(pdf).match(/\/Type\s*\/Page\b/g)
	return matches?.length ?? 0
}

/** True when bytes are DocOnChain's Certificate of Completion (audit trail), not the notarized file. */
export function pdfLooksLikeDoconchainCertificateOfCompletion(pdf: Buffer): boolean {
	if (!pdf.length || pdf.subarray(0, 4).toString("ascii") !== "%PDF") return false
	const sample = pdfBinarySample(pdf)
	return CERTIFICATE_OF_COMPLETION_MARKERS.every(re => re.test(sample))
}

/**
 * Evidence that DocOnChain finished sealing: readable notarial block, or open-password
 * encryption (seal text is often unreadable in encrypted streams).
 * Multi-page signed bodies without either are still interim — do not use page count.
 */
export function pdfHasDoconchainSealedExportEvidence(pdf: Buffer): boolean {
	if (!pdf.length || pdf.subarray(0, 4).toString("ascii") !== "%PDF") return false
	if (pdfLooksLikeDoconchainCertificateOfCompletion(pdf)) return false
	if (pdfHasDoconchainNotarialSeal(pdf)) return true
	return pdfBufferLooksEncrypted(pdf)
}

/**
 * Whether bytes are safe to treat as the final notarized PDF.
 * When DocOnChain reports Document Completed, trust that signal if the PDF is not
 * clearly an interim template (seal text may live in compressed streams we cannot scan).
 */
export function isAcceptableSealedNotarizedPdf(
	pdf: Buffer,
	trustDoconchainPublished = false
): boolean {
	if (!pdf.length || pdf.subarray(0, 4).toString("ascii") !== "%PDF") return false
	if (pdfLooksLikeDoconchainCertificateOfCompletion(pdf)) return false
	if (pdfHasDoconchainSealedExportEvidence(pdf)) return true
	if (pdfHasBlankNotarialTemplateLines(pdf)) return false
	if (pdfHasQlegalFooterWithoutDoconchainSeal(pdf)) return trustDoconchainPublished
	return trustDoconchainPublished
}

/**
 * Returns true when the PDF is clearly a pre-seal / sign-only interim copy.
 * When unsure, returns false so View/Download is not blocked.
 */
export function looksLikePdfMissingDoconchainNotarialSeal(
	pdf: Buffer,
	opts?: NotarizedPdfSealHeuristicOptions
): boolean {
	if (!pdf.length || pdf.subarray(0, 4).toString("ascii") !== "%PDF") return true
	if (opts?.acceptAnySignedPdf) return false

	const sample = pdfBinarySample(pdf)
	if (hasDoconchainNotarialSealBlock(sample)) return false
	if (hasBlankNotarialTemplateLines(sample)) return true

	if (opts?.trustDocumentCompleted || !opts?.strict) return false

	return true
}

/**
 * Strict check for S3 archive / View gates.
 * Reject blank templates and sign-only copies that lack seal text and password encryption
 * (multi-page signed PDFs without /Encrypt are a common DocOnChain pre-seal artifact).
 */
export function looksLikePdfStrictlyMissingDoconchainNotarialSeal(pdf: Buffer): boolean {
	if (!pdf.length || pdf.subarray(0, 4).toString("ascii") !== "%PDF") return true
	if (pdfHasDoconchainSealedExportEvidence(pdf)) return false
	const sample = pdfBinarySample(pdf)
	if (hasBlankNotarialTemplateLines(sample)) return true
	// No seal markers and no /Encrypt — treat as interim even when page count > 1.
	return true
}
