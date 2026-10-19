"use client"

import { useEffect } from "react"
import {
	CarouselLayout,
	ControlBar,
	FocusLayout,
	FocusLayoutContainer,
	GridLayout,
	isTrackReference,
	LayoutContextProvider,
	ParticipantTile,
	useCreateLayoutContext,
	usePinnedTracks,
	useTracks,
	type TrackReferenceOrPlaceholder,
} from "@livekit/components-react"
import { Track } from "livekit-client"

import { MeetingCameraOffWarningGuard } from "@/features/appointments/components/meeting-camera-gate"
import { MeetingScreenShareRequiredGuard } from "@/features/appointments/components/meeting-screen-share-gate"

function isSameTrack(
	track: TrackReferenceOrPlaceholder,
	pinned: TrackReferenceOrPlaceholder | undefined
) {
	if (!pinned) return false
	if (isTrackReference(track) && isTrackReference(pinned)) {
		return track.publication.trackSid === pinned.publication.trackSid
	}
	return (
		track.participant.identity === pinned.participant.identity && track.source === pinned.source
	)
}

export function MeetingVideoStage({
	requireCamera = false,
	requireScreenShare = false,
}: {
	requireCamera?: boolean
	/** Remote notarization: screen share must stay on so signing is recorded. */
	requireScreenShare?: boolean
}) {
	const layoutContext = useCreateLayoutContext()
	const tracks = useTracks(
		[
			{ source: Track.Source.Camera, withPlaceholder: true },
			{ source: Track.Source.ScreenShare, withPlaceholder: false },
		],
		{
			onlySubscribed: false,
		}
	)
	const focusTrack = usePinnedTracks(layoutContext)[0]
	const carouselTracks = tracks.filter(track => !isSameTrack(track, focusTrack))
	const trackKey = tracks
		.map(trackRef => {
			const participantIdentity = trackRef.participant.identity
			const source = trackRef.source
			const publicationSid = "publication" in trackRef ? trackRef.publication?.trackSid : undefined
			return `${participantIdentity}:${source}:${publicationSid ?? "placeholder"}`
		})
		.join("|")

	useEffect(() => {
		if (!focusTrack) return
		const matchingTrack = tracks.find(track => isSameTrack(track, focusTrack))
		if (!matchingTrack) {
			if (tracks.length > 0) layoutContext.pin.dispatch?.({ msg: "clear_pin" })
			return
		}
		if (!isTrackReference(focusTrack) && isTrackReference(matchingTrack)) {
			layoutContext.pin.dispatch?.({ msg: "set_pin", trackReference: matchingTrack })
		}
	}, [focusTrack, layoutContext.pin, tracks])

	return (
		<LayoutContextProvider value={layoutContext}>
			<div className="lk-video-conference relative flex h-full min-h-0 max-w-full min-w-0 flex-1 flex-col overflow-hidden">
				<div className="lk-video-conference-inner flex h-full min-h-0 max-w-full min-w-0 flex-1 flex-col overflow-hidden">
					<div className="relative flex min-h-0 max-w-full min-w-0 flex-1 flex-col overflow-hidden">
						{focusTrack ? (
							<div className="lk-focus-layout-wrapper flex !h-auto min-h-0 w-full flex-1 overflow-hidden">
								{carouselTracks.length > 0 ? (
									<FocusLayoutContainer className="h-full min-h-0 w-full [&>.lk-participant-tile]:h-full [&>.lk-participant-tile]:min-h-0 [&>.lk-participant-tile]:w-full">
										<CarouselLayout tracks={carouselTracks}>
											<ParticipantTile />
										</CarouselLayout>
										<FocusLayout trackRef={focusTrack} />
									</FocusLayoutContainer>
								) : (
									<FocusLayout trackRef={focusTrack} className="h-full min-h-0 w-full" />
								)}
							</div>
						) : (
							<div className="lk-grid-layout-wrapper flex min-h-0 flex-1 flex-col overflow-hidden">
								<GridLayout
									key={trackKey}
									tracks={tracks}
									className="!h-full min-h-0 flex-1 [&_.lk-participant-tile]:h-full [&_.lk-participant-tile]:min-h-0"
								>
									<ParticipantTile />
								</GridLayout>
							</div>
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
