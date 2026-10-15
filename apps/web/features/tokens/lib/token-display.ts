import { TOKEN_PHP_PER_TOKEN } from "@repo/contracts"

/** Tokens required to cover a PHP quote total (round up). */
export function tokensRequiredFromPhp(amountPhp: number): number {
	if (!Number.isFinite(amountPhp) || amountPhp <= 0) return 0
	return Math.ceil(amountPhp / TOKEN_PHP_PER_TOKEN)
}

/** Tokens credited from a PHP cancel refund (round down). */
export function tokensCreditedFromPhp(amountPhp: number): number {
	if (!Number.isFinite(amountPhp) || amountPhp <= 0) return 0
	return Math.floor(amountPhp / TOKEN_PHP_PER_TOKEN)
}

export const QREDIT_SINGULAR = "Qredit"
export const QREDITS_PLURAL = "Qredits"

export function formatTokenCount(n: number): string {
	return n.toLocaleString("en-PH")
}

export function qreditWord(count: number): typeof QREDIT_SINGULAR | typeof QREDITS_PLURAL {
	return count === 1 ? QREDIT_SINGULAR : QREDITS_PLURAL
}

export function formatQreditsLabel(n: number): string {
	const rounded = Math.round(n * 10) / 10
	const display = Number.isInteger(rounded)
		? formatTokenCount(rounded)
		: rounded.toLocaleString("en-PH", {
				minimumFractionDigits: 1,
				maximumFractionDigits: 1,
			})
	return `${display} ${qreditWord(n)}`
}

export function sessionQreditShortfall(
	preview: { totalTokens: number; availableTokens: number } | undefined
): number {
	if (!preview) return 0
	return preview.totalTokens > preview.availableTokens
		? preview.totalTokens - preview.availableTokens
		: 0
}

/** Postpaid ENPs are never short: the shortfall is billed on their next statement. */
export function hasInsufficientSessionQredits(
	preview:
		| { totalTokens: number; availableTokens: number; postpaidActive?: boolean }
		| undefined
): boolean {
	if (preview?.postpaidActive) return false
	return sessionQreditShortfall(preview) > 0
}

/** @deprecated Prefer {@link formatQreditsLabel}. */
export function formatTokensLabel(n: number): string {
	return formatQreditsLabel(n)
}
