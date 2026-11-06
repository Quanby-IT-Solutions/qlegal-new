import { formatConsultationDurationLabel } from "@repo/contracts"

/** Short CTA label: "30 min", "1 hour". */
export function formatExtensionBlockShortLabel(blockMinutes: number): string {
	const mins = Math.max(1, Math.floor(blockMinutes))
	if (mins < 60) return `${mins} min`
	const hours = Math.floor(mins / 60)
	const rem = mins % 60
	if (rem === 0) return hours === 1 ? "1 hour" : `${hours} hours`
	if (hours === 1) return `1 hour ${rem} min`
	return `${hours} hours ${rem} min`
}

export function formatExtensionBlockDurationPhrase(blockMinutes: number): string {
	return formatConsultationDurationLabel(Math.max(1, Math.floor(blockMinutes)))
}

export function formatExtensionFeePhp(php: number): string {
	return `₱${Math.max(0, Math.floor(php)).toLocaleString("en-PH")}`
}

/** Resolve extension unit from payment status with REN defaults. */
export function resolveExtensionDisplayUnit(input: {
	extensionBlockMinutes?: number | null
	extensionFeePerBlockPhp?: number | null
	extensionFeeOwedPhp?: number | null
	durationMinutes?: number | null
	isConsultation?: boolean
}): { blockMinutes: number; feePhp: number; shortLabel: string; durationPhrase: string; feeLabel: string } {
	const blockMinutes =
		typeof input.extensionBlockMinutes === "number" && input.extensionBlockMinutes > 0
			? Math.floor(input.extensionBlockMinutes)
			: input.isConsultation &&
				  typeof input.durationMinutes === "number" &&
				  input.durationMinutes > 0
				? Math.floor(input.durationMinutes)
				: 30
	const feePhp =
		typeof input.extensionFeePerBlockPhp === "number" && input.extensionFeePerBlockPhp >= 0
			? Math.floor(input.extensionFeePerBlockPhp)
			: typeof input.extensionFeeOwedPhp === "number" && input.extensionFeeOwedPhp > 0
				? Math.floor(input.extensionFeeOwedPhp)
				: 50
	return {
		blockMinutes,
		feePhp,
		shortLabel: formatExtensionBlockShortLabel(blockMinutes),
		durationPhrase: formatExtensionBlockDurationPhrase(blockMinutes),
		feeLabel: formatExtensionFeePhp(feePhp),
	}
}
