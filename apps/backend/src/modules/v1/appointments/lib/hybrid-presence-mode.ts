export type SignerPresenceMode = "in_person" | "remote"
export type MeetingSignerRole = "notary" | "principal" | "witness"

/** Hybrid appointment = mixed presence on one act. */
export function usesHybridMixedPresence(sessionMode: string | null | undefined): boolean {
	return sessionMode === "hybrid"
}

/** REN + Hybrid take the online-pay / LiveKit meeting quote path (vs pure IEN QuickSign). */
export function usesMeetingQuotePath(sessionMode: string | null | undefined): boolean {
	return sessionMode === "remote" || sessionMode === "hybrid"
}

export function isInPersonParticipant(presenceMode: string | null | undefined): boolean {
	return presenceMode === "in_person"
}

export function isRemoteParticipant(presenceMode: string | null | undefined): boolean {
	return presenceMode === "remote"
}

/**
 * Default venue for a signer when creating MSR / invites.
 * - remote session → all remote
 * - in_person session → all in_person
 * - hybrid → notary/principal in_person; witnesses remote unless invite overrides
 */
export function defaultPresenceModeForSigner(args: {
	sessionMode: string | null | undefined
	signerRole: MeetingSignerRole
	invitePresenceMode?: SignerPresenceMode | null
}): SignerPresenceMode {
	if (args.invitePresenceMode === "in_person" || args.invitePresenceMode === "remote") {
		return args.invitePresenceMode
	}
	if (args.sessionMode === "in_person") return "in_person"
	if (args.sessionMode === "remote") return "remote"
	if (args.sessionMode === "hybrid") {
		return args.signerRole === "witness" ? "remote" : "in_person"
	}
	return "remote"
}

/** IEN sequential invite emails apply to pure IEN QuickSign or hybrid office parties. */
export function allowsIenSequentialInvites(args: {
	sessionMode: string | null | undefined
	kind: string | null | undefined
}): boolean {
	if (args.sessionMode === "in_person" && args.kind === "quicksign") return true
	if (args.sessionMode === "hybrid") return true
	return false
}

/** IEN presence + resolveSignUrl apply for pure IEN QuickSign, or hybrid in_person parties. */
export function allowsIenPresencePath(args: {
	sessionMode: string | null | undefined
	kind: string | null | undefined
	presenceMode?: string | null
}): boolean {
	if (args.sessionMode === "in_person" && args.kind === "quicksign") return true
	if (args.sessionMode === "hybrid" && isInPersonParticipant(args.presenceMode)) return true
	return false
}

/** Sequential IEN-style self-gate (vs mutual proximity) for office parties. */
export function isSequentialIenStyleSession(args: {
	sessionMode: string | null | undefined
	kind: string | null | undefined
}): boolean {
	if (args.sessionMode === "in_person" && args.kind === "quicksign") return true
	if (args.sessionMode === "hybrid") return true
	return false
}
