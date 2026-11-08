import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Appointment, MeetingRecording } from "@repo/contracts"

import { ClientTransactionsContent } from "./client-transactions-content"

const nav = vi.hoisted(() => ({
	replace: vi.fn(),
	searchParams: new URLSearchParams(),
}))

const recordingsQuery = vi.hoisted(() => ({
	calls: 0,
	current: {
		data: [] as MeetingRecording[],
		isPending: false,
		isError: false,
		dataUpdatedAt: 0,
	},
}))

const files = vi.hoisted(() => ({
	openReviewFile: vi.fn(),
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
	usePathname: () => "/book-appointments",
	useSearchParams: () => nav.searchParams,
}))

vi.mock("@/services/orpc/client", () => ({ orpcClient: {} }))
vi.mock("@/features/recordings/api/recordings.hooks", () => ({
	useAllMeetingRecordingsQuery: () => {
		recordingsQuery.calls += 1
		return recordingsQuery.current
	},
}))
vi.mock("@/features/document-review/lib/review-file-actions", () => ({
	openReviewFile: files.openReviewFile,
	downloadReviewFile: vi.fn(),
}))
vi.mock("@/features/document-review/api/document-review.hooks", () => ({
	useCancelDocumentReviewRequestMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))
vi.mock("./transaction-directories", () => ({
	FindLawyerDirectory: () => null,
	FindNotaryDirectory: () => null,
}))
vi.mock("./transactions-calendar", () => ({ TransactionsCalendar: () => null }))
vi.mock("./book-notarization-booking-quotes", () => ({
	BookNotarizationBookingQuotes: () => null,
}))
vi.mock("./book-notarization-page-actions", () => ({
	BookNotarizationPageActions: () => null,
}))
vi.mock("@/features/appointments/components/principal-ien-signing-content", () => ({
	PrincipalIenSigningContent: () => null,
}))
vi.mock("@/features/appointments/components/client-cancel-appointment-button", () => ({
	ClientCancelAppointmentButton: () => null,
}))
vi.mock("@/features/appointments/components/appointment-payment-receipt-disclosure", () => ({
	AppointmentPaymentReceiptDisclosure: () => <div>Payment receipt</div>,
}))
vi.mock("@/features/document-review/components/landing-upload-resume-handler", () => ({
	LandingUploadResumeHandler: () => null,
}))
vi.mock("@/features/guided-tours/components/principal-book-notarization-guides-menu", () => ({
	PrincipalBookNotarizationGuidesMenu: () => null,
}))
vi.mock("@/features/guided-tours/components/ren-principal-session-demo", () => ({
	RenPrincipalSessionDemo: () => null,
}))

function recording(overrides: Partial<MeetingRecording> = {}): MeetingRecording {
	return {
		id: "rec_1",
		appointmentId: "apt_1",
		appointmentTitle: "Deed of Sale",
		fileObjectId: "file-exact",
		mimeType: "video/mp4",
		linkedAt: "2026-05-01T00:00:00.000Z",
		fileName: "session.mp4",
		accessUntil: "2099-01-01T00:00:00.000Z",
		...overrides,
	}
}

function endedAppointment(overrides: Partial<Appointment> = {}): Appointment {
	return {
		id: "apt_1",
		title: "Deed of Sale",
		status: "ended",
		sessionMode: "remote",
		appointmentPurpose: "notarization",
		enbSigningStatus: "completed",
		enpName: "Atty. Santos",
		scheduledAt: "2026-10-21T02:00:00.000Z",
		clientRecordingRequested: true,
		enpRecordingRequested: true,
		...overrides,
	} as Appointment
}

function renderTransactions(appointment: Appointment) {
	recordingsQuery.calls = 0
	return render(
		<ClientTransactionsContent
			appointments={[appointment]}
			uploads={[]}
			loading={false}
			pendingPrincipalCount={0}
			viewerId="client_1"
			onViewDetails={vi.fn()}
		/>
	)
}

function viewButtons() {
	return screen.queryAllByRole("button", { name: "View Recording" })
}

describe("client transaction recording actions", () => {
	beforeEach(() => {
		recordingsQuery.calls = 0
		recordingsQuery.current = {
			data: [],
			isPending: false,
			isError: false,
			dataUpdatedAt: 0,
		}
		files.openReviewFile.mockReset()
		files.openReviewFile.mockResolvedValue(undefined)
	})

	it("shows No recording in both layouts when the asset list is empty, even if both opt-in flags are set", () => {
		renderTransactions(endedAppointment())

		expect(screen.getAllByText("No recording")).toHaveLength(2)
		expect(viewButtons()).toHaveLength(0)
		expect(screen.getAllByRole("button", { name: "Download Notarized Document" })).toHaveLength(2)
		expect(recordingsQuery.calls).toBe(1)
	})

	it("shows No recording in both layouts when a pending recording has not produced an asset", () => {
		recordingsQuery.current.data = []
		renderTransactions(endedAppointment())

		expect(screen.getAllByText("No recording")).toHaveLength(2)
		expect(viewButtons()).toHaveLength(0)
	})

	it("shows No recording in both layouts when a failed recording left no asset", () => {
		recordingsQuery.current.data = []
		renderTransactions(endedAppointment())

		expect(screen.getAllByText("No recording")).toHaveLength(2)
		expect(viewButtons()).toHaveLength(0)
	})

	it("opens the newest open asset from both layouts when both opt-in flags are false", () => {
		recordingsQuery.current.data = [
			recording({
				fileObjectId: "file-older",
				linkedAt: "2026-04-01T00:00:00.000Z",
			}),
			recording({
				id: "rec_2",
				fileObjectId: "file-exact",
				linkedAt: "2026-05-20T00:00:00.000Z",
			}),
		]
		renderTransactions(
			endedAppointment({
				clientRecordingRequested: false,
				enpRecordingRequested: false,
			})
		)

		const buttons = screen.getAllByRole("button", { name: "View Recording" })
		expect(buttons).toHaveLength(2)
		for (const button of buttons) fireEvent.click(button)

		expect(files.openReviewFile).toHaveBeenCalledTimes(2)
		expect(files.openReviewFile).toHaveBeenNthCalledWith(1, "file-exact")
		expect(files.openReviewFile).toHaveBeenNthCalledWith(2, "file-exact")
		expect(screen.getAllByRole("button", { name: "Download Notarized Document" })).toHaveLength(2)
		expect(recordingsQuery.calls).toBe(1)
	})

	it("keeps the recording slot non-actionable while the list is loading", () => {
		recordingsQuery.current = {
			data: [recording()],
			isPending: true,
			isError: false,
			dataUpdatedAt: 0,
		}
		renderTransactions(endedAppointment())

		const notices = screen.getAllByText("Checking recording")
		expect(notices).toHaveLength(2)
		for (const notice of notices) {
			expect(notice.tagName).toBe("SPAN")
			expect(notice.closest("button")).toBeNull()
		}
		expect(viewButtons()).toHaveLength(0)
		expect(screen.queryByText("No recording")).not.toBeInTheDocument()
		expect(screen.getAllByRole("button", { name: "Download Notarized Document" })).toHaveLength(2)
	})

	it("keeps the recording slot non-actionable when the list request fails", () => {
		recordingsQuery.current = {
			data: [recording()],
			isPending: false,
			isError: true,
			dataUpdatedAt: 0,
		}
		renderTransactions(endedAppointment())

		expect(screen.getAllByText("Recording status unavailable")).toHaveLength(2)
		expect(viewButtons()).toHaveLength(0)
		expect(files.openReviewFile).not.toHaveBeenCalled()
	})

	it("shows Recording access ended in both layouts when the chosen asset is expired", () => {
		recordingsQuery.current.data = [
			recording({
				fileObjectId: "file-older-open",
				linkedAt: "2026-04-01T00:00:00.000Z",
				accessUntil: "2099-01-01T00:00:00.000Z",
			}),
			recording({
				id: "rec_2",
				fileObjectId: "file-newest-expired",
				linkedAt: "2026-05-20T00:00:00.000Z",
				accessUntil: "2020-01-01T00:00:00.000Z",
			}),
		]
		renderTransactions(endedAppointment())

		expect(screen.getAllByText("Recording access ended")).toHaveLength(2)
		expect(viewButtons()).toHaveLength(0)
		expect(files.openReviewFile).not.toHaveBeenCalled()
		expect(screen.getAllByRole("button", { name: "Download Notarized Document" })).toHaveLength(2)
	})

	it("leaves an in-person notarization without a recording slot", () => {
		recordingsQuery.current.data = [recording()]
		renderTransactions(endedAppointment({ sessionMode: "in_person" }))

		expect(viewButtons()).toHaveLength(0)
		expect(screen.queryByText("No recording")).not.toBeInTheDocument()
		expect(screen.queryByText("Recording access ended")).not.toBeInTheDocument()
		expect(screen.queryByText("Recording status unavailable")).not.toBeInTheDocument()
		expect(screen.getAllByRole("button", { name: "Download Notarized Document" })).toHaveLength(2)
	})
})
