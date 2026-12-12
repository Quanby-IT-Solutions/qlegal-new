"use client"

import * as React from "react"
import {
	ControlBar,
	LayoutContextProvider,
	ParticipantTile,
	useCreateLayoutContext,
	usePinnedTracks,
	useTracks,
	type TrackReferenceOrPlaceholder,
} from "@livekit/components-react"
import { Track } from "livekit-client"

import { useElementSize } from "@/core/hooks/use-element-size"
import { MeetingCameraOffWarningGuard } from "@/features/appointments/components/meeting-camera-gate"
import { MeetingScreenShareRequiredGuard } from "@/features/appointments/components/meeting-screen-share-gate"

import { MeetingCompactStage, type CompactPanelState } from "./meeting-compact-stage"
import {
	computeRenGalleryGeometry,
	preferredGalleryColumns,
	REN_GALLERY_DEFAULT_GAP,
} from "./ren-gallery-geometry"
import { deriveRenMeetingLayout, type RenMediaTrack } from "./ren-meeting-layout"

function trackId(track: TrackReferenceOrPlaceholder) {
	if ("publication" in track && track.publication?.trackSid) {
		return track.publication.trackSid
	}
	return `${track.participant.identity}:${track.source}`
}

/** Stable across placeholder -> published, used to match the LiveKit pin to a current track. */
export function stagePinKey(track: TrackReferenceOrPlaceholder) {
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
	const isShare = track.source === Track.Source.ScreenShare
	return (
		<div className="group relative h-full min-h-0 min-w-0 overflow-hidden rounded-md">
			<ParticipantTile
				trackRef={track}
				className={
					isShare
						? "h-full min-h-0 w-full [&_.lk-focus-toggle-button]:hidden [&_video]:h-full [&_video]:w-full [&_video]:object-contain"
						: "h-full min-h-0 w-full [&_video]:h-full [&_video]:w-full [&_video]:object-cover [&_video]:object-center"
				}
			/>
			{isShare ? (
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

function ParticipantGalleryGrid({
	tracks,
	onTogglePin,
}: {
	tracks: TrackReferenceOrPlaceholder[]
	onTogglePin: (track: TrackReferenceOrPlaceholder) => void
}) {
	const [galleryRef, gallerySize] = useElementSize<HTMLDivElement>()
	const geometry = React.useMemo(() => {
		if (gallerySize.width > 0 && gallerySize.height > 0) {
			return computeRenGalleryGeometry({
				count: tracks.length,
				width: gallerySize.width,
				height: gallerySize.height,
				gap: REN_GALLERY_DEFAULT_GAP,
			})
		}
		const columns = preferredGalleryColumns(tracks.length)
		const rows = Math.max(1, Math.ceil(Math.max(tracks.length, 1) / columns))
		return { columns, rows, tileWidth: 0, tileHeight: 0 }
	}, [tracks.length, gallerySize.width, gallerySize.height])

	const measured = geometry.tileWidth > 0 && geometry.tileHeight > 0

	return (
		<div
			ref={galleryRef}
			className="flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden"
			data-testid="ren-participant-gallery"
			data-gallery-columns={geometry.columns}
			data-gallery-rows={geometry.rows}
		>
			<div
				className="grid max-h-full max-w-full"
				style={{
					gap: REN_GALLERY_DEFAULT_GAP,
					gridTemplateColumns: measured
						? `repeat(${geometry.columns}, ${geometry.tileWidth}px)`
						: `repeat(${geometry.columns}, minmax(0, 1fr))`,
					gridAutoRows: measured ? `${geometry.tileHeight}px` : "minmax(0, 1fr)",
					width: measured ? undefined : "100%",
					height: measured ? undefined : "100%",
				}}
			>
				{tracks.map(track => (
					<div key={trackId(track)} className="min-h-0 min-w-0 overflow-hidden">
						<StageTile track={track} pinned={false} onPin={() => onTogglePin(track)} />
					</div>
				))}
			</div>
		</div>
	)
}

export function MeetingVideoStage({
	requireCamera = false,
	requireScreenShare = false,
	layout = "default",
	enpUserId,
	compactControlsEnd,
	reserveOverlayTop = false,
	compactPanel,
	compactPanelState,
	onCompactPanelClose,
	compactActionStrip,
	onCompactParticipantCountChange,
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
	/** Desktop: keep a top band free for overlays (Time left, labels) so they never cover tile pin buttons. */
	reserveOverlayTop?: boolean
	/** Compact only: docked Docs / Chat / People panel between the video and the controls. */
	compactPanel?: React.ReactNode
	compactPanelState?: CompactPanelState
	onCompactPanelClose?: () => void
	/** Compact only: contextual call-to-action above the controls. */
	compactActionStrip?: React.ReactNode
	onCompactParticipantCountChange?: (count: number) => void
}) {
	if (layout === "compact") {
		return (
			<MeetingCompactStage
				enpUserId={enpUserId}
				requireCamera={requireCamera}
				requireScreenShare={requireScreenShare}
				controlsEnd={compactControlsEnd}
				panel={compactPanel}
				panelState={compactPanelState}
				onPanelClose={onCompactPanelClose}
				actionStrip={compactActionStrip}
				onParticipantCountChange={onCompactParticipantCountChange}
			/>
		)
	}
	return (
		<DefaultMeetingVideoStage
			requireCamera={requireCamera}
			requireScreenShare={requireScreenShare}
			reserveOverlayTop={reserveOverlayTop}
		/>
	)
}

function DefaultMeetingVideoStage({
	requireCamera,
	requireScreenShare,
	reserveOverlayTop,
}: {
	requireCamera: boolean
	requireScreenShare: boolean
	reserveOverlayTop: boolean
}) {
	// LiveKit's layout pin (also driven by each tile's built-in focus toggle). Local to this viewer.
	const layoutContext = useCreateLayoutContext()
	const pinnedRef = usePinnedTracks(layoutContext)[0]
	const tracks = useTracks(
		[
			{ source: Track.Source.Camera, withPlaceholder: true },
			{ source: Track.Source.ScreenShare, withPlaceholder: false },
		],
		{
			onlySubscribed: false,
		}
	)
	const pinnedTrack = pinnedRef
		? tracks.find(track => stagePinKey(track) === stagePinKey(pinnedRef))
		: undefined
	const pinnedTrackId = pinnedTrack ? trackId(pinnedTrack) : null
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

	// The pinned participant left (or stopped sharing): clear the pin automatically.
	const pinDispatch = layoutContext.pin.dispatch
	React.useEffect(() => {
		if (pinnedRef && !pinnedTrack) pinDispatch?.({ msg: "clear_pin" })
	}, [pinnedRef, pinnedTrack, pinDispatch])

	function togglePin(track: TrackReferenceOrPlaceholder) {
		if (pinnedTrackId === trackId(track)) {
			pinDispatch?.({ msg: "clear_pin" })
		} else {
			pinDispatch?.({ msg: "set_pin", trackReference: track })
		}
	}

	return (
		<LayoutContextProvider value={layoutContext}>
			<div className="lk-video-conference relative flex h-full min-h-0 max-w-full min-w-0 flex-1 flex-col overflow-hidden">
				<div className="lk-video-conference-inner flex h-full min-h-0 max-w-full min-w-0 flex-1 flex-col overflow-hidden">
					<div
						className={
							reserveOverlayTop
								? "relative flex min-h-0 max-w-full min-w-0 flex-1 flex-col gap-2 overflow-hidden p-2 pt-10"
								: "relative flex min-h-0 max-w-full min-w-0 flex-1 flex-col gap-2 overflow-hidden p-2"
						}
					>
						{layout.mode === "participant-grid" ? (
							<ParticipantGalleryGrid tracks={stripTracks} onTogglePin={togglePin} />
						) : (
							<>
								<div
									className={
										layout.mode === "screen-share-grid"
											? "grid min-h-0 flex-1 auto-rows-fr grid-cols-1 gap-2 md:grid-cols-2"
											: "flex min-h-0 flex-1 flex-col"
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
									<div className="flex h-24 shrink-0 justify-center overflow-x-auto overflow-y-hidden sm:h-28">
										<div className="flex h-full w-max min-w-full justify-center gap-2 px-1">
											{stripTracks.map(track => (
												<div key={trackId(track)} className="h-full w-32 shrink-0 sm:w-40">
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
		</LayoutContextProvider>
	)
}
