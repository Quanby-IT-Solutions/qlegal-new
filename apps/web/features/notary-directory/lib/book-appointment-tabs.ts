export type BookAppointmentTab =
	| "uploads"
	| "consultations"
	| "find-lawyer"
	| "find-notary"
	| "appointments"
	| "ien-signing"

export function bookAppointmentTabFromParam(value: string | null): BookAppointmentTab {
	if (value === "consultations") return "consultations"
	if (value === "find-lawyer") return "find-lawyer"
	if (value === "find-notary") return "find-notary"
	if (value === "appointments") return "appointments"
	if (value === "ien-signing") return "ien-signing"
	return "uploads"
}

/**
 * Principal Transactions href for a former tab (replaces standalone `/appointments`).
 *
 * The page is now a service filter with a calendar, list and signing view, but links still
 * name the old tabs. Each lands where that tab's content now lives: the upload lists open
 * in the uploads view, Appointments opens the calendar, Principal signing opens the queue.
 */
export function bookAppointmentHref(tab: BookAppointmentTab = "uploads"): string {
	switch (tab) {
		case "uploads":
			return "/book-appointments?service=notarization&view=uploads"
		case "consultations":
			return "/book-appointments?service=consultation&view=uploads"
		case "find-lawyer":
			return "/book-appointments?tab=find-lawyer"
		case "find-notary":
			return "/book-appointments?tab=find-notary"
		case "appointments":
			return "/book-appointments"
		case "ien-signing":
			return "/book-appointments?view=signing"
	}
}
