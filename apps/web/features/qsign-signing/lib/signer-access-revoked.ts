import type { SigningScope } from "@repo/contracts"

/**
 * Losing access to one signing ceremony (QUA-712).
 *
 * The ENP corrected a signer's email, so the account at the old address is no
 * longer this slot's recipient. Two things can tell the open tab: the
 * `session:signer-access-revoked` push, or — if that never arrives — the next
 * ceremony call coming back 401/403 now that QUA-711 revoked server access.
 */

export const SIGNER_ACCESS_WITHDRAWN_MESSAGE =
	"Your access to this signing session was withdrawn in Notario.PH by Qlegal. The notary public corrected the signer's email address, so this session is now assigned to someone else. You are still signed in to your account."

export type SignerAccessRevokedEvent = {
	recipientId: string
	quicksignProjectId: string
	appointmentId: string | null
	accessGeneration: number
}

/**
 * Whether a revoke push is about the ceremony this tab has open.
 *
 * A quicksign tab matches on the project. A meeting tab knows its appointment
 * and document but not the project id, so it matches on the appointment: the
 * event is only ever sent to the account that lost a slot, so an appointment
 * match cannot kick the wrong person out of a ceremony they still own.
 */
export function revokesOpenCeremony(
	scope: SigningScope,
	event: SignerAccessRevokedEvent
): boolean {
	if (scope.kind === "quicksign") {
		return event.quicksignProjectId === scope.quicksignProjectId
	}
	return event.appointmentId !== null && event.appointmentId === scope.appointmentId
}

/**
 * Whether a failed ceremony call means access is gone rather than something
 * transient. 401 and 403 are the codes QUA-711's cleared `user_id` produces;
 * a 409 (closed ceremony) or a network blip must not clear the document.
 */
export function isAccessWithdrawnError(error: unknown): boolean {
	if (!error || typeof error !== "object") return false
	const candidate = error as { code?: unknown; status?: unknown }
	if (candidate.code === "UNAUTHORIZED" || candidate.code === "FORBIDDEN") return true
	return candidate.status === 401 || candidate.status === 403
}
