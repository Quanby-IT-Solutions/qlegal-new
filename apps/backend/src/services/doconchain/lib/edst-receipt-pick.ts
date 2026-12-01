export type EdstReceiptCandidate = {
	transactionNo: string | null
	paidAt: Date | null
	amountCentavos: number | null
	atcCode: string | null
	/** Per-stamp amount + ATC when the quote stored distinct stamps. */
	edstStamps?: { amountCentavos: number; atcCode: string }[] | null
}

/** Prefer a BIR receipt that has txn + paid-at over quote-only amount/ATC rows. */
export function scoreEdstReceipt(receipt: EdstReceiptCandidate | null | undefined): number {
	if (!receipt) return -1
	let score = 0
	if (receipt.transactionNo?.trim()) score += 4
	if (receipt.paidAt) score += 4
	if (typeof receipt.amountCentavos === "number") score += 2
	if (receipt.atcCode?.trim()) score += 1
	return score
}

export function pickBestEdstReceipt(
	...candidates: Array<EdstReceiptCandidate | null | undefined>
): EdstReceiptCandidate | null {
	let best: EdstReceiptCandidate | null = null
	let bestScore = -1
	for (const candidate of candidates) {
		const score = scoreEdstReceipt(candidate)
		if (score > bestScore) {
			best = candidate ?? null
			bestScore = score
		}
	}
	return best
}
