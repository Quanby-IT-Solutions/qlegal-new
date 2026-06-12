/**
 * Heuristic: DocOnChain "Document Completed" PDFs should not leave blank notarial
 * template lines (Roll/PTR/IBP underscores) on the last page. Sign-only interim
 * copies often still contain those placeholders even when all parties have signed.
 */
export function looksLikePdfMissingDoconchainNotarialSeal(pdf: Buffer): boolean {
	if (!pdf.length || pdf.subarray(0, 4).toString("ascii") !== "%PDF") return true

	const tail = pdf.subarray(Math.max(0, pdf.length - 80_000)).toString("latin1")

	const hasBlankRollLine = /Roll of Attorneys No\.\s*_{2,}/i.test(tail)
	const hasBlankPtrLine = /PTR No\.\s*_{2,}/i.test(tail)
	const hasBlankIbpLine = /IBP No\.\s*_{2,}/i.test(tail)
	const hasBlankDocBlock =
		/Doc\.\s*No\.\s*_{2,}/i.test(tail) &&
		/Page\s*No\.\s*_{2,}/i.test(tail) &&
		/Book\s*No\.\s*_{2,}/i.test(tail)

	// Two or more blank credential lines → almost certainly pre-seal / template-only.
	const blankCredentialLines = [hasBlankRollLine, hasBlankPtrLine, hasBlankIbpLine].filter(Boolean)
		.length
	if (blankCredentialLines >= 2) return true
	if (hasBlankDocBlock && blankCredentialLines >= 1) return true

	return false
}
