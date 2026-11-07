import { RECORDING_DEFAULT_ACCESS_DAYS } from "@repo/contracts"

/**
 * One stored session recording, as returned by `listAllMeetingRecordings`.
 * `accessUntil` null or omitted is the default 90-day window from `linkedAt`
 * (`resolveRecordingAccessUntil`). It is not unlimited access.
 */
export type SessionRecordingAsset = {
	appointmentId: string
	fileObjectId: string
	linkedAt: string
	accessUntil?: string | null
}

export type SessionRecordingAction =
	| { kind: "loading" }
	| { kind: "error" }
	| { kind: "none" }
	| { kind: "expired" }
	| { kind: "play"; fileObjectId: string }

/**
 * Whether the Transactions action may open a recording.
 *
 * The list is the asset check. Opt-in flags are not an input. Among several
 * files for one appointment, the newest `linkedAt` wins, matching
 * `listMeetingRecordings()[0]` (createdAt descending). Ties keep the earlier
 * item in that order. An empty `fileObjectId` is skipped. The chosen file is
 * playable only while its access instant is still open (`until < now` is expired).
 */
export function sessionRecordingAction(input: {
	query: "loading" | "error" | "ready"
	recordings?: readonly SessionRecordingAsset[] | null
	appointmentId: string
	now: Date
}): SessionRecordingAction {
	if (input.query === "loading") return { kind: "loading" }
	if (input.query === "error") return { kind: "error" }

	const chosen = selectNewestRecording(input.recordings ?? [], input.appointmentId)
	if (!chosen) return { kind: "none" }

	const until = resolveClientRecordingAccessUntil(chosen)
	if (!until || until.getTime() < input.now.getTime()) return { kind: "expired" }
	return { kind: "play", fileObjectId: chosen.fileObjectId }
}

function selectNewestRecording(
	recordings: readonly SessionRecordingAsset[],
	appointmentId: string
): SessionRecordingAsset | undefined {
	let chosen: SessionRecordingAsset | undefined
	let chosenAt = Number.NEGATIVE_INFINITY

	for (const recording of recordings) {
		if (recording.appointmentId !== appointmentId) continue
		const fileObjectId = recording.fileObjectId.trim()
		if (!fileObjectId) continue
		const at = Date.parse(recording.linkedAt)
		const stamp = Number.isNaN(at) ? Number.NEGATIVE_INFINITY : at
		if (!chosen || stamp > chosenAt) {
			chosen = { ...recording, fileObjectId }
			chosenAt = stamp
		}
	}

	return chosen
}

/** Same window as `resolveRecordingAccessUntil`: stored instant, else linkedAt + 90 days. */
function resolveClientRecordingAccessUntil(recording: SessionRecordingAsset): Date | null {
	if (recording.accessUntil) {
		const explicit = new Date(recording.accessUntil)
		if (!Number.isNaN(explicit.getTime())) return explicit
	}

	const linkedAt = new Date(recording.linkedAt)
	if (Number.isNaN(linkedAt.getTime())) return null
	const until = new Date(linkedAt.getTime())
	until.setDate(until.getDate() + RECORDING_DEFAULT_ACCESS_DAYS)
	return until
}
