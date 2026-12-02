import {
	InspectionLetterInputSchema,
	type InspectionLetterInput,
	type InspectionRequestLetterFields,
	type NotarialRecordPrefill,
	type NotarialRecordRef,
	type NotarialSignatureInput,
	type SubmitInspectionRequest,
} from "@repo/contracts"

/**
 * RON-144 — form state for the Third-Party Request for Scheduled Inspection (Template A).
 * Section II (the record) is read-only and always comes from the server prefill.
 */

export type NotarialSupportingUploads = {
	validIdFileObjectId: string | null
	actingOnBehalf: boolean
	authorityFileObjectId: string | null
	otherFileObjectId: string | null
}

export type InspectionRequestFormState = {
	letter: {
		dateOfRequest: string
		requester: InspectionRequestLetterFields["requester"]
		nature: InspectionRequestLetterFields["nature"]
		appointment: InspectionRequestLetterFields["appointment"]
		purposes: InspectionRequestLetterFields["purposes"]
		purposeOther: string
		purposeExplanation: string
		supportingDocs: InspectionRequestLetterFields["supportingDocs"]
		supportingDocsOther: string
		declarationAccepted: boolean
		undertakingAccepted: boolean
	}
	uploads: NotarialSupportingUploads
	signature: NotarialSignatureInput | null
}

export function initialInspectionRequestForm(
	prefill: NotarialRecordPrefill,
	dateOfRequest: string
): InspectionRequestFormState {
	return {
		letter: {
			dateOfRequest,
			requester: {
				fullName: prefill.requester.fullName,
				position: "",
				company: "",
				address: prefill.requester.address,
				email: prefill.requester.email,
				contactNo: prefill.requester.contactNo,
				governmentIdType: "",
				governmentIdNo: "",
				relationshipToPrincipal: "Principal",
			},
			nature: [],
			appointment: {
				arrangement: null,
				preferredDateTime: "",
				alternativeDateTime: "",
				preferredLocation: "",
				communication: [],
				communicationOther: "",
			},
			purposes: [],
			purposeOther: "",
			purposeExplanation: "",
			supportingDocs: [],
			supportingDocsOther: "",
			declarationAccepted: false,
			undertakingAccepted: false,
		},
		uploads: {
			validIdFileObjectId: null,
			actingOnBehalf: false,
			authorityFileObjectId: null,
			otherFileObjectId: null,
		},
		signature: null,
	}
}

/** Fields for the live Template A preview: the form plus the record section from the prefill. */
export function inspectionPreviewFields(
	form: InspectionRequestFormState,
	prefill: NotarialRecordPrefill
): InspectionRequestLetterFields {
	return {
		dateOfRequest: form.letter.dateOfRequest,
		enpName: prefill.enpName,
		enpAddress: prefill.enpAddress,
		requester: form.letter.requester,
		record: {
			enpName: prefill.enpName,
			commissionNo: prefill.commissionNo,
			enfName: prefill.enfName,
			dateOfNotarization: prefill.dateOfNotarization,
			documentType: prefill.documentType,
			documentTitle: prefill.documentTitle,
			principals: prefill.principals,
			witnesses: prefill.witnesses,
			enbEntryNo: prefill.enbEntryNo,
			mode: prefill.mode,
		},
		nature: form.letter.nature,
		appointment: form.letter.appointment,
		purposes: form.letter.purposes,
		purposeOther: form.letter.purposeOther,
		purposeExplanation: form.letter.purposeExplanation,
		supportingDocs: form.letter.supportingDocs,
		supportingDocsOther: form.letter.supportingDocsOther,
		signedAt: null,
	}
}

/** The first thing still missing, in form order, or null when the request can be sent. */
export function inspectionRequestFormError(form: InspectionRequestFormState): string | null {
	const parsed = InspectionLetterInputSchema.safeParse(form.letter)
	if (!parsed.success) return parsed.error.issues[0]?.message ?? "Complete the form"
	if (form.letter.purposes.includes("other") && !form.letter.purposeOther.trim()) {
		return "Describe the other purpose"
	}
	if (!form.uploads.validIdFileObjectId) return "Attach a valid government-issued ID."
	if (form.uploads.actingOnBehalf && !form.uploads.authorityFileObjectId) {
		return "Attach proof of authority (authorization letter or SPA)."
	}
	if (!form.signature) return "Draw, type or upload your e-signature"
	return null
}

export function toSubmitInspectionRequest(
	ref: NotarialRecordRef,
	form: InspectionRequestFormState
): SubmitInspectionRequest {
	if (!form.signature || !form.uploads.validIdFileObjectId) {
		throw new Error("The request is not complete")
	}
	return {
		...ref,
		letter: form.letter as InspectionLetterInput,
		supportingFiles: {
			validIdFileObjectId: form.uploads.validIdFileObjectId,
			actingOnBehalf: form.uploads.actingOnBehalf,
			authorityFileObjectId: form.uploads.actingOnBehalf
				? form.uploads.authorityFileObjectId
				: null,
			otherFileObjectIds: form.uploads.otherFileObjectId ? [form.uploads.otherFileObjectId] : [],
		},
		signature: form.signature,
	}
}
