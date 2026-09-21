export type BookAppointmentTab = "uploads" | "find-notary" | "appointments" | "ien-signing"

export function bookAppointmentTabFromParam(value: string | null): BookAppointmentTab {
	if (value === "find-notary") return "find-notary"
	if (value === "appointments") return "appointments"
	if (value === "ien-signing") return "ien-signing"
	return "uploads"
}

/** Principal list/hub href under Book Appointment (replaces standalone `/appointments`). */
export function bookAppointmentHref(tab: BookAppointmentTab = "uploads"): string {
	if (tab === "uploads") return "/book-appointments"
	return `/book-appointments?tab=${tab}`
}
