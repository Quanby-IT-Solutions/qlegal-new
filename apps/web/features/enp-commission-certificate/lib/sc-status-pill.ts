/**
 * How an SC commission status word is shown in the NPN panel (T-007 design §6, Ken answer 3).
 * Known good and known blocked words get the R-5 pills; any other word is shown as-is in a
 * neutral pill. Nothing here changes platform approval.
 */
export type ScStatusTone = "ready" | "blocked" | "neutral"

const BLOCKED = new Set([
	"inactive",
	"cancelled",
	"revoked",
	"suspended",
	"disqualified",
	"expired",
])

export function scStatusTone(status: string): ScStatusTone {
	const word = status.trim().toLowerCase()
	if (word === "active") return "ready"
	if (BLOCKED.has(word)) return "blocked"
	return "neutral"
}

/** Known words are title-cased; an unknown word is shown exactly as the server normalised it. */
export function scStatusLabel(status: string): string {
	const word = status.trim()
	if (scStatusTone(word) === "neutral") return word
	return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
}
