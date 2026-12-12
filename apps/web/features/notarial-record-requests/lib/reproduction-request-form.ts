import {
	ReproductionLetterInputSchema,
	type NotarialRecordPrefill,
	type NotarialRecordRef,
	type NotarialSignatureInput,
	type ReproductionLetterInput,
	type ReproductionRequestLetterFields,
	type SubmitReproductionRequest,
} from "@repo/contracts"

import type { NotarialSupportingUploads } from "./inspection-request-form"

/**
 * RON-145 — form state for the Request for Reproduction, Copy, and Verification (Template B).
 * Section I (the record) and the THROUGH line are read-only and come from the server prefill.
 */

export type ReproductionRequestFormState = {
	letter: {
		dateOfRequest: string
		requestingPartyName: string
		requestTypes: ReproductionRequestLetterFields["requestTypes"]
		requestTypeOther: string
		purposes: ReproductionRequestLetterFields["purposes"]
		purposeOther: string
		purposeExplanation: string
		supportingDocs: ReproductionRequestLetterFields["supportingDocs"]
		supportingDocsOther: string
		signatory: ReproductionRequestLetterFields["signatory"]
		declarationAccepted: boolean
	}
	uploads: NotarialSupportingUploads
	signature: NotarialSignatureInput | null
}

export function initialReproductionRequestForm(
	prefill: NotarialRecordPrefill,
	dateOfRequest: string
): ReproductionRequestFormState {
	return {
		letter: {
			dateOfRequest,
			requestingPartyName: prefill.requester.fullName,
			requestTypes: [],
			requestTypeOther: "",
			purposes: [],
			purposeOther: "",
			purposeExplanation: "",
			supportingDocs: [],
			supportingDocsOther: "",
			signatory: {
				address: prefill.requester.address,
				email: prefill.requester.email,
				contactNumber: prefill.requester.contactNo,
				relationshipToPrincipal: "Principal",
			},
			declarationAccepted: false,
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

/** Fields for the live Template B preview: the form plus Section I and THROUGH from the prefill. */
export function reproductionPreviewFields(
	form: ReproductionRequestFormState,
	prefill: NotarialRecordPrefill
): ReproductionRequestLetterFields {
	const letter = form.letter
	return {
		dateOfRequest: letter.dateOfRequest,
		requestingPartyName: letter.requestingPartyName,
		requestTypes: letter.requestTypes,
		requestTypeOther: letter.requestTypeOther,
		purposes: letter.purposes,
		purposeOther: letter.purposeOther,
		purposeExplanation: letter.purposeExplanation,
		supportingDocs: letter.supportingDocs,
		supportingDocsOther: letter.supportingDocsOther,
		signatory: letter.signatory,
		throughEmail: prefill.throughEmail,
		record: {
			enpName: prefill.enpName,
			commissionNo: prefill.commissionNo,
			dateOfNotarization: prefill.dateOfNotarization,
			documentTitle: prefill.documentTitle,
			enbEntryNo: prefill.enbEntryNo,
			principals: prefill.principals,
		},
		signedAt: null,
	}
}

/** The first thing still missing, in form order, or null when the request can be sent. */
export function reproductionRequestFormError(form: ReproductionRequestFormState): string | null {
	const parsed = ReproductionLetterInputSchema.safeParse(form.letter)
	if (!parsed.success) return parsed.error.issues[0]?.message ?? "Complete the form"
	if (form.letter.requestTypes.includes("other") && !form.letter.requestTypeOther.trim()) {
		return "Describe the other type of request"
	}
	if (form.letter.purposes.includes("other") && !form.letter.purposeOther.trim()) {
		return "Describe the other purpose"
	}
	if (!form.uploads.validIdFileObjectId) return "Attach a valid government-issued ID."
	if (form.uploads.actingOnBehalf && !form.uploads.authorityFileObjectId) {
		return "Attach the authorization letter or SPA."
	}
	if (!form.signature) return "Draw, type or upload your e-signature"
	return null
}

export function toSubmitReproductionRequest(
	ref: NotarialRecordRef,
	form: ReproductionRequestFormState
): SubmitReproductionRequest {
	if (!form.signature || !form.uploads.validIdFileObjectId) {
		throw new Error("The request is not complete")
	}
	return {
		...ref,
		letter: form.letter as ReproductionLetterInput,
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
