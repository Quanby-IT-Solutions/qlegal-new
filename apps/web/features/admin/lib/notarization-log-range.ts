export const NOTARIZATION_LOG_TIME_ZONE = "Asia/Manila"

export type NotarizationLogPreset = "today" | "yesterday" | "last7" | "month" | "custom"

export function manilaToday(now = new Date()): string {
	return new Intl.DateTimeFormat("en-CA", {
		timeZone: NOTARIZATION_LOG_TIME_ZONE,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).format(now)
}

export function addIsoDays(iso: string, days: number): string {
	const [year, month, day] = iso.split("-").map(Number)
	const utc = new Date(Date.UTC(year!, month! - 1, day!))
	utc.setUTCDate(utc.getUTCDate() + days)
	return utc.toISOString().slice(0, 10)
}

export function rangeForPreset(
	preset: Exclude<NotarizationLogPreset, "custom">,
	now = new Date()
): { from: string; to: string } {
	const today = manilaToday(now)
	if (preset === "today") return { from: today, to: today }
	if (preset === "yesterday") {
		const day = addIsoDays(today, -1)
		return { from: day, to: day }
	}
	if (preset === "last7") return { from: addIsoDays(today, -6), to: today }
	return { from: `${today.slice(0, 8)}01`, to: today }
}

const LOG_PRESET_IDS: Exclude<NotarizationLogPreset, "custom">[] = [
	"today",
	"yesterday",
	"last7",
	"month",
]

/** Match a from/to window to a logs preset, else custom (e.g. ENP week or yearly MTD). */
export function presetForRange(
	from: string,
	to: string,
	now = new Date()
): NotarizationLogPreset {
	for (const id of LOG_PRESET_IDS) {
		const range = rangeForPreset(id, now)
		if (range.from === from && range.to === to) return id
	}
	return "custom"
}

export function formatRangeLabel(from: string, to: string): string {
	const fmt = new Intl.DateTimeFormat("en-PH", {
		timeZone: "UTC",
		month: "short",
		day: "numeric",
		year: "numeric",
	})
	const start = fmt.format(new Date(`${from}T00:00:00Z`))
	if (from === to) return start
	return `${start} – ${fmt.format(new Date(`${to}T00:00:00Z`))}`
}
