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
 * Default appearance when the ENP has not set one yet.
 * Hybrid: notary and booking client are in-office; invited guests join on video.
 */
export function defaultSignerAppearance(args: {
	sessionMode: AppointmentSessionMode
	isAppointmentClient: boolean
	isEnp?: boolean
}): SignerAppearanceMode {
	if (args.sessionMode === "in_person") return "in_person"
	if (args.sessionMode === "remote") return "remote"
	if (args.isEnp || args.isAppointmentClient) return "in_person"
	return "remote"
}
