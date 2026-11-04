import type { Route } from "next"

export interface WhatsNewEntry {
	/** Stable and unique; the seen watermark stores the newest one, so never reuse or rename. */
	id: string
	/** The day the change reached production, as yyyy-MM-dd. Entries sharing a date render as one release. */
	date: string
	title: string
	body: string
	/** Where to see the change, if one page shows it best. */
	href?: Route
	linkLabel?: string
}

export interface WhatsNewRelease {
	date: string
	entries: WhatsNewEntry[]
}

/**
 * The in-app changelog, newest first — the megaphone in the header reads from here.
 *
 * The bar for an entry: a user might *notice the change and wonder*, or would otherwise miss a
 * new capability. Copy fixes, bug fixes restoring intended behavior, and internal work stay
 * out — a changelog that logs every tweak trains users to ignore the dot. Entries are plain
 * copy for principals and ENPs, not commit messages.
 *
 * Add an entry in the same PR as the change it describes. The newest entry's id is the unread
 * watermark, so prepend new entries rather than editing old ones in place. The date doubles as
 * the release label in the menu — ship-day, not commit-day.
 */
export const WHATS_NEW_ENTRIES: WhatsNewEntry[] = [
	{
		id: "2026-11-04-signature-witnessing",
		date: "2026-11-04",
		title: "Signature witnessing, everywhere",
		body: "Every e-notary now offers signature witnessing, so you can pick it when booking an appointment — no more hunting the directory for one who lists it.",
		href: "/book-appointments",
		linkLabel: "Book an appointment",
	},
	{
		id: "2026-11-04-dashboard-refresh",
		date: "2026-11-04",
		title: "A fresher dashboard",
		body: "Statuses now speak one color language everywhere: green means completed, amber means for review — and a live session finally reads “In session” instead of “Paid”.",
		href: "/dashboard",
		linkLabel: "See your dashboard",
	},
]

export function latestWhatsNewId(): string | null {
	return WHATS_NEW_ENTRIES[0]?.id ?? null
}

/**
 * Entries folded into date-labelled releases, newest first — the shape the menu renders.
 * Grouping is by run of equal dates, which on a newest-first list is the same as by date;
 * users read "what shipped that day", not one row per commit.
 */
export function whatsNewReleases(): WhatsNewRelease[] {
	const releases: WhatsNewRelease[] = []
	for (const entry of WHATS_NEW_ENTRIES) {
		const current = releases[releases.length - 1]
		if (current && current.date === entry.date) current.entries.push(entry)
		else releases.push({ date: entry.date, entries: [entry] })
	}
	return releases
}
