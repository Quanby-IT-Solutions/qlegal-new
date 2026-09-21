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

/**
 * The session modes a principal may choose when creating a notarization request.
 *
 * Hybrid is implemented end to end and remains a valid `AppointmentSessionMode` the server
 * and ENP may set — it is simply not offered as a client-facing booking choice yet. That is
 * one product decision, so it lives here rather than in each client: re-enabling Hybrid on
 * web and mobile together is adding it to this list, not editing two option tables that can
 * drift apart.
 */
export const PRINCIPAL_SELECTABLE_SESSION_MODES = ["remote", "in_person"] as const

export type PrincipalSelectableSessionMode = (typeof PRINCIPAL_SELECTABLE_SESSION_MODES)[number]

export function isPrincipalSelectableSessionMode(
	mode: AppointmentSessionMode
): mode is PrincipalSelectableSessionMode {
	return (PRINCIPAL_SELECTABLE_SESSION_MODES as readonly string[]).includes(mode)
}

/**
 * Whether this request must carry an explicit client recording preference.
 *
 * Only a video meeting can be recorded, so a non-video request sends `false` rather than
 * omitting the field — an absent preference and a declined one are not the same answer.
 */
export function sessionSupportsClientRecording(mode: AppointmentSessionMode): boolean {
	return sessionUsesVideoMeeting(mode)
}

/** The preference to send for `clientRecordingRequested`, given the chosen mode. */
export function resolveClientRecordingRequested(input: {
	sessionMode: AppointmentSessionMode
	requested: boolean | null | undefined
}): boolean {
	if (!sessionSupportsClientRecording(input.sessionMode)) return false
	return Boolean(input.requested)
}
