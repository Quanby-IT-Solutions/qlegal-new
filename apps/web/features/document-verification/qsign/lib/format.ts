const MANILA_DATE_TIME = new Intl.DateTimeFormat("en-PH", {
	timeZone: "Asia/Manila",
	year: "numeric",
	month: "short",
	day: "numeric",
	hour: "numeric",
	minute: "2-digit",
	second: "2-digit",
})

/** `Nov 15, 2026, 1:08:04 AM PHT`: the record's own timezone, whatever the viewer's. */
export function formatManilaDateTime(value: string | null | undefined): string {
	if (!value) return "—"
	const date = new Date(value)
	if (Number.isNaN(date.getTime())) return "—"
	return `${MANILA_DATE_TIME.format(date)} PHT`
}

const MANILA_DATE = new Intl.DateTimeFormat("en-PH", {
	timeZone: "Asia/Manila",
	year: "numeric",
	month: "long",
	day: "numeric",
})

/** `November 15, 2026`: a calendar date in the record's own timezone. */
export function formatManilaDate(value: string | null | undefined): string {
	if (!value) return "—"
	const date = new Date(value)
	return Number.isNaN(date.getTime()) ? "—" : MANILA_DATE.format(date)
}

const ROLE_LABELS: Record<string, string> = {
	principal: "Principal",
	witness: "Witness",
	enp: "Notary (ENP)",
	notary: "Notary (ENP)",
	secretary: "Secretary",
	admin: "Admin",
	guest: "Guest",
	system: "System",
}

export function formatRoleLabel(role: string | null | undefined): string {
	const value = role?.trim()
	if (!value) return "—"
	const known = ROLE_LABELS[value.toLowerCase()]
	if (known) return known
	return value
		.split(/[_\s-]+/)
		.filter(Boolean)
		.map(part => part.charAt(0).toUpperCase() + part.slice(1))
		.join(" ")
}

const CHANNEL_LABELS: Record<string, string> = {
	verify_page: "Verify page",
	enb: "Notarial book",
	quicksign: "QuickSign",
	meeting: "Meeting",
	compliance: "Compliance review",
}

export function formatChannelLabel(channel: string | null | undefined): string | null {
	if (!channel) return null
	return CHANNEL_LABELS[channel] ?? formatRoleLabel(channel)
}

/** Groups a 64-char hex digest in blocks of 8 so it can be read aloud and compared. */
export function groupedHex(hex: string): string {
	return hex.replace(/(.{8})/g, "$1 ").trim()
}

export function documentFileStem(title: string, code: string): string {
	const stem = title
		.trim()
		.replace(/[^A-Za-z0-9._ -]+/g, "")
		.replace(/\s+/g, "-")
		.slice(0, 80)
	return stem ? `${stem}-${code}` : code
}
