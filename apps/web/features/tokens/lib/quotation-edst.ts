import { legacyEdstFeePhp } from "@repo/contracts"

export type QuotationEdstLine = {
	edstCount?: number | null
	edstAmountPhp?: number | string | null
}

/** Stamp-backed fee: new rows use the ENP's amount; absent amount is a legacy fallback. */
export function resolveQuotationEdstPhp(line: QuotationEdstLine): number {
	const count = line.edstCount ?? 0
	const raw = line.edstAmountPhp
	const amount = typeof raw === "number" ? raw : raw?.trim() ? Number(raw) : NaN
	const stored = Number.isFinite(amount) && amount >= 0 ? Math.floor(amount) : null
	return stored ?? (count > 0 ? legacyEdstFeePhp(count) : 0)
}

export function sumQuotedEdstPhp(lines: readonly QuotationEdstLine[]): number {
	return lines.reduce((sum, line) => sum + resolveQuotationEdstPhp(line), 0)
}
