import {
	notarialAttestationTextFor,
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

export function renLobbyAttestationStorageKey(
	appointmentId: string,
	role: IenAttestationRole
): string {
	return `qlegal:ren-lobby-attest:${appointmentId}:${role}`
}

export function readRenLobbyAttestationAck(storageKey: string): boolean {
	if (typeof sessionStorage === "undefined") return false
	try {
		return sessionStorage.getItem(storageKey) === "1"
	} catch {
		return false
	}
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
}): string {
	const signingMode = args.signingMode ?? "live"
	const text = notarialAttestationTextFor({
		notarizationType: args.notarizationType,
		sessionMode: args.sessionMode,
		role: args.role,
		signingMode,
	})
	if (text) return text
	return (
		notarialAttestationTextFor({
			notarizationType: args.notarizationType,
			sessionMode: args.sessionMode,
			role: args.role,
			signingMode: "live",
		}) ?? ""
	)
}

export function roleNeedsRenAttestation(args: {
	role: IenAttestationRole
	notarizationType: NotarialAttestationActType
}): boolean {
	if (args.role !== "witness") return true
	return witnessAttestationApplies(args.notarizationType)
}
