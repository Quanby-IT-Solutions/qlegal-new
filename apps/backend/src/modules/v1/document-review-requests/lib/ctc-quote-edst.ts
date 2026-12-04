import { ctcQuoteEdstAmountPhp, persistedEdstQuote, type SendCtcReviewQuote } from "@repo/contracts"

/**
 * RON-223 — a Certified True Copy is not exempt from documentary stamp tax. The ENP's CTC quote
 * carries the notarial fee and the eDST; both land on the CTC's review file like a regular
 * review quote: `feePhp` is the total charged (fee + eDST, so payment amounts and the notarial
 * book follow it), and the eDST columns hold the stamps the seal prints.
 */
export function ctcQuoteFileValues(
	input: Pick<SendCtcReviewQuote, "feePhp" | "edstCount" | "edstStamps">
): {
	feePhp: number
	edstCount: number
	edstAmountCentavos: number | null
	edstAtcCode: string | null
	edstStamps: { amountCentavos: number; atcCode: string }[]
} {
	const edstAmountPhp = ctcQuoteEdstAmountPhp(input)
	const edst = persistedEdstQuote({
		edstCount: input.edstCount,
		edstAmountPhp,
		edstStamps: input.edstStamps,
	})
	return {
		feePhp: Math.max(0, Math.floor(input.feePhp)) + edstAmountPhp,
		...edst,
	}
}
