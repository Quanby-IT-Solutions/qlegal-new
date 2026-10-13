export type BookAppointmentTab =
	| "uploads"
	| "consultations"
	| "find-notary"
	| "appointments"
	| "ien-signing"

export function bookAppointmentTabFromParam(value: string | null): BookAppointmentTab {
	if (value === "consultations") return "consultations"
	if (value === "find-notary") return "find-notary"
	if (value === "appointments") return "appointments"
	if (value === "ien-signing") return "ien-signing"
	return "uploads"
}

/**
 * Principal list/hub href under Book Appointment (replaces standalone `/appointments`).
 *
 * `uploads` stays the default and keeps its bare URL: it is the notarization tab, and the
 * dozen links that already point at it mean notarization.
 */
export function bookAppointmentHref(tab: BookAppointmentTab = "uploads"): string {
	if (tab === "uploads") return "/book-appointments"
	return `/book-appointments?tab=${tab}`
}
