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
	it("explains recording opt-in Qredit charges", () => {
		render(<RecordingsContent />)

		expect(screen.getByRole("heading", { name: "Recordings" })).toBeInTheDocument()
		expect(
			screen.getByText(
				"Each REN appointment can include continuous recording, automatically saved when the ENP ends the session. At the start, all signers are informed by the ENP that video recording and screen sharing will begin. Session Qredits are charged at 1 Qredit per signer, plus 1 Qredit when the client opts into recording and 1 Qredit when the ENP opts into recording. Recording length does not change the fee."
			)
		).toBeInTheDocument()
	})
})
