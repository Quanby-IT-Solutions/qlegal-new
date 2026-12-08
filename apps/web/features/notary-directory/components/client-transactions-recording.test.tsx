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
	usePathname: () => "/transactions",
	useSearchParams: () => nav.searchParams,
}))

vi.mock("@/services/orpc/client", () => ({ orpc: {}, orpcClient: {} }))
vi.mock("@/features/appointments/components/ien-guest-session-status-card", () => ({
	useGuestInviteSigningStates: () => new Map(),
}))
vi.mock("@/features/appointments/lib/use-booking-client-session-entry", () => ({
	useBookingClientSessionEntry: () => null,
}))
vi.mock("@/features/recordings/api/recordings.hooks", () => ({
	useAllMeetingRecordingsQuery: () => {
		recordingsQuery.calls += 1
		return recordingsQuery.current
	},
}))
vi.mock("@/features/document-review/lib/review-file-actions", () => ({
	openReviewFile: files.openReviewFile,
}))
vi.mock("@/features/document-review/api/document-review.hooks", () => ({
	useCancelDocumentReviewRequestMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))
vi.mock("@/features/notary-directory/components/transaction-directories", () => ({
	FindLawyerDirectory: () => null,
	FindNotaryDirectory: () => null,
}))
vi.mock("@/features/notary-directory/components/transactions-calendar", () => ({ TransactionsCalendar: () => null }))
vi.mock("@/features/notary-directory/components/book-notarization-booking-quotes", () => ({
	BookNotarizationBookingQuotes: () => null,
}))
vi.mock("@/features/notary-directory/components/book-notarization-page-actions", () => ({
	BookNotarizationPageActions: () => null,
}))
vi.mock("@/features/appointments/components/principal-ien-signing-content", () => ({
	PrincipalIenSigningContent: () => null,
}))
vi.mock("@/features/appointments/components/client-cancel-appointment-button", () => ({
	ClientCancelAppointmentButton: () => null,
}))
vi.mock("@/features/appointments/components/appointment-payment-receipt-disclosure", () => ({
	AppointmentPaymentReceiptDisclosure: () => null,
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

function actionButtons() {
	return screen.getAllByRole("button", { name: /^Actions for / })
}

function openFirstActionsMenu() {
	fireEvent.click(actionButtons()[0]!)
}

function openAllActionsMenus() {
	for (const button of actionButtons()) fireEvent.click(button)
}

function viewRecordingItems() {
	return screen.queryAllByRole("menuitem", { name: "View Recording" })
}

function downloadItems() {
	return screen.queryAllByRole("menuitem", { name: "Download Notarized Document" })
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

	it("omits View Recording from the Actions menu when there is no asset", () => {
		renderTransactions(endedAppointment())
		const renderCalls = recordingsQuery.calls

		expect(actionButtons()).toHaveLength(2)
		openAllActionsMenus()
		expect(viewRecordingItems()).toHaveLength(0)
		expect(downloadItems()).toHaveLength(0)
		expect(screen.queryByText("No recording")).not.toBeInTheDocument()
		// One list query per rendered layout; opening row menus never adds more.
		expect(renderCalls).toBeLessThanOrEqual(2)
		expect(recordingsQuery.calls).toBe(renderCalls)
	})

	it("omits View Recording while a pending recording has not produced an asset", () => {
		recordingsQuery.current.data = []
		renderTransactions(endedAppointment())

		openAllActionsMenus()
		expect(viewRecordingItems()).toHaveLength(0)
		expect(screen.queryByText("No recording")).not.toBeInTheDocument()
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
		const renderCalls = recordingsQuery.calls

		expect(actionButtons()).toHaveLength(2)
		openFirstActionsMenu()
		const first = screen.getByRole("menuitem", { name: "View Recording" })
		fireEvent.click(first)

		fireEvent.click(actionButtons()[1]!)
		const second = screen.getByRole("menuitem", { name: "View Recording" })
		fireEvent.click(second)

		expect(files.openReviewFile).toHaveBeenCalledTimes(2)
		expect(files.openReviewFile).toHaveBeenNthCalledWith(1, "file-exact")
		expect(files.openReviewFile).toHaveBeenNthCalledWith(2, "file-exact")
		openFirstActionsMenu()
		expect(
			screen.queryByRole("menuitem", { name: "Download Notarized Document" })
		).not.toBeInTheDocument()
		expect(renderCalls).toBeLessThanOrEqual(2)
		expect(recordingsQuery.calls).toBe(renderCalls)
	})

	it("keeps View Recording out of the menu while the list is loading", () => {
		recordingsQuery.current = {
			data: [recording()],
			isPending: true,
			isError: false,
			dataUpdatedAt: 0,
		}
		renderTransactions(endedAppointment())

		openAllActionsMenus()
		expect(viewRecordingItems()).toHaveLength(0)
		expect(screen.queryByText("Checking recording")).not.toBeInTheDocument()
		expect(screen.queryByText("No recording")).not.toBeInTheDocument()
		expect(downloadItems()).toHaveLength(0)
	})

	it("keeps View Recording out of the menu when the list request fails", () => {
		recordingsQuery.current = {
			data: [recording()],
			isPending: false,
			isError: true,
			dataUpdatedAt: 0,
		}
		renderTransactions(endedAppointment())

		openAllActionsMenus()
		expect(viewRecordingItems()).toHaveLength(0)
		expect(screen.queryByText("Recording status unavailable")).not.toBeInTheDocument()
		expect(files.openReviewFile).not.toHaveBeenCalled()
	})

	it("omits View Recording when the chosen asset is expired", () => {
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

		openAllActionsMenus()
		expect(viewRecordingItems()).toHaveLength(0)
		expect(screen.queryByText("Recording access ended")).not.toBeInTheDocument()
		expect(files.openReviewFile).not.toHaveBeenCalled()
		expect(downloadItems()).toHaveLength(0)
	})

	it("leaves an in-person notarization without a recording menu item", () => {
		recordingsQuery.current.data = [recording()]
		renderTransactions(endedAppointment({ sessionMode: "in_person" }))

		openAllActionsMenus()
		expect(viewRecordingItems()).toHaveLength(0)
		expect(screen.queryByText("No recording")).not.toBeInTheDocument()
		expect(screen.queryByText("Recording access ended")).not.toBeInTheDocument()
		expect(screen.queryByText("Recording status unavailable")).not.toBeInTheDocument()
		expect(downloadItems()).toHaveLength(0)
	})
})
