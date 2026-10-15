import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { RecordingsContent } from "./recordings-content"

let mockRole: string | undefined

vi.mock("@/features/recordings/api/recordings.hooks", () => ({
	useAllMeetingRecordingsQuery: () => ({ data: [], isLoading: false, isError: false }),
	useDeleteMeetingRecordingGlobalMutation: () => ({
		isPending: false,
		variables: undefined,
		mutateAsync: vi.fn(),
	}),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useSessionBootstrapQuery: () => ({ data: { role: mockRole } }),
}))

describe("RecordingsContent", () => {
	it("explains recording opt-in Qredit charges for ENP viewers", () => {
		mockRole = "enp"
		render(<RecordingsContent />)

		expect(screen.getByRole("heading", { name: "Recordings" })).toBeInTheDocument()
		expect(
			screen.getByText(
				"At the start of the session, the ENP chooses to record the session and informs all signers that recording and screen sharing will take place.",
				{ exact: false }
			)
		).toBeInTheDocument()
		expect(screen.getByText("+1 Qredit if the client opts in to recording")).toBeInTheDocument()
		expect(screen.getByText("+1 Qredit if the ENP opts in to recording")).toBeInTheDocument()
	})

	it("explains recording opt-in Qredit charges for client viewers", () => {
		mockRole = "client"
		render(<RecordingsContent />)

		expect(
			screen.getByText(
				"At the start of the session, the Client/Principal chooses to record the session and informs the ENP that recording and screen sharing will take place.",
				{ exact: false }
			)
		).toBeInTheDocument()
	})
})
