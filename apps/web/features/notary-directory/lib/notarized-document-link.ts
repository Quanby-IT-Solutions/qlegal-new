import { isConsultationOnlyPurpose } from "@/features/profile/lib/account-role-badge"
import { notarizedDocumentHref } from "@/features/signed/lib/notarized-highlight"

import type { ClientTransactionStatus } from "./client-transaction-rows"

export const NOTARIZED_DOCUMENT_LINK_LABEL = "View notarized document"

/** Neutral copy for a sealed file that is missing or whose readiness is still unknown. */
export const NOTARIZED_DOCUMENT_UNAVAILABLE_COPY =
	"Your notarized document isn't available yet. It will appear on your Notarized page once it's ready."

export type NotarizedDocumentLinkState =
	| { kind: "originals" }
	| { kind: "unavailable" }
	| { kind: "ready"; href: string }

/**
 * Completed client notarizations replace the original upload row.
 * Other statuses, consultations, guest invitees, and ENP viewers keep the original file.
 */
export function shouldReplaceOriginalDocumentRows(input: {
	viewerIsClient: boolean
	viewerIsGuestInvitee: boolean
	appointmentPurpose: string | null | undefined
	clientStatus: ClientTransactionStatus
}): boolean {
	if (!input.viewerIsClient) return false
	if (input.viewerIsGuestInvitee) return false
	if (isConsultationOnlyPurpose(input.appointmentPurpose)) return false
	return input.clientStatus === "completed"
}

/**
 * `signedDocuments` stays undefined until `signed.listDocuments` resolves.
 * An empty list, a list without this appointment, or an unresolved query is the same
 * neutral state: no link, and no claim that the notarized file is ready.
 */
export function notarizedDocumentLinkState(input: {
	replaceOriginals: boolean
	appointmentId: string
	signedDocuments: ReadonlyArray<{ appointmentId: string }> | undefined
}): NotarizedDocumentLinkState {
	if (!input.replaceOriginals) return { kind: "originals" }
	if (!input.signedDocuments?.some(document => document.appointmentId === input.appointmentId)) {
		return { kind: "unavailable" }
	}
	return { kind: "ready", href: notarizedDocumentHref(input.appointmentId) }
}
