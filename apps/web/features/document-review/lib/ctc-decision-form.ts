import {
	CTC_LIST_ITEM_MAX,
	CTC_LIST_MAX_ITEMS,
	normalizeEdstAtcCode,
	parseEdstAmountPhp,
	type ApproveCtcReview,
	type CtcCommissionVerification,
	type CtcDenialReason,
	type CtcRecordForRelease,
	type CtcRecordVerification,
	type DenyCtcReview,
} from "@repo/contracts"

/**
 * RON-125 — the ENP's Approve and Deny forms. The same rules run on the backend
 * (`ApproveCtcReviewSchema`, `DenyCtcReviewSchema`); these only block the button early.
 */

export type ApproveCtcFormState = {
	commissionVerification: CtcCommissionVerification[]
	commissionValidFrom: string
	commissionValidTo: string
	recordVerification: CtcRecordVerification[]
	recordsApproved: CtcRecordForRelease[]
	recordsApprovedOther: string
	additionalAttachments: string
}

export type DenyCtcFormState = {
	reasons: CtcDenialReason[]
	otherReason: string
	explanation: string
	additionalRequirements: string
}

export const EMPTY_APPROVE_CTC_FORM: ApproveCtcFormState = {
	commissionVerification: [],
	commissionValidFrom: "",
	commissionValidTo: "",
	recordVerification: [],
	recordsApproved: [],
	recordsApprovedOther: "",
	additionalAttachments: "",
}

export const EMPTY_DENY_CTC_FORM: DenyCtcFormState = {
	reasons: [],
	otherReason: "",
	explanation: "",
	additionalRequirements: "",
}

export function toggleValue<T>(values: readonly T[], value: T, on: boolean): T[] {
	if (on) return values.includes(value) ? [...values] : [...values, value]
	return values.filter(v => v !== value)
}

/** One list item per non-empty line (numbered on the letter). */
export function linesToList(text: string): string[] {
	return text
		.split(/\r?\n/)
		.map(line => line.trim())
		.filter(Boolean)
}

function listError(text: string, what: string): string | null {
	const items = linesToList(text)
	if (items.length > CTC_LIST_MAX_ITEMS) return `List at most ${CTC_LIST_MAX_ITEMS} ${what}.`
	if (items.some(item => item.length > CTC_LIST_ITEM_MAX)) {
		return `Keep each of the ${what} under ${CTC_LIST_ITEM_MAX} characters.`
	}
	return null
}

export function approveCtcFormError(state: ApproveCtcFormState): string | null {
	if (state.commissionVerification.length === 0) {
		return "Tick at least one commission verification result."
	}
	if (
		state.commissionValidFrom &&
		state.commissionValidTo &&
		state.commissionValidFrom > state.commissionValidTo
	) {
		return "The commission validity period ends before it starts."
	}
	if (state.recordVerification.length === 0) return "Tick at least one record verification result."
	if (state.recordsApproved.length === 0) return "Pick the records approved for release."
	if (state.recordsApproved.includes("other") && !state.recordsApprovedOther.trim()) {
		return "Specify the other record approved for release."
	}
	return listError(state.additionalAttachments, "attachments")
}

export function denyCtcFormError(state: DenyCtcFormState): string | null {
	if (state.reasons.length === 0) return "Pick at least one reason."
	if (state.reasons.includes("other") && !state.otherReason.trim())
		return "Specify the other reason."
	if (!state.explanation.trim()) return "Explain the decision."
	return listError(state.additionalRequirements, "requirements")
}

export function toApproveCtcInput(id: string, state: ApproveCtcFormState): ApproveCtcReview {
	return {
		id,
		commissionVerification: state.commissionVerification,
		commissionValidFrom: state.commissionValidFrom || null,
		commissionValidTo: state.commissionValidTo || null,
		recordVerification: state.recordVerification,
		recordsApproved: state.recordsApproved,
		recordsApprovedOther: state.recordsApproved.includes("other")
			? state.recordsApprovedOther.trim()
			: null,
		additionalAttachments: linesToList(state.additionalAttachments),
	}
}

export function toDenyCtcInput(id: string, state: DenyCtcFormState): DenyCtcReview {
	return {
		id,
		reasons: state.reasons,
		otherReason: state.reasons.includes("other") ? state.otherReason.trim() : undefined,
		explanation: state.explanation.trim(),
		additionalRequirements: linesToList(state.additionalRequirements),
	}
}

/**
 * RON-223: a CTC is not exempt from eDST. At least one stamp, a per-stamp amount above ₱0 and
 * an ATC code are required — there is no default amount; the ENP always enters it.
 */
export function ctcEdstError(
	count: number,
	stamp: { amountPhp: string; atcCode: string } | undefined
): string | null {
	if (!Number.isFinite(count) || count < 1) return "Attach at least 1 eDST stamp."
	if (parseEdstAmountPhp(stamp?.amountPhp ?? "") < 1) return "Enter the eDST amount per stamp."
	if (!normalizeEdstAtcCode(stamp?.atcCode ?? "")) return "Enter the eDST ATC code."
	return null
}

/** RON-126: the CTC fee is a whole peso amount above ₱0 (₱0 / waived are not allowed). */
export function ctcFeeError(text: string): string | null {
	if (!text.trim()) return "Enter the fee."
	const fee = Number(text)
	if (!Number.isInteger(fee) || fee < 1) {
		return "Certified True Copy fees must be a whole peso amount above ₱0."
	}
	return null
}
