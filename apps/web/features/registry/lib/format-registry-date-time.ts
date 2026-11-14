/** The notarial register is kept on Philippine time, whatever the viewer's browser says. */
export const REGISTRY_TIME_ZONE = "Asia/Manila"

/** "Nov 14, 2026, 09:05 AM" in Asia/Manila. The input is returned unchanged when it is not a date. */
export function formatRegistryDateTime(iso: string): string {
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return iso
	return date.toLocaleString("en-PH", {
		timeZone: REGISTRY_TIME_ZONE,
		month: "short",
		day: "2-digit",
		year: "numeric",
		hour: "2-digit",
		minute: "2-digit",
	})
}

/** The calendar date in Asia/Manila, so a late-night act is not shown on the next or previous day. */
export function formatRegistryShortDate(iso: string): string {
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return iso
	return date.toLocaleDateString("en-PH", {
		timeZone: REGISTRY_TIME_ZONE,
		month: "short",
		day: "2-digit",
		year: "numeric",
	})
}
