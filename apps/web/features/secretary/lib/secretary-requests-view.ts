export type SecretaryRequestsView =
	| "needs_quote"
	| "quote_sent"
	| "cancelled"
	| "reassigned"
	| "appointments"
	| "quicksign"
	| "completed"

export type SecretaryAppointmentsWhen = "upcoming" | "in_session" | "past"

export const SECRETARY_REQUEST_VIEWS: Array<{
	id: SecretaryRequestsView
	label: string
}> = [
	{ id: "needs_quote", label: "Needs quote" },
	{ id: "quote_sent", label: "Quote sent" },
	{ id: "cancelled", label: "Cancelled" },
	{ id: "reassigned", label: "Reassigned" },
	{ id: "appointments", label: "Appointments" },
	{ id: "quicksign", label: "IEN session" },
	{ id: "completed", label: "Completed" },
]

export const SECRETARY_CLOSED_UPLOAD_STATUSES = ["rejected", "declined", "cancelled"] as const
export const SECRETARY_ACTIVE_QUICKSIGN_STATUSES = [
	"draft",
	"pending_signatures",
	"partially_signed",
] as const
export const SECRETARY_HISTORY_QUICKSIGN_STATUSES = ["completed", "expired", "cancelled"] as const
export const SECRETARY_COMPLETED_QUICKSIGN_STATUSES = ["completed"] as const
export const SECRETARY_BOOKED_APPOINTMENT_STATUSES = ["confirmed", "in_session"] as const

const APPOINTMENT_STATUS_LABELS: Record<string, string> = {
	pending: "Pending",
	quote_sent: "Quote sent",
	confirmed: "Confirmed",
	in_session: "In session",
	ended: "Ended",
	declined: "Declined",
	cancelled: "Cancelled",
}

export const ENTERPRISE_SECRETARY_REQUEST_VIEWS: ReadonlySet<SecretaryRequestsView> = new Set([
	"needs_quote",
	"quote_sent",
	"appointments",
	"completed",
])

const VIEWS = new Set<SecretaryRequestsView>(SECRETARY_REQUEST_VIEWS.map(view => view.id))

export function secretaryRequestsViewFromSearch(params: {
	get(name: string): string | null
}): SecretaryRequestsView {
	const view = params.get("view")
	if (view && VIEWS.has(view as SecretaryRequestsView)) {
		return view as SecretaryRequestsView
	}

	const tab = params.get("tab")
	if (tab === "appointments") return "appointments"
	if (tab === "quicksign") return "quicksign"

	const filter = params.get("filter")
	if (filter === "quote_sent") return filter
	return "needs_quote"
}

export function secretaryAppointmentsWhenFromParam(
	value: string | null
): SecretaryAppointmentsWhen {
	if (value === "in_session" || value === "past") return value
	return "upcoming"
}

export function secretaryRequestsSearchParams(input: {
	view: SecretaryRequestsView
	appointmentsWhen: SecretaryAppointmentsWhen
}): URLSearchParams {
	const params = new URLSearchParams()
	if (input.view !== "needs_quote") params.set("view", input.view)
	if (input.view === "appointments" && input.appointmentsWhen !== "upcoming") {
		params.set("when", input.appointmentsWhen)
	}
	return params
}

export function secretaryStatusListParam(statuses: readonly string[]): string {
	return statuses.join(",")
}

export function appointmentStatusLabel(status: string): string {
	return APPOINTMENT_STATUS_LABELS[status] ?? status
}

export function isSecretaryUploadsView(
	view: SecretaryRequestsView
): view is "needs_quote" | "quote_sent" {
	return view === "needs_quote" || view === "quote_sent"
}

export function partitionSecretaryAppointments<T extends { status: string; scheduledAt: string }>(
	rows: T[]
): Record<SecretaryAppointmentsWhen, T[]> {
	const upcoming: T[] = []
	const inSession: T[] = []
	const past: T[] = []

	for (const row of rows) {
		if (!(SECRETARY_BOOKED_APPOINTMENT_STATUSES as readonly string[]).includes(row.status)) continue
		if (row.status === "in_session") {
			inSession.push(row)
			continue
		}
		// Confirmed stays in Upcoming even when scheduledAt is "now" (instant quote payment)
		// so secretaries can still open Signers & plot — do not bury ready meetings under Past.
		if (row.status === "confirmed") {
			upcoming.push(row)
			continue
		}
		past.push(row)
	}

	return { upcoming, in_session: inSession, past }
}
