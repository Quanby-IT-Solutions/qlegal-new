import {
	collectNotarialCredentialIssues,
	type NotarialCredentialField,
	type NotarialCredentialInput,
} from "@repo/contracts"

export type NotarialFormFields = {
	rollNumber: string
	rollDate: string
	npn: string
	commissionExpiry: string
	ptrNumber: string
	ptrLocation: string
	ptrDate: string
	ibpNumber: string
	ibpDate: string
	ibpChapter: string
	mcleStatus: string
	mclePeriod: string
	mcleNumber: string
	mcleDate: string
	officeAddress: string
	/** Where the commission lets this ENP notarize, e.g. "Makati City, Metro Manila". */
	commissionArea: string
	ulasCompliance: string
	ulasNote: string
	ulasDate: string
}

export type NotarialFormField = keyof NotarialFormFields
export type NotarialFormFieldErrors = Partial<Record<NotarialFormField, string>>

export const NOTARIAL_FIELD_DOM_IDS: Record<NotarialFormField, string> = {
	rollNumber: "nc-roll",
	rollDate: "nc-roll-date",
	npn: "nc-npn",
	commissionExpiry: "nc-expiry",
	ptrNumber: "nc-ptr",
	ptrLocation: "nc-ptr-loc",
	ptrDate: "nc-ptr-date",
	ibpNumber: "nc-ibp",
	ibpDate: "nc-ibp-date",
	ibpChapter: "nc-ibp-chapter",
	mcleStatus: "nc-mcle-status",
	mclePeriod: "nc-mcle-period",
	mcleNumber: "nc-mcle",
	mcleDate: "nc-mcle-date",
	officeAddress: "nc-office",
	commissionArea: "nc-commission-area",
	ulasCompliance: "nc-ulas",
	ulasNote: "nc-ulas-note",
	ulasDate: "nc-ulas-date",
}

const API_TO_FORM_FIELD: Partial<Record<NotarialCredentialField, NotarialFormField>> = {
	commissionNumber: "npn",
}

function formToCredentialInput(form: NotarialFormFields): NotarialCredentialInput {
	return {
		rollNumber: form.rollNumber,
		rollDate: form.rollDate,
		commissionNumber: form.npn,
		commissionExpiry: form.commissionExpiry,
		ptrNumber: form.ptrNumber,
		ptrLocation: form.ptrLocation,
		ptrDate: form.ptrDate,
		ibpNumber: form.ibpNumber,
		ibpDate: form.ibpDate,
		ibpChapter: form.ibpChapter,
		mcleStatus: form.mcleStatus,
		mclePeriod: form.mclePeriod,
		mcleNumber: form.mcleStatus === "newly_admitted" ? "" : form.mcleNumber,
		mcleDate: form.mcleDate,
		officeAddress: form.officeAddress,
		commissionArea: form.commissionArea,
		ulasCompliance: form.ulasCompliance,
		ulasNote: form.ulasNote,
		ulasDate: form.ulasDate,
	}
}

/**
 * `requireUlas` is false for consultation-only lawyers — ULAS compliance only gates notarization.
 */
export function getNotarialFormFieldErrors(
	form: NotarialFormFields,
	options: { requireUlas?: boolean } = {}
): NotarialFormFieldErrors {
	const errors: NotarialFormFieldErrors = {}

	for (const issue of collectNotarialCredentialIssues(formToCredentialInput(form))) {
		const formField = (API_TO_FORM_FIELD[issue.field] ?? issue.field) as NotarialFormField
		errors[formField] = issue.message
	}

	if (!form.ibpChapter.trim()) {
		// Every lawyer belongs to a chapter, and the certificate prints it beside the IBP
		// number — a blank one is a gap on a notarized document, not an optional detail.
		errors.ibpChapter ??= "Member of IBP chapter is required (e.g. Albay Chapter)."
	}
	if (form.mcleStatus === "practicing" && !form.mcleNumber.trim()) {
		errors.mcleNumber ??= "MCLE compliance no. is required (e.g. VIII-0012345)."
	}
	if (options.requireUlas && !form.ulasCompliance.trim()) {
		errors.ulasCompliance ??=
			"ULAS compliance is required to notarize. Enter N/A if you have none yet."
	}

	return errors
}

export function getNotarialCredentialsValidationError(form: NotarialFormFields): string | null {
	const errors = getNotarialFormFieldErrors(form)
	const first = Object.values(errors)[0]
	return first ?? null
}
