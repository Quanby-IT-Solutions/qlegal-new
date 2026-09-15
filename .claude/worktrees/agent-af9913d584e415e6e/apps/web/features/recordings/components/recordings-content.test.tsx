import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { RecordingsContent } from "./recordings-content"

vi.mock("@/features/recordings/api/recordings.hooks", () => ({
	useAllMeetingRecordingsQuery: () => ({ data: [], isLoading: false, isError: false }),
	useDeleteMeetingRecordingGlobalMutation: () => ({
		isPending: false,
		variables: undefined,
		mutateAsync: vi.fn(),
	}),
}))

describe("RecordingsContent", () => {
	it("explains the recording duration, consent notice, and extension cost", () => {
		render(<RecordingsContent />)

		expect(screen.getByRole("heading", { name: "Recordings" })).toBeInTheDocument()
		expect(
			screen.getByText(
				"Each REN appointment includes up to 30 minutes of continuous recording, automatically saved when the ENP ends the session. At the start, all signers are informed by the ENP that video recording and screen sharing will begin. Additional 30-minute recording extensions are available for 1 QRedits each."
			)
		).toBeInTheDocument()
	})
})
