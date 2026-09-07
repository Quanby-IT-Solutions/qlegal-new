import { notarialBookFeePhp } from "@repo/contracts"

/** Treat 0 / negative / missing as unset so `??` defaults are not blocked by a literal 0. */
export function positiveFeePhp(value: number | null | undefined): number | null {
	if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) return null
	return value
}

/**
 * Pull a whole-peso fee from QuickSign / meeting project descriptions.
 * Supports both `Fees: PHP 500` (live meeting) and `fee:500` (pre-signed suffix).
 */
export function parseFeesFromDescription(description: string | null | undefined): number | null {
	if (!description) return null
	const feesPhp = description.match(/Fees:\s*PHP\s*(\d+)/i)
	if (feesPhp?.[1]) {
		const n = Number.parseInt(feesPhp[1], 10)
		return Number.isFinite(n) && n > 0 ? n : null
	}
	const feeColon = description.match(/(?:^|[^\w])fee:\s*(\d+)/i)
	if (feeColon?.[1]) {
		const n = Number.parseInt(feeColon[1], 10)
		return Number.isFinite(n) && n > 0 ? n : null
	}
	return null
}

/**
 * Notarial-book fee: prefer the quoted appointment / review line fee, then project
 * description, then ENP directory default. Never invent a fee when an authoritative
 * quote exists.
 */
export function resolveRegistryFeePhp(args: {
	appointmentDocumentFeePhp?: number | null
	reviewFileFeePhp?: number | null
	appointmentDocumentEdstCount?: number | null
	projectDescription?: string | null
	defaultFeePhp: number
}): number {
	const base =
		positiveFeePhp(args.appointmentDocumentFeePhp) ??
		positiveFeePhp(args.reviewFileFeePhp) ??
		positiveFeePhp(parseFeesFromDescription(args.projectDescription ?? null)) ??
		args.defaultFeePhp
	return notarialBookFeePhp(base, args.appointmentDocumentEdstCount ?? 0)
}

/** True when we have a quote/description fee that should override a stale default (e.g. ₱500). */
export function hasAuthoritativeRegistryFeeSource(args: {
	appointmentDocumentFeePhp?: number | null
	reviewFileFeePhp?: number | null
	projectDescription?: string | null
}): boolean {
	return (
		positiveFeePhp(args.appointmentDocumentFeePhp) !== null ||
		positiveFeePhp(args.reviewFileFeePhp) !== null ||
		positiveFeePhp(parseFeesFromDescription(args.projectDescription ?? null)) !== null
	)
}
