import { getInitials } from "@/core/lib/utils"

/** "Valid until" for the header, in the Philippines' calendar day (the commission is a PH date). */
export function formatCommissionValidUntil(iso: string): string | null {
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return null
	return new Intl.DateTimeFormat("en-PH", {
		timeZone: "Asia/Manila",
		year: "numeric",
		month: "long",
		day: "numeric",
	}).format(date)
}

/** Initials for the avatar fallback: `Atty. Juan Dela Cruz` -> `JC`. */
export function publicProfileInitials(displayName: string): string {
	return getInitials(displayName.replace(/^Atty\.\s*/i, ""))
}
