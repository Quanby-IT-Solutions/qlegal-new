export type SignerParticipant = {
	userId: string
	displayName: string
	email: string
	role: "enp" | "client" | "guest_signer"
	/**
	 * Role set at document upload or guest invite (Witness/Principal).
	 * Assign Roles should lock to this value — ENP must not re-pick it.
	 */
	intendedSignerRole?: "principal" | "witness"
	/** Hybrid sessions: in-person vs remote appearance. */
	appearanceMode?: "in_person" | "remote"
	/** Invited by email but has not joined / has no account yet. */
	pendingJoin?: boolean
	/** From this document's upload signing details, when loaded for a document. */
	signingStatus?: "pre_signed" | "to_sign"
	signedAt?: string | null
	signedLocation?: string | null
	/** The uploader listed this person as a signer on this document. */
	onUploadList?: boolean
	/** Name and role as typed on the upload. */
	uploadName?: string | null
	uploadRole?: "principal" | "witness"
	/** This document's upload is "Only me". */
	documentOnlyMe?: boolean
	/** Booking client only: they ticked "I'm not a signer" on this document. */
	documentUploaderRequesterOnly?: boolean
}

export type SignerRole = "principal" | "witness"
export type SignerAppearance = "in_person" | "remote"

export function getFullName(p: Pick<SignerParticipant, "displayName">): string {
	return p.displayName.trim() || "Participant"
}
