export const NOTARIZATION_LOG_TIME_ZONE = "Asia/Manila"
export const NOTARIZATION_LOG_MAX_DAYS = 366

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

export function assertIsoDate(value: string): string {
	const match = ISO_DATE.exec(value)
	if (!match) throw new Error("Invalid date")
	const year = Number(match[1])
	const month = Number(match[2])
	const day = Number(match[3])
	const utc = new Date(Date.UTC(year, month - 1, day))
	if (
		utc.getUTCFullYear() !== year ||
		utc.getUTCMonth() !== month - 1 ||
		utc.getUTCDate() !== day
	) {
		throw new Error("Invalid date")
	}
	return value
}

export function addIsoDays(iso: string, days: number): string {
	const [year, month, day] = assertIsoDate(iso).split("-").map(Number)
	const utc = new Date(Date.UTC(year!, month! - 1, day!))
	utc.setUTCDate(utc.getUTCDate() + days)
	return utc.toISOString().slice(0, 10)
}

export function inclusiveDayCount(from: string, to: string): number {
	const [y1, m1, d1] = assertIsoDate(from).split("-").map(Number)
	const [y2, m2, d2] = assertIsoDate(to).split("-").map(Number)
	const start = Date.UTC(y1!, m1! - 1, d1!)
	const end = Date.UTC(y2!, m2! - 1, d2!)
	return Math.round((end - start) / 86_400_000) + 1
}

export function previousPeriod(from: string, to: string): { from: string; to: string } {
	const days = inclusiveDayCount(from, to)
	const prevTo = addIsoDays(from, -1)
	return { from: addIsoDays(prevTo, -(days - 1)), to: prevTo }
}

export function manilaToday(now = new Date()): string {
	return new Intl.DateTimeFormat("en-CA", {
		timeZone: NOTARIZATION_LOG_TIME_ZONE,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).format(now)
}

export function partyNames(value: unknown): string {
	if (!Array.isArray(value)) return ""
	const names: string[] = []
	for (const item of value) {
		if (!item || typeof item !== "object" || !("name" in item)) continue
		if (typeof item.name !== "string") continue
		const name = item.name.trim()
		if (name) names.push(name)
	}
	return names.join(", ")
}
