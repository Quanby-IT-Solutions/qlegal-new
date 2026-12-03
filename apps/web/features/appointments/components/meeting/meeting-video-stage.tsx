"use client"

import * as React from "react"
import {
	ControlBar,
	ParticipantTile,
	useTracks,
	type TrackReferenceOrPlaceholder,
} from "@livekit/components-react"
import { Track } from "livekit-client"

import { MeetingCameraOffWarningGuard } from "@/features/appointments/components/meeting-camera-gate"
import { MeetingScreenShareRequiredGuard } from "@/features/appointments/components/meeting-screen-share-gate"

import { MeetingCompactStage } from "./meeting-compact-stage"
import { deriveRenMeetingLayout, type RenMediaTrack } from "./ren-meeting-layout"

function trackId(track: TrackReferenceOrPlaceholder) {
	if ("publication" in track && track.publication?.trackSid) {
		return track.publication.trackSid
	}
	return `${track.participant.identity}:${track.source}`
}

function mediaTrackKind(track: TrackReferenceOrPlaceholder): RenMediaTrack["kind"] {
	return track.source === Track.Source.ScreenShare ? "screenShare" : "camera"
}

function StageTile({
	track,
	pinned,
	onPin,
	compact = false,
}: {
	track: TrackReferenceOrPlaceholder
	pinned: boolean
	onPin: () => void
	compact?: boolean
}) {
	return (
		<div className="group relative min-h-0 min-w-0 overflow-hidden rounded-md">
			<ParticipantTile
				trackRef={track}
				className="h-full min-h-0 w-full [&_video]:h-full [&_video]:w-full [&_video]:object-contain"
			/>
			{track.source === Track.Source.ScreenShare ? (
				<button
					type="button"
					onClick={onPin}
					aria-pressed={pinned}
					className="absolute top-2 right-2 rounded-md border border-white/20 bg-black/70 px-2 py-1 text-[0.6875rem] font-medium text-white opacity-0 shadow-sm transition-opacity group-hover:opacity-100 hover:bg-black/90 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
				>
					{pinned ? "Unpin" : compact ? "Pin" : "Pin screen"}
				</button>
			) : null}
		</div>
	)
}

export function MeetingVideoStage({
	requireCamera = false,
	requireScreenShare = false,
	layout = "default",
	enpUserId,
	compactControlsEnd,
}: {
	requireCamera?: boolean
	/** Remote notarization: screen share must stay on so signing is recorded. */
	requireScreenShare?: boolean
	/** "compact" opts into the Meet-style mobile stage; default keeps the desktop stage. */
	layout?: "default" | "compact"
	/** Used by the compact stage to keep the ENP as the primary tile. */
	enpUserId?: string | null
	/** Overflow + Leave/End controls appended to the compact control bar. */
	compactControlsEnd?: React.ReactNode
}) {
	if (layout === "compact") {
		return (
			<MeetingCompactStage
				enpUserId={enpUserId}
				requireCamera={requireCamera}
				requireScreenShare={requireScreenShare}
				controlsEnd={compactControlsEnd}
			/>
		)
	}
	return (
		<DefaultMeetingVideoStage
			requireCamera={requireCamera}
			requireScreenShare={requireScreenShare}
		/>
	)
}

function DefaultMeetingVideoStage({
	requireCamera,
	requireScreenShare,
}: {
	requireCamera: boolean
	requireScreenShare: boolean
}) {
	const [pinnedTrackId, setPinnedTrackId] = React.useState<string | null>(null)
	const tracks = useTracks(
		[
			{ source: Track.Source.Camera, withPlaceholder: true },
			{ source: Track.Source.ScreenShare, withPlaceholder: false },
		],
		{
			onlySubscribed: false,
		}
	)
	const mediaTracks = tracks.map(track => ({
		id: trackId(track),
		kind: mediaTrackKind(track),
	}))
	const layout = deriveRenMeetingLayout(mediaTracks, pinnedTrackId)
	const trackById = new Map(tracks.map(track => [trackId(track), track]))
	const stageTracks = layout.stageTrackIds
		.map(id => trackById.get(id))
		.filter((track): track is TrackReferenceOrPlaceholder => Boolean(track))
	const stripTracks = layout.stripTrackIds
		.map(id => trackById.get(id))
		.filter((track): track is TrackReferenceOrPlaceholder => Boolean(track))

	React.useEffect(() => {
		if (pinnedTrackId && !tracks.some(track => trackId(track) === pinnedTrackId)) {
			setPinnedTrackId(null)
		}
	}, [pinnedTrackId, tracks])

	function togglePin(track: TrackReferenceOrPlaceholder) {
		const id = trackId(track)
		setPinnedTrackId(current => (current === id ? null : id))
	}

	return (
		<div className="lk-video-conference relative flex h-full min-h-0 max-w-full min-w-0 flex-1 flex-col overflow-hidden">
			<div className="lk-video-conference-inner flex h-full min-h-0 max-w-full min-w-0 flex-1 flex-col overflow-hidden">
				<div className="relative flex min-h-0 max-w-full min-w-0 flex-1 flex-col gap-2 overflow-hidden p-2">
					{layout.mode === "participant-grid" ? (
						<div className="grid min-h-0 flex-1 auto-rows-fr grid-cols-1 gap-2 sm:grid-cols-2">
							{stripTracks.map(track => (
								<StageTile
									key={trackId(track)}
									track={track}
									pinned={false}
									onPin={() => togglePin(track)}
								/>
							))}
						</div>
					) : (
						<>
							<div
								className={
									layout.mode === "screen-share-grid"
										? "grid min-h-0 flex-1 grid-cols-1 gap-2 md:grid-cols-2"
										: "min-h-0 flex-1"
								}
							>
								{stageTracks.map(track => (
									<StageTile
										key={trackId(track)}
										track={track}
										pinned={pinnedTrackId === trackId(track)}
										onPin={() => togglePin(track)}
									/>
								))}
							</div>
							{stripTracks.length > 0 ? (
								<div className="flex h-24 shrink-0 justify-center overflow-x-auto sm:h-28">
									<div className="flex w-max min-w-full justify-center gap-2 px-1">
										{stripTracks.map(track => (
											<div key={trackId(track)} className="w-32 shrink-0 sm:w-40">
												<StageTile
													track={track}
													pinned={pinnedTrackId === trackId(track)}
													onPin={() => togglePin(track)}
													compact
												/>
											</div>
										))}
									</div>
								</div>
							) : null}
						</>
					)}
				</div>
				<MeetingScreenShareRequiredGuard requireScreenShare={requireScreenShare}>
					<MeetingCameraOffWarningGuard requireCamera={requireCamera}>
						<ControlBar
							variation="minimal"
							controls={{
								microphone: true,
								camera: true,
								screenShare: true,
								chat: false,
								settings: false,
								leave: false,
							}}
						/>
					</MeetingCameraOffWarningGuard>
				</MeetingScreenShareRequiredGuard>
			</div>
		</div>
	)
}
