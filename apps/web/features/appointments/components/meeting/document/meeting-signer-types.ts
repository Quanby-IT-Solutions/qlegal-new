export type SignerParticipant = {
	userId: string
	displayName: string
	email: string
	role: "enp" | "client" | "guest_signer"
	/** Prefills Assign Roles from invite-time Witness/Principal selection. */
	intendedSignerRole?: "principal" | "witness"
	/** Hybrid sessions: in-person vs remote appearance. */
	appearanceMode?: "in_person" | "remote"
	/** Invited by email but has not joined / has no account yet. */
	pendingJoin?: boolean
}

export type SignerRole = "principal" | "witness"
export type SignerAppearance = "in_person" | "remote"

export function getFullName(p: Pick<SignerParticipant, "displayName">): string {
	return p.displayName.trim() || "Participant"
}
