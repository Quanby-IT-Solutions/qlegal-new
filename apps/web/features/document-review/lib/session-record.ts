import type { ParticipantsTimelineEntry, ParticipantsTimelineDocument } from "@repo/contracts"

export const SESSION_RECORD_TIME_ZONE = "Asia/Manila"
const MIDDOT = "\u00B7"

export function timelineRoleLabel(entry: Pick<ParticipantsTimelineEntry, "role" | "partyIndex">): string {
	if (entry.role === "notary") return "ENP"
	if (entry.role === "witness") return "Witness"
	if (entry.partyIndex === 0) return "Principal"
	return "Client"
}

export function timelineModeLabel(
	mode: ParticipantsTimelineEntry["mode"]
): "IEN" | "REN" | null {
	if (mode === "in_person") return "IEN"
	if (mode === "remote") return "REN"
	return null
}

type ManilaParts = {
	month: string
	day: string
	year: string
	hour: string
	minute: string
	dayPeriod: string
	dayKey: string
	minuteKey: string
}

function manilaParts(iso: string): ManilaParts | null {
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) return null
	const parts = new Intl.DateTimeFormat("en-US", {
		timeZone: SESSION_RECORD_TIME_ZONE,
		month: "short",
		day: "numeric",
		year: "numeric",
		hour: "numeric",
		minute: "2-digit",
		hour12: true,
	}).formatToParts(date)
	const read = (type: Intl.DateTimeFormatPartTypes): string =>
		parts.find(part => part.type === type)?.value ?? ""
	const month = read("month")
	const day = read("day")
	const year = read("year")
	const hour = read("hour")
	const minute = read("minute")
	const dayPeriod = read("dayPeriod")
	if (!month || !day || !year || !hour || !minute) return null
	return {
		month,
		day,
		year,
		hour,
		minute,
		dayPeriod,
		dayKey: `${year}-${month}-${day}`,
		minuteKey: `${year}-${month}-${day} ${hour}:${minute} ${dayPeriod}`,
	}
}

/** Asia/Manila 12-hour label, e.g. "Nov 16, 2026, 1:41 PM". */
export function formatSessionRecordDateTime(iso: string): string | null {
	const parts = manilaParts(iso)
	if (!parts) return null
	return `${parts.month} ${parts.day}, ${parts.year}, ${parts.hour}:${parts.minute} ${parts.dayPeriod}`
}

export function formatSessionRecordTime(iso: string): string | null {
	const parts = manilaParts(iso)
	if (!parts) return null
	return `${parts.hour}:${parts.minute} ${parts.dayPeriod}`
}

/**
 * Pre-signed calendar date with no timezone shift.
 * `2026-11-05` stays November 5 even if formatted near a UTC day boundary.
 */
export function formatSessionRecordPreSignedOn(value: string): string | null {
	const trimmed = value.trim()
	const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed)
	if (!dateOnly) return null
	const year = Number(dateOnly[1])
	const month = Number(dateOnly[2])
	const day = Number(dateOnly[3])
	const formatted = new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", {
		month: "short",
		day: "numeric",
		year: "numeric",
		timeZone: "UTC",
	})
	return `Pre-signed ${formatted}`
}

function formatAt(iso: string, previousDayKey?: string | null): string {
	const parts = manilaParts(iso)
	if (!parts) return "not recorded"
	if (previousDayKey && parts.dayKey === previousDayKey) {
		return `${parts.hour}:${parts.minute} ${parts.dayPeriod}`
	}
	return `${parts.month} ${parts.day}, ${parts.year}, ${parts.hour}:${parts.minute} ${parts.dayPeriod}`
}

function showsJoin(mode: ParticipantsTimelineEntry["mode"]): boolean {
	return mode !== "in_person"
}

function showsGeo(mode: ParticipantsTimelineEntry["mode"]): boolean {
	return mode !== "remote"
}

function liveSignLines(entry: ParticipantsTimelineEntry, previousDayKey?: string | null): string[] {
	const documents = entry.documents ?? []
	const liveDocs = documents.filter(doc => doc.signedAt)
	if (liveDocs.length === 0) {
		if (entry.signedAt) return [`Signed ${formatAt(entry.signedAt, previousDayKey)}`]
		if (entry.preSignedOn) return []
		return ["Signed — not recorded"]
	}
	const minuteKeys = new Set(
		liveDocs
			.map(doc => (doc.signedAt ? manilaParts(doc.signedAt)?.minuteKey : null))
			.filter((key): key is string => Boolean(key))
	)
	if (minuteKeys.size <= 1) {
		const iso = liveDocs[0]?.signedAt ?? entry.signedAt
		return iso ? [`Signed ${formatAt(iso, previousDayKey)}`] : ["Signed — not recorded"]
	}
	return liveDocs.map(doc => {
		const name = doc.displayName?.trim() || "document"
		return `Signed ${name} ${doc.signedAt ? formatAt(doc.signedAt, previousDayKey) : "— not recorded"}`
	})
}

export type SessionRecordLine = {
	text: string
}

export type SessionRecordView = {
	name: string
	roleLabel: string
	modeLabel: "IEN" | "REN" | null
	lines: string[]
}

function joinedLine(entry: ParticipantsTimelineEntry): string {
	if (!showsJoin(entry.mode)) return ""
	if (!entry.joinedAt) return "Joined — not recorded"
	return `Joined ${formatAt(entry.joinedAt)}`
}

function locationLine(entry: ParticipantsTimelineEntry): string {
	if (!showsGeo(entry.mode)) return ""
	if (!entry.geolocationAt) return "Location verified — not recorded"
	return `Location verified ${formatAt(entry.geolocationAt)}`
}

function preSignedLine(entry: ParticipantsTimelineEntry): string {
	if (!entry.preSignedOn) return ""
	return formatSessionRecordPreSignedOn(entry.preSignedOn) ?? `Pre-signed ${entry.preSignedOn}`
}

function attendanceDayKey(entry: ParticipantsTimelineEntry): string | null {
	const iso = entry.joinedAt || entry.geolocationAt
	return iso ? manilaParts(iso)?.dayKey ?? null : null
}

function compactAttendance(entry: ParticipantsTimelineEntry): string | null {
	const joined = joinedLine(entry)
	const location = locationLine(entry)
	const preSigned = preSignedLine(entry)
	const dayKey = attendanceDayKey(entry)
	const live = liveSignLines(entry, dayKey)
	const first = joined || location
	if (entry.mode && first && live.length === 1 && !preSigned) {
		return `${first} ${MIDDOT} ${live[0]}`
	}
	if (entry.mode && first && preSigned && live.length === 0) {
		return `${first} ${MIDDOT} ${preSigned}`
	}
	return null
}

export function sessionRecordView(entry: ParticipantsTimelineEntry): SessionRecordView {
	const compact = compactAttendance(entry)
	if (compact) {
		return {
			name: entry.name,
			roleLabel: timelineRoleLabel(entry),
			modeLabel: timelineModeLabel(entry.mode),
			lines: [compact],
		}
	}
	const lines = [joinedLine(entry), locationLine(entry), preSignedLine(entry), ...liveSignLines(entry, attendanceDayKey(entry))].filter(
		Boolean
	)
	return {
		name: entry.name,
		roleLabel: timelineRoleLabel(entry),
		modeLabel: timelineModeLabel(entry.mode),
		lines,
	}
}

export function shouldShowSessionRecord(args: {
	notarizationComplete?: boolean
	appointmentPurpose?: string | null
	entries?: ParticipantsTimelineEntry[] | null
}): boolean {
	if (args.notarizationComplete !== true) return false
	if ((args.appointmentPurpose ?? "notarization") === "consultation") return false
	return (args.entries?.length ?? 0) > 0
}

export type { ParticipantsTimelineDocument }
