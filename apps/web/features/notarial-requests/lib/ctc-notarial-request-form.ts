import {
	NOTARIAL_REQUEST_ENF_NAME,
	SubmitCtcNotarialRequestSchema,
	type NotarialCtcRequestLetterFields,
	type NotarialRequestEnpOption,
	type SubmitCtcNotarialRequest,
} from "@repo/contracts"

export type EntryMatchState = "idle" | "checking" | "matched" | "not_matched" | "error"

export type CtcNotarialRequestFormState = {
	dateOfRequest: string
	requestingPartyName: string
	address: string
	email: string
	contactNumber: string
	purpose: string
	attachmentsDescribed: string
	enpUserId: string
	entryNumber: string
	record: {
		dateOfNotarization: string
		documentType: string
		principals: string
		commissionNo: string
	}
	validIdFileObjectId: string | null
	actingOnBehalf: boolean
	authorityFileObjectId: string | null
	notarizedDocumentFileObjectId: string | null
	signature: { imageDataUrl: string; signatureType: "drawn" | "typed" | "uploaded" } | null
}

export function initialCtcNotarialRequestForm(args: {
	dateOfRequest: string
	name?: string | null
	email?: string | null
	address?: string | null
	contactNumber?: string | null
}): CtcNotarialRequestFormState {
	return {
		dateOfRequest: args.dateOfRequest,
		requestingPartyName: args.name?.trim() ?? "",
		address: args.address?.trim() ?? "",
		email: args.email?.trim() ?? "",
		contactNumber: args.contactNumber?.trim() ?? "",
		purpose: "",
		attachmentsDescribed: "",
		enpUserId: "",
		entryNumber: "",
		record: { dateOfNotarization: "", documentType: "", principals: "", commissionNo: "" },
		validIdFileObjectId: null,
		actingOnBehalf: false,
		authorityFileObjectId: null,
		notarizedDocumentFileObjectId: null,
		signature: null,
	}
}

/**
 * Changing the ENP clears what belongs to the old one: uploads go to the chosen ENP, and the
 * entry number is checked against that ENP's book.
 */
export function withEnp(
	form: CtcNotarialRequestFormState,
	enpUserId: string
): CtcNotarialRequestFormState {
	if (form.enpUserId === enpUserId) return form
	return {
		...form,
		enpUserId,
		validIdFileObjectId: null,
		authorityFileObjectId: null,
		notarizedDocumentFileObjectId: null,
	}
}

export function toSubmitCtcNotarialRequest(
	form: CtcNotarialRequestFormState
): SubmitCtcNotarialRequest {
	return {
		enpUserId: form.enpUserId,
		entryNumber: form.entryNumber.trim(),
		letter: {
			dateOfRequest: form.dateOfRequest,
			requestingPartyName: form.requestingPartyName,
			address: form.address,
			email: form.email,
			contactNumber: form.contactNumber,
			purpose: form.purpose,
			attachmentsDescribed: form.attachmentsDescribed,
			record: { ...form.record },
		},
		files: {
			validIdFileObjectId: form.validIdFileObjectId ?? "",
			actingOnBehalf: form.actingOnBehalf,
			authorityFileObjectId: form.actingOnBehalf ? form.authorityFileObjectId : null,
			notarizedDocumentFileObjectId: form.notarizedDocumentFileObjectId,
		},
		signature: form.signature ?? { imageDataUrl: "", signatureType: "drawn" },
	}
}

/** First problem to fix before submit, or null. The entry must have matched. */
export function ctcNotarialRequestFormError(
	form: CtcNotarialRequestFormState,
	match: EntryMatchState
): string | null {
	if (!form.enpUserId) return "Choose the Electronic Notary Public."
	if (!form.entryNumber.trim()) return "Enter the ENB entry number."
	if (match === "checking") return "Checking the ENB entry number…"
	if (match !== "matched") return "The ENB entry number must match the chosen ENP's book."
	if (!form.validIdFileObjectId) return "Attach a valid government-issued ID."
	if (form.actingOnBehalf && !form.authorityFileObjectId) {
		return "Attach your proof of authority (SPA, Secretary's Certificate or Board Resolution)."
	}
	if (!form.signature) return "Add your e-signature."
	const parsed = SubmitCtcNotarialRequestSchema.safeParse(toSubmitCtcNotarialRequest(form))
	if (!parsed.success) return parsed.error.issues[0]?.message ?? "Check the form."
	return null
}

/** The letter as it will be signed (live preview); record lines are only what the client typed. */
export function ctcLetterPreviewFields(
	form: CtcNotarialRequestFormState,
	enp: NotarialRequestEnpOption | null
): Partial<NotarialCtcRequestLetterFields> {
	return {
		dateOfRequest: form.dateOfRequest,
		requestingPartyName: form.requestingPartyName,
		address: form.address,
		email: form.email,
		contactNumber: form.contactNumber,
		purpose: form.purpose,
		attachmentsDescribed: form.attachmentsDescribed,
		enpName: enp?.name ?? "",
		commissionNo: form.record.commissionNo || enp?.commissionNo || "",
		dateOfNotarization: form.record.dateOfNotarization,
		documentType: form.record.documentType,
		principals: form.record.principals,
		enfName: NOTARIAL_REQUEST_ENF_NAME,
		enbEntryNo: form.entryNumber.trim(),
	}
}
