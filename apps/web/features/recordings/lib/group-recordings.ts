import type { MeetingRecording } from "@repo/contracts"

export type RecordingRunGroup = {
	/**
	 * The stored run number from the API (1 when a recording carries none, as the API itself
	 * defaults it). Only used to group and order; it is never shown.
	 */
	run: number
	/**
	 * What the title shows: this meeting's position among the VISIBLE meetings, oldest first
	 * (1 = earliest). Meetings with no recording have no group, so numbers never skip.
	 */
	meetingNumber: number
	/** Recordings of this meeting, oldest first (Part 1 is the earliest). */
	recordings: MeetingRecording[]
	/** True for a meeting that has no saved recording yet but is recording right now. */
	liveOnly: boolean
	/** True when the live recording row belongs in this meeting. */
	hasLive: boolean
}

export type LiveRecordingState = {
	/**
	 * The room's current meeting run (`StartSessionRecordingResult.sessionRun`). Unknown (null or
	 * undefined) attaches the live row to the highest visible meeting.
	 */
	run?: number | null
}

/**
 * Group recordings by meeting run (a reschedule starts a new run) so a rescheduled meeting's
 * recordings are never shown as extra parts of the earlier meeting.
 *
 * - A run only exists here if it has a recording, so empty meetings are hidden.
 * - Visible meetings are numbered 1..n by position, oldest first, then returned latest first
 *   (descending run order). Stored run gaps (1, 3, 4) never show.
 * - A recording with no run (from before runs were tracked) counts as run 1, like the API default.
 * - A live recording in a run newer than every saved one adds a live-only meeting at the top.
 */
export function groupRecordingsByRun(
	recordings: MeetingRecording[],
	live?: LiveRecordingState | null
): RecordingRunGroup[] {
	const byRun = new Map<number, MeetingRecording[]>()
	for (const recording of recordings) {
		const run = recording.sessionRun ?? 1
		const list = byRun.get(run)
		if (list) list.push(recording)
		else byRun.set(run, [recording])
	}

	let liveRun: number | null = null
	if (live) {
		const highest = byRun.size > 0 ? Math.max(...byRun.keys()) : null
		const reported = typeof live.run === "number" ? live.run : null
		if (reported !== null && (highest === null || reported > highest)) {
			liveRun = reported
			if (!byRun.has(reported)) byRun.set(reported, [])
		} else if (reported !== null && byRun.has(reported)) {
			liveRun = reported
		} else if (highest !== null) {
			liveRun = highest
		} else {
			// Nothing saved and the run is unknown: a single live-only meeting.
			liveRun = reported ?? 1
			byRun.set(liveRun, [])
		}
	}

	return [...byRun.entries()]
		.sort((x, y) => x[0] - y[0])
		.map(([run, list], index) => ({
			run,
			meetingNumber: index + 1,
			recordings: [...list].sort(
				(x, y) =>
					new Date(x.linkedAt).getTime() - new Date(y.linkedAt).getTime() ||
					x.fileObjectId.localeCompare(y.fileObjectId)
			),
			liveOnly: list.length === 0,
			hasLive: liveRun === run,
		}))
		.reverse()
}

/** "Meeting 2" for the latest meeting (the badge says Latest), else "Meeting 1 (before reschedule)". */
export function recordingRunTitle(group: RecordingRunGroup, isLatest: boolean): string {
	return isLatest
		? `Meeting ${group.meetingNumber}`
		: `Meeting ${group.meetingNumber} (before reschedule)`
}

export function pluralParts(count: number): string {
	return `${count} ${count === 1 ? "part" : "parts"}`
}

/** "Part 2 of 3", or undefined when the meeting has a single recording (no part chrome). */
export function recordingPartLabel(index: number, count: number): string | undefined {
	return count > 1 ? `Part ${index + 1} of ${count}` : undefined
}

/**
 * Names one recording for assistive tech: "Part 2 of 3, Meeting 2" when the appointment has
 * several meetings, "Part 2 of 3" when it has one, else the fallback (the recording's own name).
 */
export function recordingContextLabel(opts: {
	partLabel?: string
	meetingTitle?: string
	fallback: string
}): string {
	if (!opts.partLabel)
		return opts.meetingTitle ? `${opts.fallback}, ${opts.meetingTitle}` : opts.fallback
	return opts.meetingTitle ? `${opts.partLabel}, ${opts.meetingTitle}` : opts.partLabel
}

/** "Meeting 2" / "Meeting 1 (before reschedule)" without the "Latest" badge, for accessible names. */
export function recordingMeetingContext(
	group: RecordingRunGroup,
	isLatest: boolean,
	hasMultipleRuns: boolean
): string | undefined {
	return hasMultipleRuns ? recordingRunTitle(group, isLatest) : undefined
}

export type AppointmentRecordingGroup = {
	appointmentId: string
	appointmentTitle: string
	/** The appointment's recordings, oldest first. */
	recordings: MeetingRecording[]
}

/**
 * One group per appointment, ordered by each appointment's newest recording (newest first). The
 * panel and the library both split a group into meetings with {@link groupRecordingsByRun}.
 */
export function groupRecordingsByAppointment(
	recordings: MeetingRecording[]
): AppointmentRecordingGroup[] {
	const byAppointment = new Map<string, MeetingRecording[]>()
	for (const recording of recordings) {
		const list = byAppointment.get(recording.appointmentId)
		if (list) list.push(recording)
		else byAppointment.set(recording.appointmentId, [recording])
	}
	const time = (recording: MeetingRecording) => new Date(recording.linkedAt).getTime()
	return [...byAppointment.entries()]
		.map(([appointmentId, list]) => {
			const sorted = [...list].sort((x, y) => time(x) - time(y))
			return {
				appointmentId,
				appointmentTitle: sorted[0]?.appointmentTitle || sorted[0]?.fileName || "Recording",
				recordings: sorted,
			}
		})
		.sort(
			(x, y) =>
				time(y.recordings[y.recordings.length - 1]!) - time(x.recordings[x.recordings.length - 1]!)
		)
}
