export type SignerPresenceMode = "in_person" | "remote"

export type SignerParticipant = {
	userId: string
	displayName: string
	email: string
	role: "enp" | "client" | "guest_signer"
	/** Prefills Assign Roles from invite-time Witness/Principal selection. */
	intendedSignerRole?: "principal" | "witness"
	/** Hybrid: invite-time venue (office vs video). */
	presenceMode?: SignerPresenceMode
}

export type SignerRole = "principal" | "witness"

export function defaultPresenceForHybridRole(role: SignerRole | "notary"): SignerPresenceMode {
	return role === "witness" ? "remote" : "in_person"
}

export function getFullName(p: Pick<SignerParticipant, "displayName">): string {
	return p.displayName.trim() || "Participant"
}
