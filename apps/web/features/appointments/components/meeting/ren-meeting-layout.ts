export type RenMediaTrackKind = "camera" | "screenShare"

export type RenMediaTrack = {
	id: string
	kind: RenMediaTrackKind
}

export type RenMeetingLayout = {
	mode: "participant-grid" | "screen-share-stage" | "screen-share-grid" | "pinned-stage"
	stageTrackIds: string[]
	stripTrackIds: string[]
}

export function deriveRenMeetingLayout(
	tracks: RenMediaTrack[],
	pinnedTrackId?: string | null
): RenMeetingLayout {
	const cameras = tracks.filter(track => track.kind === "camera")
	const shares = tracks.filter(track => track.kind === "screenShare")
	// Any track (camera or screen share) can be pinned; an explicit pin wins over share-first.
	const pinned = tracks.find(track => track.id === pinnedTrackId)

	if (pinned) {
		return {
			mode: "pinned-stage",
			stageTrackIds: [pinned.id],
			stripTrackIds: [...cameras, ...shares]
				.filter(track => track.id !== pinned.id)
				.map(track => track.id),
		}
	}

	if (shares.length === 0) {
		return {
			mode: "participant-grid",
			stageTrackIds: [],
			stripTrackIds: cameras.map(track => track.id),
		}
	}

	return {
		mode: shares.length === 1 ? "screen-share-stage" : "screen-share-grid",
		stageTrackIds: shares.map(track => track.id),
		stripTrackIds: cameras.map(track => track.id),
	}
}
