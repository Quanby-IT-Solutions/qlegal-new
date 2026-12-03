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
		id: "2026-12-03-presigned-pdf-upload",
		date: "2026-12-03",
		title: "Upload a PDF that's already been signed",
		body: "You can now upload a PDF already signed in Dropbox Sign, DocuSign, Adobe, or a similar tool and carry on to notarization. The notarized copy is a flattened copy that carries the notarial seal, and the original signed file is kept on record. Password-protected PDFs and ZIP files can't be uploaded — if a service gave you a ZIP, open it and upload only the signed PDF.",
		href: "/upload-document",
		linkLabel: "Upload a document",
	},
	{
		id: "2026-12-03-contract-affecting-land",
		date: "2026-12-03",
		title: "A certificate for contracts affecting land",
		body: "Notarizing a Contract Affecting Land document now uses a dedicated certificate. When you open the field editor, left-margin signature fields are placed only for principals and witnesses who still need to sign — parties who already signed are skipped — and the four certificate blanks are ready to fill. Placement runs once, so fields you remove are not put back. The seal requires all four blanks to be filled. You can still move, resize, or remove these fields.",
	},
	{
		id: "2026-12-03-plotting-field-types",
		date: "2026-12-03",
		title: "Clearer choices when plotting signature fields",
		body: "The signature-field picker now offers Signature, Initial, Name, Date, Text, and Email. Radio and checkbox have been removed because those types could not be saved. Any leftover radio or checkbox fields stay visible with a warning and are left out of the save.",
	},
	{
		id: "2026-12-03-replace-upload-before-quote",
		date: "2026-12-03",
		title: "Replace a document before the quote",
		body: "If you uploaded the wrong file, you can replace or remove it from your request on the Transactions page, or on the request page itself, until the notary sends a quote. The last remaining document can be replaced, but not removed. This isn't available for a Certified True Copy.",
		href: "/transactions",
		linkLabel: "See your transactions",
	},
	{
		id: "2026-12-03-plotting-sample-signature",
		date: "2026-12-03",
		title: "A sample signature in the plotting preview",
		body: "When you preview the fields you've placed, each signature and initials box now shows a sample mark so you can check position and whether the ink would overflow. The sample is only in the preview — it is not saved.",
	},
	{
		id: "2026-11-04-signature-witnessing",
		date: "2026-11-04",
		title: "Signature witnessing, everywhere",
		body: "Every ENP now offers signature witnessing, so you can pick it when booking an appointment — no more hunting the directory for one who lists it.",
		href: "/transactions",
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
