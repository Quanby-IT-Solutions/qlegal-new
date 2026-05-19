"use client"

import {
	ControlBar,
	GridLayout,
	LayoutContextProvider,
	ParticipantTile,
	useTracks,
} from "@livekit/components-react"
import { RoomEvent, Track } from "livekit-client"

export function MeetingVideoStage() {
	const tracks = useTracks(
		[
			{ source: Track.Source.Camera, withPlaceholder: true },
			{ source: Track.Source.ScreenShare, withPlaceholder: false },
		],
		{
			updateOnlyOn: [RoomEvent.ActiveSpeakersChanged],
			onlySubscribed: false,
		}
	)

	return (
		<LayoutContextProvider>
			<div className="lk-video-conference flex min-h-0 min-w-0 max-w-full flex-1 flex-col overflow-x-hidden">
				<div className="lk-video-conference-inner flex min-h-0 min-w-0 max-w-full flex-1 flex-col overflow-x-hidden">
					<div className="relative min-h-0 min-w-0 max-w-full flex-1 overflow-x-hidden">
						<div className="lk-grid-layout-wrapper h-full min-h-[240px] min-w-0 max-w-full overflow-x-hidden">
							<GridLayout tracks={tracks} className="h-full">
								<ParticipantTile />
							</GridLayout>
						</div>
					</div>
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
				</div>
			</div>
		</LayoutContextProvider>
	)
}
