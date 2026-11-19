/**
 * Client toast when a live meeting transitions to notarization complete.
 * Fires on the incomplete → complete transition only, once per session.
 */

import type { RenNotarizedPdfGateDoc } from "@/features/appointments/lib/ren-end-session-notarized-pdf-gate"
import {
	documentExpectsNotarizedPdf,
	isDocumentSigningCompleteForNotarizedPdf,
} from "@/features/appointments/lib/ren-end-session-notarized-pdf-gate"

export const CLIENT_NOTARIZATION_COMPLETE_TOAST_TITLE = "Notarization complete"

export const CLIENT_NOTARIZATION_COMPLETE_TOAST_ID_PREFIX = "notarization-complete-"

export const CLIENT_NOTARIZATION_COMPLETE_TOAST_STORAGE_PREFIX =
	"qlegal.clientNotarizationCompleteToast:"

export type ClientNotarizationSessionState = "unknown" | "incomplete" | "complete"

export function clientNotarizationCompleteToastCopy(documentCount = 1): {
	title: string
	description: string
	actionLabel: string
} {
	const singular = documentCount === 1
	return {
		title: CLIENT_NOTARIZATION_COMPLETE_TOAST_TITLE,
		description: singular
			? "Your document has been notarized. You can view and download it in this session or from Transactions."
			: "Your documents have been notarized. You can view and download them in this session or from Transactions.",
		actionLabel: "View Transactions",
	}
}

export function clientNotarizationCompleteToastId(appointmentId: string): string {
	return `${CLIENT_NOTARIZATION_COMPLETE_TOAST_ID_PREFIX}${appointmentId}`
}

export function clientNotarizationCompleteStorageKey(appointmentId: string): string {
	return `${CLIENT_NOTARIZATION_COMPLETE_TOAST_STORAGE_PREFIX}${appointmentId}`
}

/** Session is complete only when every instrument is signed and any expected sealed PDF is stored. */
export function clientSessionNotarizationState(
	docs: readonly RenNotarizedPdfGateDoc[]
): ClientNotarizationSessionState {
	if (docs.length === 0) return "unknown"
	if (docs.some(doc => doc.signers == null)) return "unknown"
	const complete = docs.every(doc => {
		if (!isDocumentSigningCompleteForNotarizedPdf(doc.signers)) return false
		if (!documentExpectsNotarizedPdf(doc)) return true
		return doc.signers?.notarizedStoredInDb === true
	})
	return complete ? "complete" : "incomplete"
}

export function shouldNotifyClientNotarizationComplete(input: {
	previous: ClientNotarizationSessionState
	current: ClientNotarizationSessionState
	alreadyNotified: boolean
}): {
	notify: boolean
	nextPrevious: ClientNotarizationSessionState
	markNotified: boolean
} {
	if (input.current === "unknown") {
		return { notify: false, nextPrevious: input.previous, markNotified: false }
	}
	if (input.alreadyNotified) {
		return { notify: false, nextPrevious: input.current, markNotified: false }
	}
	if (input.current === "complete" && input.previous === "unknown") {
		return { notify: false, nextPrevious: "complete", markNotified: true }
	}
	if (input.current === "complete" && input.previous === "incomplete") {
		return { notify: true, nextPrevious: "complete", markNotified: true }
	}
	return { notify: false, nextPrevious: input.current, markNotified: false }
}

export function readClientNotarizationCompleteToastSeen(
	appointmentId: string,
	storage?: Pick<Storage, "getItem"> | null
): boolean {
	const store = storage ?? (typeof window === "undefined" ? null : window.sessionStorage)
	if (!store) return false
	try {
		return store.getItem(clientNotarizationCompleteStorageKey(appointmentId)) === "1"
	} catch {
		return false
	}
}

export function writeClientNotarizationCompleteToastSeen(
	appointmentId: string,
	storage?: Pick<Storage, "setItem"> | null
): void {
	const store = storage ?? (typeof window === "undefined" ? null : window.sessionStorage)
	if (!store) return
	try {
		store.setItem(clientNotarizationCompleteStorageKey(appointmentId), "1")
	} catch {
		// Private mode or quota — in-memory previous-state still prevents repeat toasts this mount.
	}
}
