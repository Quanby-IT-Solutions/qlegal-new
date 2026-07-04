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
	mclePeriod: string
	mcleNumber: string
	mcleDate: string
	officeAddress: string
	commissionArea: string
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
	mclePeriod: "nc-mcle-period",
	mcleNumber: "nc-mcle",
	mcleDate: "nc-mcle-date",
	officeAddress: "nc-office",
	commissionArea: "nc-commission",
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
		mclePeriod: form.mclePeriod,
		mcleNumber: form.mcleNumber,
		mcleDate: form.mcleDate,
		officeAddress: form.officeAddress,
		commissionArea: form.commissionArea,
	}
}

export function getNotarialFormFieldErrors(form: NotarialFormFields): NotarialFormFieldErrors {
	const errors: NotarialFormFieldErrors = {}

	for (const issue of collectNotarialCredentialIssues(formToCredentialInput(form))) {
		const formField = (API_TO_FORM_FIELD[issue.field] ?? issue.field) as NotarialFormField
		errors[formField] = issue.message
	}

	return errors
}

export function getNotarialCredentialsValidationError(form: NotarialFormFields): string | null {
	const errors = getNotarialFormFieldErrors(form)
	const first = Object.values(errors)[0]
	return first ?? null
}
