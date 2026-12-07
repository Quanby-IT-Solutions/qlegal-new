import {
	MANUAL_ID_TYPE_LABELS,
	MANUAL_ID_TYPE_OTHER,
	ManualIdTypeOptionEnum,
	type AdminSaveManualIdentityInput,
	type ManualIdTypeOption,
} from "@repo/contracts"

import { ADMIN_MANUAL_IDENTITY_SOURCE } from "@/modules/v1/onboarding/lib/manual-identity-txn"

export function asRecord(value: unknown): Record<string, unknown> {
	return value && typeof value === "object" && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: {}
}

export function str(value: unknown): string | null {
	return typeof value === "string" && value.trim() ? value.trim() : null
}

/** Last four characters only, for the audit trail. */
export function maskIdNumber(idNumber: string): string {
	const compact = idNumber.replace(/\s+/g, "")
	return compact.length <= 4 ? "****" : `****${compact.slice(-4)}`
}

/** The printed ID type: the list label, or the free-text name for `other`. */
export function manualIdTypeLabel(
	input: Pick<AdminSaveManualIdentityInput, "idType" | "idTypeOther">
) {
	return input.idType === MANUAL_ID_TYPE_OTHER ? (input.idTypeOther ?? "").trim() : input.idType
}

/**
 * `ocr_json` in the shape the HyperVerge extractors already read (`mergedFields`), so certificates
 * and the notarial book print ID type, number, date and place of issue from it. No name fields:
 * the legal name on the profile is never overwritten by a manual ID.
 */
export function buildManualIdentityOcrJson(
	input: AdminSaveManualIdentityInput,
	capturedAt: Date
): Record<string, unknown> {
	const label = manualIdTypeLabel(input)
	const mergedFields: Record<string, string> = {
		documentType: label,
		idType: label,
		idNumber: input.idNumber.trim(),
		dateOfIssue: input.dateOfIssue,
		placeOfIssue: input.placeOfIssue.trim(),
	}
	if (input.expiryKind === "dated" && input.validUntil) mergedFields.expiryDate = input.validUntil
	if (input.dateOfBirth) mergedFields.dateOfBirth = input.dateOfBirth
	return {
		capturedAt: capturedAt.toISOString(),
		hvTransactionId: null,
		source: ADMIN_MANUAL_IDENTITY_SOURCE,
		modules: [],
		mergedFields,
		userDetails: null,
	}
}

export function buildManualIdentityRawResponse(
	input: AdminSaveManualIdentityInput,
	actorUserId: string,
	recordedAt: Date
): Record<string, unknown> {
	return {
		source: ADMIN_MANUAL_IDENTITY_SOURCE,
		workflowKind: "onboarding",
		documentType: manualIdTypeLabel(input),
		/** Shown as the reviewer note in the admin identity audit list. */
		reason: input.reason.trim(),
		manualIdentity: {
			idType: input.idType,
			idTypeOther: input.idType === MANUAL_ID_TYPE_OTHER ? (input.idTypeOther ?? "").trim() : null,
			expiryKind: input.expiryKind,
			recordedByUserId: actorUserId,
			recordedAt: recordedAt.toISOString(),
		},
	}
}

/** Profile `government_id_valid_until` uses noon UTC for a calendar date (same as the KYC sync). */
export function validUntilDate(input: AdminSaveManualIdentityInput): Date | null {
	return input.expiryKind === "dated" && input.validUntil
		? new Date(`${input.validUntil}T12:00:00.000Z`)
		: null
}

export function readManualIdTypeOption(
	raw: Record<string, unknown>,
	label: string
): {
	idType: ManualIdTypeOption
	idTypeOther: string | null
} {
	const meta = asRecord(raw.manualIdentity)
	const parsed = ManualIdTypeOptionEnum.safeParse(meta.idType)
	if (parsed.success) {
		return {
			idType: parsed.data,
			idTypeOther: parsed.data === MANUAL_ID_TYPE_OTHER ? (str(meta.idTypeOther) ?? label) : null,
		}
	}
	if ((MANUAL_ID_TYPE_LABELS as readonly string[]).includes(label)) {
		return { idType: label as ManualIdTypeOption, idTypeOther: null }
	}
	return { idType: MANUAL_ID_TYPE_OTHER, idTypeOther: label }
}
