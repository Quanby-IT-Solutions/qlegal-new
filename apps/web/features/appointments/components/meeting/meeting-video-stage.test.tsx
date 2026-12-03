import { render, screen } from "@testing-library/react"
import { Track } from "livekit-client"
import { describe, expect, it, vi } from "vitest"

import { MeetingVideoStage } from "./meeting-video-stage"

type StageTrack = {
	participant: { identity: string; name: string }
	source: Track.Source
	publication?: { trackSid: string }
}

let roomTracks: StageTrack[] = []

vi.mock("@livekit/components-react", () => ({
	useTracks: () => roomTracks,
	ParticipantTile: ({ trackRef }: { trackRef: StageTrack }) => (
		<div data-testid="participant-tile">
			<span>{trackRef.participant.name}</span>
			{trackRef.publication ? null : <span>Camera off</span>}
		</div>
	),
	ControlBar: () => <div data-testid="meeting-controls" />,
	useCreateLayoutContext: () => ({
		pin: { state: [], dispatch: () => undefined },
		widget: { state: {}, dispatch: () => undefined },
	}),
	usePinnedTracks: () => [],
	LayoutContextProvider: ({ children }: { children: import("react").ReactNode }) => <>{children}</>,
	useLocalParticipant: () => ({
		isCameraEnabled: true,
		isScreenShareEnabled: false,
		localParticipant: {
			setCameraEnabled: vi.fn(),
			setScreenShareEnabled: vi.fn(),
		},
	}),
}))

function cameraTrack(
	identity: string,
	name: string,
	publication?: { trackSid: string }
): StageTrack {
	return {
		participant: { identity, name },
		source: Track.Source.Camera,
		...(publication ? { publication } : {}),
	}
}

function renderStage() {
	return render(<MeetingVideoStage />)
}

describe("MeetingVideoStage joined participants", () => {
	it("shows three distinct names, keeps a camera placeholder, and updates on leave and rejoin", () => {
		roomTracks = [
			cameraTrack("user-chan", "Chan Asejo", { trackSid: "camera-chan" }),
			cameraTrack("user-von", "Von Belmonte", { trackSid: "camera-von" }),
			cameraTrack("user-corda", "Corda Bombita"),
		]
		const view = renderStage()

		expect(screen.getAllByTestId("participant-tile")).toHaveLength(3)
		expect(screen.getByText("Chan Asejo")).toBeInTheDocument()
		expect(screen.getByText("Von Belmonte")).toBeInTheDocument()
		expect(screen.getByText("Corda Bombita")).toBeInTheDocument()
		expect(screen.getAllByText("Camera off")).toHaveLength(1)
		expect(screen.getByTestId("meeting-controls")).toBeInTheDocument()

		roomTracks = roomTracks.filter(track => track.participant.identity !== "user-corda")
		view.rerender(<MeetingVideoStage />)

		expect(screen.getAllByTestId("participant-tile")).toHaveLength(2)
		expect(screen.queryByText("Corda Bombita")).not.toBeInTheDocument()
		expect(screen.queryByText("Camera off")).not.toBeInTheDocument()

		roomTracks = [...roomTracks, cameraTrack("user-corda", "Corda Bombita")]
		view.rerender(<MeetingVideoStage />)

		expect(screen.getAllByTestId("participant-tile")).toHaveLength(3)
		expect(screen.getByText("Corda Bombita")).toBeInTheDocument()
		expect(screen.getByText("Camera off")).toBeInTheDocument()
	})
})
