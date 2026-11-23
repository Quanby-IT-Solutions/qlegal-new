import {
	CTC_AUTHORITY_REQUIRED_MESSAGE,
	CTC_VALID_ID_REQUIRED_MESSAGE,
	type CtcRecordPrefill,
	type SubmitCtcRequest,
} from "@repo/contracts"

import type {
	CopyRequestSignature,
	CopyRequestVerificationData,
} from "@/features/legal-templates/types"

/**
 * RON-127 — the Copy Request form a principal completes on a notarized record. The e-signature is
 * the last step; Submit stays blocked until every field, the required supporting files and the
 * signature are in place. The backend applies the same rules.
 */

export type CtcSupportingUploads = {
	validIdFileObjectId: string | null
	actingOnBehalf: boolean
	authorityFileObjectId: string | null
	principalCopyFileObjectId: string | null
}

export type CtcRequestFormState = {
	letter: CopyRequestVerificationData
	uploads: CtcSupportingUploads
}

export const EMPTY_CTC_SUPPORTING_UPLOADS: CtcSupportingUploads = {
	validIdFileObjectId: null,
	actingOnBehalf: false,
	authorityFileObjectId: null,
	principalCopyFileObjectId: null,
}

/** Form seeded from the record (locked fields) and the principal's profile (editable). */
export function initialCtcRequestForm(
	prefill: CtcRecordPrefill,
	dateOfRequest: string
): CtcRequestFormState {
	return {
		letter: {
			dateOfRequest,
			requestingPartyName: prefill.requestingPartyName,
			enpName: prefill.enpName,
			dateOfNotarization: prefill.dateOfNotarization,
			commissionNo: prefill.commissionNo,
			documentType: prefill.documentType,
			principals: prefill.principals,
			enfName: prefill.enfName,
			enbDocEntryNo: prefill.enbDocEntryNo,
			purpose: "",
			attachments: "",
			address: prefill.address,
			email: prefill.email,
			contactNumber: prefill.contactNumber,
			signature: null,
		},
		uploads: { ...EMPTY_CTC_SUPPORTING_UPLOADS },
	}
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** The first thing still missing, in form order (signature last), or null when ready to submit. */
export function ctcRequestFormError(state: CtcRequestFormState): string | null {
	const { letter, uploads } = state
	if (!letter.dateOfRequest.trim()) return "Enter the date of request."
	if (!letter.requestingPartyName.trim()) return "Enter the requesting party."
	if (!letter.purpose.trim()) return "State the purpose of the request."
	if (!letter.attachments.trim()) return "Describe the attachments."
	if (!letter.address.trim()) return "Enter your address."
	if (!EMAIL_RE.test(letter.email.trim())) return "Enter a valid email address."
	if (!letter.contactNumber.trim()) return "Enter your contact number."
	if (!uploads.validIdFileObjectId) return CTC_VALID_ID_REQUIRED_MESSAGE
	if (uploads.actingOnBehalf && !uploads.authorityFileObjectId) {
		return CTC_AUTHORITY_REQUIRED_MESSAGE
	}
	if (!isAcceptedSignature(letter.signature)) return "E-sign the letter to finish."
	return null
}

function isAcceptedSignature(
	signature: CopyRequestSignature | null | undefined
): signature is CopyRequestSignature & { signatureType: "drawn" | "typed" | "uploaded" } {
	return Boolean(signature?.imageDataUrl) && signature?.signatureType !== "default"
}

/** Contract payload; call only after `ctcRequestFormError` returns null. */
export function toSubmitCtcRequest(
	ref: { appointmentId: string; documentFileId: string },
	state: CtcRequestFormState
): SubmitCtcRequest {
	const { letter, uploads } = state
	const signature = letter.signature
	if (!isAcceptedSignature(signature) || !uploads.validIdFileObjectId) {
		throw new Error("The Copy Request form is not complete")
	}
	return {
		appointmentId: ref.appointmentId,
		documentFileId: ref.documentFileId,
		letter: {
			dateOfRequest: letter.dateOfRequest.trim(),
			requestingPartyName: letter.requestingPartyName.trim(),
			enpName: letter.enpName,
			dateOfNotarization: letter.dateOfNotarization,
			commissionNo: letter.commissionNo,
			documentType: letter.documentType,
			principals: letter.principals,
			enfName: letter.enfName,
			enbDocEntryNo: letter.enbDocEntryNo,
			purpose: letter.purpose.trim(),
			attachments: letter.attachments.trim(),
			address: letter.address.trim(),
			email: letter.email.trim(),
			contactNumber: letter.contactNumber.trim(),
			signature: { imageDataUrl: signature.imageDataUrl, signatureType: signature.signatureType },
		},
		supportingFiles: {
			validIdFileObjectId: uploads.validIdFileObjectId,
			actingOnBehalf: uploads.actingOnBehalf,
			authorityFileObjectId: uploads.actingOnBehalf ? uploads.authorityFileObjectId : null,
			principalCopyFileObjectId: uploads.principalCopyFileObjectId,
		},
	}
}
