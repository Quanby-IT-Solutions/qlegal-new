export type AppointmentSessionMode = "remote" | "in_person" | "hybrid"

/** How a principal or witness appears in a hybrid session. */
export type SignerAppearanceMode = "in_person" | "remote"

/** Remote and hybrid sessions use a LiveKit meeting; in-person IEN does not. */
export function sessionUsesVideoMeeting(mode: AppointmentSessionMode): boolean {
	return mode === "remote" || mode === "hybrid"
}

export function sessionIsInPersonOnly(mode: AppointmentSessionMode): boolean {
	return mode === "in_person"
}

/**
 * Whether this signer joins LiveKit. Hybrid in-person parties use IEN signing
 * instead of the video room; remote hybrid and full REN join the meeting.
 */
export function signerUsesVideoMeeting(
	sessionMode: AppointmentSessionMode,
	appearanceMode?: SignerAppearanceMode | null
): boolean {
	if (!sessionUsesVideoMeeting(sessionMode)) return false
	if (sessionMode === "hybrid" && appearanceMode === "in_person") return false
	return true
}

/** IEN signing path (ien-sign + presence): pure IEN, or hybrid with in-person appearance. */
export function signerUsesIenSigningPath(
	sessionMode: AppointmentSessionMode,
	appearanceMode?: SignerAppearanceMode | null
): boolean {
	if (sessionMode === "in_person") return true
	return sessionMode === "hybrid" && appearanceMode === "in_person"
}

/**
 * Whether the IEN presence gate must enforce GPS proximity to the ENP / session anchor.
 * Remote hybrid appearance (and any non–IEN-path signer) must not be blocked by distance.
 */
export function shouldEnforceIenProximityGate(
	sessionMode: AppointmentSessionMode,
	appearanceMode?: SignerAppearanceMode | null
): boolean {
	if (appearanceMode === "remote") return false
	return signerUsesIenSigningPath(sessionMode, appearanceMode)
}

/**
 * Whether in-person (IEN) signing — attestation, presence gate, `/ien-sign` — applies to this
 * appointment: pure IEN QuickSign, or any hybrid notarization (booked uploads stay `standard`).
 */
export function appointmentSupportsIenSigning(apt: {
	kind: "standard" | "quicksign" | "commission_hearing"
	sessionMode: AppointmentSessionMode
}): boolean {
	if (apt.sessionMode === "in_person") return apt.kind === "quicksign"
	return apt.sessionMode === "hybrid" && apt.kind !== "commission_hearing"
}

/**
 * Persist only for hybrid sessions. Non-hybrid bookings store null.
 * When hybrid and the uploader did not choose, default the booking principal to in-person.
 */
export function resolveClientAppearanceModeForSession(args: {
	sessionMode: AppointmentSessionMode
	preferred?: SignerAppearanceMode | null
}): SignerAppearanceMode | null {
	if (args.sessionMode !== "hybrid") return null
	if (args.preferred === "remote" || args.preferred === "in_person") return args.preferred
	return "in_person"
}

/**
 * The ENP's effective hybrid appearance: their own choice, except video is required
 * as soon as any principal or witness appears remotely.
 */
export function resolveEnpAppearance(args: {
	enpChoice?: SignerAppearanceMode | null
	signerAppearances: Array<SignerAppearanceMode | null | undefined>
}): { appearanceMode: SignerAppearanceMode; forcedRemote: boolean } {
	const anyRemoteSigner = args.signerAppearances.some(mode => mode === "remote")
	if (anyRemoteSigner) {
		return { appearanceMode: "remote", forcedRemote: args.enpChoice !== "remote" }
	}
	return { appearanceMode: args.enpChoice ?? "in_person", forcedRemote: false }
}

/**
 * Default appearance when the ENP has not set one yet.
 * Hybrid: notary in-office; booking client uses their upload preference (default in-office);
 * invited guests join on video.
 */
export function defaultSignerAppearance(args: {
	sessionMode: AppointmentSessionMode
	isAppointmentClient: boolean
	isEnp?: boolean
	/** Hybrid only: booking principal preference from upload / booking. */
	clientPreferredAppearance?: SignerAppearanceMode | null
}): SignerAppearanceMode {
	if (args.sessionMode === "in_person") return "in_person"
	if (args.sessionMode === "remote") return "remote"
	if (args.isEnp) return "in_person"
	if (args.isAppointmentClient) {
		return resolveClientAppearanceModeForSession({
			sessionMode: "hybrid",
			preferred: args.clientPreferredAppearance,
		})!
	}
	return "remote"
}
