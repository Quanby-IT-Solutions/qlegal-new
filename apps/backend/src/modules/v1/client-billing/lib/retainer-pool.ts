/** Remaining credit in the monthly retainer pool after usage draws. */
export function retainerPoolRemainingPhp(monthlyAmountPhp: number, usedPhp: number): number {
	const monthly = Math.max(0, Math.floor(monthlyAmountPhp))
	const used = Math.max(0, Math.floor(usedPhp))
	return Math.max(0, monthly - used)
}

export function retainerPoolCoversAmount(
	monthlyAmountPhp: number,
	usedPhp: number,
	amountPhp: number
): boolean {
	if (!Number.isInteger(amountPhp) || amountPhp < 1) return false
	return retainerPoolRemainingPhp(monthlyAmountPhp, usedPhp) >= amountPhp
}
