import { formatFeesCharged } from "@repo/contracts"

type RegistryFeeRow = {
	fee: number
	/** Null when the row has no stored quote. Omitted fixtures fall back to `fee`. */
	quotedFeePhp?: number | null
	edstAmountPhp?: number | null
}

function storedFeePhp(act: RegistryFeeRow): number | null {
	return act.quotedFeePhp === undefined ? act.fee : act.quotedFeePhp
}

/** On-screen register and expand panel. Positive fees stay `₱` + locale digits. */
export function formatRegistryScreenFee(act: RegistryFeeRow): string {
	return formatFeesCharged({
		feePhp: storedFeePhp(act),
		edstAmountPhp: act.edstAmountPhp,
		positiveFeeLabel: `₱${act.fee.toLocaleString()}`,
	})
}

/** HTML register and print. Positive fees stay `PHP` + en-PH digits. */
export function formatRegistryBookFee(act: RegistryFeeRow): string {
	return formatFeesCharged({
		feePhp: storedFeePhp(act),
		edstAmountPhp: act.edstAmountPhp,
		positiveFeeLabel: `PHP ${act.fee.toLocaleString("en-PH")}`,
	})
}

/** CSV export. Positive fees stay the raw number. */
export function formatRegistryCsvFee(act: RegistryFeeRow): string {
	return formatFeesCharged({
		feePhp: storedFeePhp(act),
		edstAmountPhp: act.edstAmountPhp,
		positiveFeeLabel: String(act.fee),
	})
}
