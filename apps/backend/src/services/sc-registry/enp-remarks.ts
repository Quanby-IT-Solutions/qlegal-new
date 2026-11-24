import { notarialFeeReasonDisplay } from "@repo/contracts"

/** ENP remarks: the saved quote remark, then any not-completed note. */
export function joinEnpRemarks(
	note: string,
	feePhp: number | null | undefined,
	feeRemarks: string | null | undefined
): string {
	const remark = notarialFeeReasonDisplay(feeRemarks)
	const trimmed = note.trim()
	const hasNote = trimmed.length > 0 && trimmed !== "-"
	if (remark && hasNote) return `${remark}. ${trimmed}`
	if (remark) return remark
	return trimmed || "-"
}
