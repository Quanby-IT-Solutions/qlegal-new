import type { Appointment } from "@repo/contracts"

import { enbSignActionLabel, NOTARIZATION_TYPE_LABELS } from "@/features/appointments/lib/labels"

export function enbActShortName(
	notarizationType: Appointment["notarizationType"] = "acknowledgment"
): string {
	return NOTARIZATION_TYPE_LABELS[notarizationType]
}

/** Client banner when a pad signature on the notarial book is still required. */
export function clientPendingEnbBannerCopy(input: {
	notarizationType: Appointment["notarizationType"]
}): { title: string; body: string; actionLabel: string } {
	const act = enbActShortName(input.notarizationType)
	const actionLabel = enbSignActionLabel(input.notarizationType)
	return {
		title: `${act} signature required`,
		body: `Sign the ${act} (notarial book entry) before this session can be completed. Use ${actionLabel} now.`,
		actionLabel,
	}
}

/** ENP banner / toast when End session is blocked on a pending client book signature. */
export function enpWaitingForClientEnbMessage(input: {
	notarizationType: Appointment["notarizationType"]
}): string {
	const act = enbActShortName(input.notarizationType)
	return `Cannot end session. Waiting for the Client to sign the ${act}.`
}

export function clientEnbSignedConfirmation(input: {
	notarizationType: Appointment["notarizationType"]
	remainingPendingCount: number
}): string {
	const act = enbActShortName(input.notarizationType)
	if (input.remainingPendingCount > 0) {
		return `${act} entry signed. Please sign the remaining notarial book ${
			input.remainingPendingCount === 1 ? "entry" : "entries"
		}.`
	}
	return `${act} signed. The notary can finish and end the session once everything else is complete.`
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
