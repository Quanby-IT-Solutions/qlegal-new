const FEES_CHARGED_MISSING = "—"

/** Two decimal places, grouped thousands. Stable across runtimes (no locale). */
function formatPhpTwoDecimals(amount: number): string {
	const negative = amount < 0
	const [whole = "0", fraction = "00"] = Math.abs(amount).toFixed(2).split(".")
	const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
	return `${negative ? "-" : ""}${grouped}.${fraction}`
}

/**
 * Fees Charged for the notarial register.
 * A waived ₱0 fee still prints attached eDST. A positive fee keeps the label that
 * surface already used. A missing quote stays an em dash.
 */
export function formatFeesCharged(input: {
	feePhp: number | null | undefined
	edstAmountPhp?: number | null
	/** Label already printed when the notarial fee is greater than 0. */
	positiveFeeLabel: string
}): string {
	const fee = input.feePhp
	if (typeof fee !== "number" || !Number.isFinite(fee)) return FEES_CHARGED_MISSING
	if (fee > 0) return input.positiveFeeLabel
	if (fee < 0) return FEES_CHARGED_MISSING

	const edst = input.edstAmountPhp
	if (typeof edst === "number" && Number.isFinite(edst) && edst > 0) {
		return `PHP 0.00 + PHP ${formatPhpTwoDecimals(edst)} EDST`
	}
	return "PHP 0.00"
}
