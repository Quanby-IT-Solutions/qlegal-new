import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { MeetingRecording } from "@repo/contracts"

import { RecordingsContent } from "./recordings-content"

const profile = vi.hoisted(() => ({ data: undefined as unknown }))
const recordings = vi.hoisted(() => ({ data: [] as MeetingRecording[] }))
const deleteRecording = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => profile,
}))

vi.mock("@/features/recordings/api/recordings.hooks", () => ({
	useAllMeetingRecordingsQuery: () => ({
		data: recordings.data,
		isLoading: false,
		isError: false,
	}),
	useDeleteMeetingRecordingGlobalMutation: () => ({
		isPending: false,
		variables: undefined,
		mutateAsync: deleteRecording,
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

vi.mock("@/features/recordings/components/recording-preview-dialog", () => ({
	RecordingPreviewDialog: () => null,
}))

vi.mock("@/features/profile/components/quanby-bank-accounts-list", () => ({
	QuanbyBankAccountsList: () => null,
}))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAppointmentsQuery: () => ({ data: undefined, isPending: false }),
	selectAppointmentList: () => undefined,
}))

vi.mock("@/env", () => ({
	env: { NEXT_PUBLIC_API_BASE_URL: "http://localhost:3001" },
}))

function availableRecording(overrides: Partial<MeetingRecording> = {}): MeetingRecording {
	return {
		id: "rec_1",
		appointmentId: "apt_1",
		appointmentTitle: "1AFFIDAVIT_OF_LOSS",
		fileObjectId: "file-1",
		mimeType: "video/mp4",
		linkedAt: "2026-10-26T09:30:00.000Z",
		fileName: "session.mp4",
		accessUntil: "2099-01-01T00:00:00.000Z",
		...overrides,
	}
}

describe("RecordingsContent", () => {
	/**
	 * The charges are the part an ENP comes back to check — a signer opting in costs them a
	 * Qredit, and so does opting in themselves. A single paragraph buried all of it.
	 */
	it("explains recording opt-in Qredit charges", async () => {
		profile.data = { role: "enp" }
		recordings.data = []
		render(<RecordingsContent />)

		expect(screen.getByRole("heading", { name: "Session Recordings" })).toBeInTheDocument()
		expect(
			screen.getByText(
				"Each REN appointment may include video and screen-sharing recordings (one or more segments), which are automatically saved when the ENP ends the session."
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
		recordings.data = []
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

	/**
	 * "Choose a recording" used to force the expired status filter, which hid Available rows
	 * until a full refresh reset state. The CTA must keep the library visible.
	 */
	it("keeps available recordings visible after choosing a recording", async () => {
		profile.data = { role: "client" }
		recordings.data = [availableRecording()]
		Element.prototype.scrollIntoView = vi.fn()

		render(<RecordingsContent />)

		expect(screen.getAllByText("1AFFIDAVIT_OF_LOSS").length).toBeGreaterThan(0)

		await userEvent.click(screen.getByRole("button", { name: "Choose a recording" }))

		expect(screen.getAllByText("1AFFIDAVIT_OF_LOSS").length).toBeGreaterThan(0)
		expect(screen.getByLabelText("Status")).toHaveValue("all")
		expect(screen.queryByText("No recordings match this search.")).not.toBeInTheDocument()
	})

	it("says an extension is per appointment and covers all of its recordings", () => {
		profile.data = { role: "client" }
		recordings.data = [availableRecording()]
		render(<RecordingsContent />)

		expect(screen.getAllByText(/One payment covers all of its recordings/).length).toBeGreaterThan(
			1
		)
		expect(screen.getByText(/per appointment/)).toBeInTheDocument()
		expect(screen.queryByText(/per\s+recording/)).not.toBeInTheDocument()
		expect(screen.getByText(/Select any recording of the appointment/)).toBeInTheDocument()
	})

	describe("deleting a recording", () => {
		async function openDeleteConfirm() {
			profile.data = { role: "client" }
			recordings.data = [availableRecording()]
			deleteRecording.mockClear()
			render(<RecordingsContent />)
			await userEvent.click(screen.getAllByRole("button", { name: /More actions for/ })[0]!)
			await userEvent.click(await screen.findByRole("menuitem", { name: "Delete" }))
		}

		it("asks for confirmation first and deletes nothing until confirmed", async () => {
			await openDeleteConfirm()

			expect(await screen.findByRole("alertdialog")).toBeInTheDocument()
			expect(screen.getByText("Delete this recording?")).toBeInTheDocument()
			expect(deleteRecording).not.toHaveBeenCalled()
		})

		it("deletes the chosen recording only after Delete is confirmed", async () => {
			await openDeleteConfirm()
			const dialog = await screen.findByRole("alertdialog")
			await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }))

			expect(deleteRecording).toHaveBeenCalledTimes(1)
			expect(deleteRecording).toHaveBeenCalledWith({
				appointmentId: "apt_1",
				fileObjectId: "file-1",
			})
		})

		it("keeps the recording when the confirmation is cancelled", async () => {
			await openDeleteConfirm()
			const dialog = await screen.findByRole("alertdialog")
			await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }))

			expect(deleteRecording).not.toHaveBeenCalled()
			expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
		})
	})
})
