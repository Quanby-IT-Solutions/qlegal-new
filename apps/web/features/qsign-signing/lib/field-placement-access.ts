import type { FieldPlacementStatus } from "@repo/contracts"

/**
 * Where the qsign plot tab goes back to when it cannot just close:
 * - `meeting`: the live meeting (the default, opened from the session).
 * - `appointment`: the ENP's appointment details page, before the session.
 *   Never the meeting page: opening it starts the session.
 * - `secretary`: the secretary's appointment signing page.
 */
export type QsignPlotReturnTo = "meeting" | "appointment" | "secretary"

export function parseQsignPlotReturnTo(value: string | null | undefined): QsignPlotReturnTo {
	return value === "appointment" || value === "secretary" ? value : "meeting"
}

export function qsignPlotReturnHref(meetingId: string, returnTo: QsignPlotReturnTo): string {
	const id = encodeURIComponent(meetingId)
	switch (returnTo) {
		case "appointment":
			return `/appointments/${id}`
		case "secretary":
			return `/secretary/appointments/${id}/signing`
		default:
			return `/appointments/${id}/meeting`
	}
}

/**
 * Signers may open Sign Document only once fields are plotted and, when the
 * secretary placed or changed them, the ENP has confirmed. The server enforces
 * the same rule on every sign call.
 */
export function qsignSigningOpenForSigners(input: {
	plotCompleted: boolean
	confirmationRequired: boolean | undefined
}): boolean {
	return input.plotCompleted && !input.confirmationRequired
}

/** The ENP may still edit fields live, until a signer signs. */
export function canEditQsignFields(
	status: Pick<FieldPlacementStatus, "canPlace" | "locked"> | undefined
): boolean {
	return Boolean(status?.canPlace && !status.locked)
}

/** One line for the document card about the field review, or null when there is nothing to say. */
export function qsignFieldReviewMessage(
	status: Pick<FieldPlacementStatus, "confirmationRequired" | "secretaryEditedBy"> | undefined,
	viewer: "enp" | "secretary" | "signer"
): string | null {
	if (!status?.confirmationRequired) return null
	const who = status.secretaryEditedBy?.name?.trim() || "Your secretary"
	switch (viewer) {
		case "enp":
			return `${who} placed or changed the signature fields. Review them, then Confirm fields so signers can sign.`
		case "secretary":
			return "Waiting for the ENP to confirm the signature fields before signing opens."
		default:
			return "Waiting for the ENP to confirm the signature fields."
	}
}

/**
 * Booking statuses in which the ENP prepares documents from appointment details:
 * set up signing, assign signers, place fields. The backend enforces the same window.
 */
export const QSIGN_ENP_PRE_SESSION_STATUSES = ["pending", "confirmed"] as const

export function showQsignEnpPreSessionPrep(status: string | null | undefined): boolean {
	return (QSIGN_ENP_PRE_SESSION_STATUSES as readonly string[]).includes(status ?? "")
}

export type QsignPreSessionDocumentStage =
	| "needs_setup"
	| "other_provider"
	| "needs_signers"
	| "needs_fields"
	| "needs_confirmation"
	| "locked"
	| "ready"

/** Where one document stands in the ENP's pre-session prep. */
export function qsignPreSessionDocumentStage(input: {
	isQsign: boolean
	hasDoconchainProject: boolean
	signerCount: number
	status: Pick<FieldPlacementStatus, "fieldCount" | "confirmationRequired" | "locked"> | undefined
}): QsignPreSessionDocumentStage {
	if (!input.isQsign) return input.hasDoconchainProject ? "other_provider" : "needs_setup"
	if (input.status?.locked) return "locked"
	if (input.signerCount === 0) return "needs_signers"
	if (input.status?.confirmationRequired) return "needs_confirmation"
	if (!input.status || input.status.fieldCount === 0) return "needs_fields"
	return "ready"
}
