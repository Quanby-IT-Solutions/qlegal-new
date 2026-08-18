import {
	resolveNotarialAttestationText,
	requiresNotarialAttestation,
	witnessAttestationApplies,
	type Appointment,
	type IenAttestationRole,
	type NotarialAttestationActType,
	type NotarialAttestationSessionMode,
	type NotarialAttestationSigningMode,
} from "@repo/contracts"

export function renSessionAttestationRequired(
	apt: Pick<Appointment, "kind" | "sessionMode">
): boolean {
	if (apt.kind === "commission_hearing") return false
	if (apt.sessionMode === "in_person") return false
	return requiresNotarialAttestation({ kind: apt.kind, sessionMode: apt.sessionMode })
}

/**
 * Lobby ack is session-scoped for principals/witnesses (not role-scoped).
 * Guest invites often use an intended role that differs from the document
 * signer role assigned later in the meeting — role-specific keys caused the
 * in-meeting acknowledgment dialog to reappear after a lobby checkbox.
 */
export function renLobbyAttestationStorageKey(
	appointmentId: string,
	role: IenAttestationRole
): string {
	if (role === "enp") return `qlegal:ren-lobby-attest:${appointmentId}:enp`
	return `qlegal:ren-lobby-attest:${appointmentId}:participant`
}

export function readRenLobbyAttestationAck(storageKey: string): boolean {
	if (typeof sessionStorage === "undefined") return false
	try {
		return sessionStorage.getItem(storageKey) === "1"
	} catch {
		return false
	}
}

/** True when lobby (or a prior meeting prompt) already acknowledged for this role. */
export function hasRenLobbyAttestationAck(
	appointmentId: string,
	role: IenAttestationRole
): boolean {
	if (readRenLobbyAttestationAck(renLobbyAttestationStorageKey(appointmentId, role))) {
		return true
	}
	// Legacy role-specific keys (before participant-scoped lobby ack).
	if (role === "enp") return false
	return (
		readRenLobbyAttestationAck(`qlegal:ren-lobby-attest:${appointmentId}:principal`) ||
		readRenLobbyAttestationAck(`qlegal:ren-lobby-attest:${appointmentId}:witness`)
	)
}

export function writeRenLobbyAttestationAck(storageKey: string, acknowledged: boolean) {
	if (typeof sessionStorage === "undefined") return
	try {
		if (acknowledged) sessionStorage.setItem(storageKey, "1")
		else sessionStorage.removeItem(storageKey)
	} catch {
		/* private mode / quota */
	}
}

export function resolveRenAttestationText(args: {
	notarizationType: NotarialAttestationActType
	sessionMode: NotarialAttestationSessionMode
	role: IenAttestationRole
	signingMode?: NotarialAttestationSigningMode
	appearanceMode?: "in_person" | "remote" | null
	customText?: string | null
}): string {
	const signingMode = args.signingMode ?? "live"
	const text = resolveNotarialAttestationText(
		{
			notarizationType: args.notarizationType,
			sessionMode: args.sessionMode,
			role: args.role,
			signingMode,
			appearanceMode: args.appearanceMode,
		},
		args.customText
	)
	if (text) return text
	return resolveNotarialAttestationText(
		{
			notarizationType: args.notarizationType,
			sessionMode: args.sessionMode,
			role: args.role,
			signingMode: "live",
			appearanceMode: args.appearanceMode,
		},
		args.customText
	)
}

export function roleNeedsRenAttestation(args: {
	role: IenAttestationRole
	notarizationType: NotarialAttestationActType
}): boolean {
	if (args.role !== "witness") return true
	return witnessAttestationApplies(args.notarizationType)
}
