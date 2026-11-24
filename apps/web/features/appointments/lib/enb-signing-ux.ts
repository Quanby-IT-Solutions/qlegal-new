import type { Appointment } from "@repo/contracts"

import { ENB_SIGN_ACTION_LABEL, NOTARIZATION_TYPE_LABELS } from "@/features/appointments/lib/labels"

export function enbActShortName(
	notarizationType: Appointment["notarizationType"] = "acknowledgment"
): string {
	return NOTARIZATION_TYPE_LABELS[notarizationType]
}

export const ENB_SIGN_ERROR_TOAST = "We couldn't save your ENB signature. Please try again."

function forDocumentSuffix(documentTitle?: string | null): string {
	const title = documentTitle?.trim()
	return title ? ` for ${title}` : ""
}

/** Client banner when a pad signature on the notarial book is still required. */
export function clientPendingEnbBannerCopy(input: {
	notarizationType: Appointment["notarizationType"]
	documentTitle?: string | null
}): { title: string; body: string; actionLabel: string; requestToast: string } {
	const forDocument = forDocumentSuffix(input.documentTitle)
	return {
		title: "ENB signature required",
		body: `Please sign your ENB entry${forDocument} before this session can be completed. Use ${ENB_SIGN_ACTION_LABEL} now.`,
		actionLabel: ENB_SIGN_ACTION_LABEL,
		requestToast: `Please sign your ENB entry${forDocument}.`,
	}
}

/** ENP banner / toast when End session is blocked on a pending client book signature. */
export function enpWaitingForClientEnbMessage(_input: {
	notarizationType: Appointment["notarizationType"]
}): string {
	return "Cannot end session. Waiting for the client to sign their ENB entry."
}

export function clientEnbSignedConfirmation(input: {
	notarizationType: Appointment["notarizationType"]
	remainingPendingCount: number
	documentTitle?: string | null
}): string {
	const signed = `Your ENB entry${forDocumentSuffix(input.documentTitle)} has been signed.`
	if (input.remainingPendingCount > 0) {
		return `${signed} Please sign the remaining ENB ${
			input.remainingPendingCount === 1 ? "entry" : "entries"
		}.`
	}
	return signed
}

export function shouldPromptClientForPendingEnb(input: {
	isConsultation: boolean
	pendingForMe: number
	enbSigningStatus: string
	/**
	 * Live DocOnChain / DocuSign records the notarial book from the document signature.
	 * Pad prompts (modal / banner) are only for pre-signed documents.
	 * Omit to keep legacy behavior; pass false to suppress for pure live sessions.
	 */
	hasPreSignedDocuments?: boolean
}): boolean {
	if (input.isConsultation) return false
	if (input.pendingForMe <= 0) return false
	if (input.hasPreSignedDocuments === false) return false
	return input.enbSigningStatus !== "not_started"
}

/** Copy for the leave-meeting gate when a pre-signed ENB signature is still pending. */
export const CLIENT_LEAVE_PENDING_ENB_COPY = {
	title: "Notarial book still needs your signature",
	description:
		"This session has a pre-signed document. Sign the Electronic Notarial Book (ENB) before leaving the meeting.",
	cancelLabel: "Cancel",
	signLabel: "Sign ENB",
} as const

/**
 * Pre-signed sessions require the client/principal to sign the notarial book.
 * Intercept Leave meeting so they see Cancel / Sign ENB before exiting.
 */
export function shouldPromptClientLeaveForPendingEnb(input: {
	isConsultation: boolean
	pendingForMe: number
	enbSigningStatus: string
	hasPreSignedDocuments: boolean
}): boolean {
	if (!input.hasPreSignedDocuments) return false
	return shouldPromptClientForPendingEnb({
		isConsultation: input.isConsultation,
		pendingForMe: input.pendingForMe,
		enbSigningStatus: input.enbSigningStatus,
	})
}

export function shouldShowEnpWaitingForClientEnb(input: {
	isEnp: boolean
	isConsultation: boolean
	endSessionBlockedByEnb: boolean
	waitingForSealedPdfPublish: boolean
	enbSigningStatus: string
	pendingCount: number
	/** Live-only meetings auto-record ENB — do not show "waiting for client pad". */
	hasPreSignedDocuments?: boolean
}): boolean {
	if (!input.isEnp || input.isConsultation) return false
	if (!input.endSessionBlockedByEnb || input.waitingForSealedPdfPublish) return false
	if (input.hasPreSignedDocuments === false) return false
	return input.enbSigningStatus === "active" && input.pendingCount > 0
}
