import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { RecordingsContent } from "./recordings-content"

const profile = vi.hoisted(() => ({ data: undefined as unknown }))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => profile,
}))

vi.mock("@/features/recordings/api/recordings.hooks", () => ({
	useAllMeetingRecordingsQuery: () => ({ data: [], isLoading: false, isError: false }),
	useDeleteMeetingRecordingGlobalMutation: () => ({
		isPending: false,
		variables: undefined,
		mutateAsync: vi.fn(),
	}),
	useMyRecordingAccessExtensionsQuery: () => ({
		data: { items: [] },
		isLoading: false,
		isError: false,
	}),
	useCreateRecordingAccessExtensionMutation: () => ({
		isPending: false,
		mutateAsync: vi.fn(),
		reset: vi.fn(),
	}),
	useSubmitRecordingAccessExtensionProofMutation: () => ({
		isPending: false,
		mutateAsync: vi.fn(),
	}),
	useCancelRecordingAccessExtensionMutation: () => ({
		isPending: false,
		mutateAsync: vi.fn(),
	}),
}))

vi.mock("@/features/recordings/components/extend-recording-access-dialog", () => ({
	ExtendRecordingAccessDialog: () => null,
}))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAppointmentsQuery: () => ({ data: undefined, isPending: false }),
	selectAppointmentList: () => undefined,
}))

describe("RecordingsContent", () => {
	/**
	 * The charges are the part an ENP comes back to check — a signer opting in costs them a
	 * Qredit, and so does opting in themselves. A single paragraph buried all of it.
	 */
	it("explains recording opt-in Qredit charges", async () => {
		profile.data = { role: "enp" }
		render(<RecordingsContent />)

		expect(screen.getByRole("heading", { name: "Session Recordings" })).toBeInTheDocument()
		expect(
			screen.getByText(
				"Each REN appointment may include continuous video and screen-sharing recording, which is automatically saved when the ENP ends the session."
			)
		).toBeInTheDocument()
		expect(
			screen.getByText(
				"At the start of the session, the ENP chooses to record the session and informs all signers that recording and screen sharing will take place."
			)
		).toBeInTheDocument()

		await userEvent.click(screen.getByRole("button", { name: /learn more/i }))

		expect(screen.getByRole("heading", { name: "Qredit Charges" })).toBeInTheDocument()
		expect(screen.getByText("+1 Qredit if the client opts in to recording")).toBeInTheDocument()
		expect(screen.getByText("+1 Qredit if the ENP opts in to recording")).toBeInTheDocument()
		expect(
			screen.getByText(
				"Recording fees are fixed and do not depend on the duration of the recording."
			)
		).toBeInTheDocument()
	})

	/**
	 * Both sides can start a recording, and each tells the other. Showing a client the ENP's
	 * sentence would tell them someone else decides and that they will be informed — the
	 * opposite of what the control on their session does.
	 */
	it("tells each side who starts the recording and who is told", () => {
		profile.data = { role: "client" }
		const { unmount } = render(<RecordingsContent />)

		expect(
			screen.getByText(
				"At the start of the session, the Client/Principal chooses to record the session and informs the ENP that recording and screen sharing will take place."
			)
		).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /learn more/i })).not.toBeInTheDocument()
		expect(screen.queryByRole("heading", { name: "Qredit Charges" })).not.toBeInTheDocument()
		unmount()

		profile.data = { role: "enp" }
		render(<RecordingsContent />)

		expect(
			screen.getByText(
				"At the start of the session, the ENP chooses to record the session and informs all signers that recording and screen sharing will take place."
			)
		).toBeInTheDocument()
	})
})
