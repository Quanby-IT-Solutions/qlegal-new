import type { Route } from "next"

export interface WhatsNewEntry {
	/** Stable and unique; the seen watermark stores the newest one, so never reuse or rename. */
	id: string
	/** The day the change reached production, as yyyy-MM-dd. */
	date: string
	title: string
	body: string
	/** Where to see the change, if one page shows it best. */
	href?: Route
	linkLabel?: string
}

/**
 * The in-app changelog, newest first — the megaphone in the header reads from here.
 *
 * Add an entry in the same PR as a user-visible change; entries are plain copy for principals
 * and ENPs, not commit messages. The newest entry's id is the unread watermark, so prepend new
 * entries rather than editing old ones in place.
 */
export const WHATS_NEW_ENTRIES: WhatsNewEntry[] = [
	{
		id: "2026-11-03-status-colors",
		date: "2026-11-03",
		title: "One color language for statuses",
		body: "Statuses now read the same everywhere: green means completed, amber means awaiting review, and a session happening right now gets a solid green badge — on your dashboard and the transactions list alike.",
		href: "/dashboard",
		linkLabel: "See your dashboard",
	},
	{
		id: "2026-11-03-consultation-booking",
		date: "2026-11-03",
		title: "Clearer consultation booking",
		body: "The Book a Consultation dialog now says what consultations are: a session with a lawyer or ENP, with documents optional.",
	},
	{
		id: "2026-11-03-newest-first",
		date: "2026-11-03",
		title: "Newest appointments first",
		body: "Your appointments list can now show the most recent sessions at the top, so the booking you just made is the first thing you see.",
		href: "/book-appointments",
		linkLabel: "Open your transactions",
	},
]

export function latestWhatsNewId(): string | null {
	return WHATS_NEW_ENTRIES[0]?.id ?? null
}
