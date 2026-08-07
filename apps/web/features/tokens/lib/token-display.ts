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

export function formatTokenCount(n: number): string {
	return n.toLocaleString("en-PH")
}

export function formatTokensLabel(n: number): string {
	return `${formatTokenCount(n)} token${n === 1 ? "" : "s"}`
}
