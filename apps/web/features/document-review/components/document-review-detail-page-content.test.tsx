import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Appointment, DocumentReviewRequest } from "@repo/contracts"

import { DocumentReviewDetailPageContent } from "./document-review-detail-page-content"

const requestFixture: DocumentReviewRequest = {
	id: "review_123",
	clientId: "client_123",
	clientName: "Maya Cruz",
	clientEmail: "maya@example.com",
	enpId: "enp_123",
	enpName: "Atty. Reyes",
	title: "Affidavit",
	note: "Need notarization.",
	notarizationType: "acknowledgment",
	sessionMode: "remote",
	signingMode: "live",
	appointmentPurpose: "notarization",
	status: "quote_sent",
	proposedSlots: [],
	rejectionReason: null,
	declineReason: null,
	quoteSentAt: "2026-09-04T01:00:00.000Z",
	quoteNotes: "Ready for payment.",
	quoteProposedSlots: [],
	requiresQuoteAvailabilitySlots: false,
	quoteScheduledAt: null,
	quoteDurationMinutes: null,
	quoteTotalPhp: 1500,
	quoteAppointmentId: "apt_quote",
	approvedAppointmentId: null,
	childAppointmentIds: [],
	approvedPath: null,
	activeQuicksignProjectId: null,
	quicksignQueue: null,
	notarizationComplete: false,
	expectedSessionSignerCount: 2,
	sessionSignerRoles: ["enp", "principal"],
	sessionSignerSlots: [],
	clientRecordingRequested: false,
	enpRecordingRequested: true,
	respondedAt: null,
	files: [
		{
			fileObjectId: "file_123",
			displayName: "affidavit.pdf",
			documentType: "Affidavit",
			mimeType: "application/pdf",
			sizeBytes: 1024,
			sortOrder: 0,
			notarizationType: "acknowledgment",
			feePhp: 1500,
			edstCount: 0,
			signingMode: "live",
			expectedSessionSignerCount: 2,
			sessionSignerRoles: ["enp", "principal"],
			sessionSignerSlots: [],
			enpDocumentTypeId: null,
			quicksignProjectId: null,
			createdAt: "2026-09-04T00:00:00.000Z",
		},
	],
	createdAt: "2026-09-04T00:00:00.000Z",
	updatedAt: "2026-09-04T01:00:00.000Z",
}

let requestData = requestFixture
let profileData: unknown = { role: "user" }
let appointmentData: Appointment | undefined
const appointmentRefetchMock = vi.fn()
const refetchMock = vi.fn()
const socketHandlers = new Map<string, (payload: never) => void>()

vi.mock("@/features/document-review/api/document-review.hooks", () => ({
	useCancelDocumentReviewRequestMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
	useClaimDocumentReviewRequestMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
	useDocumentReviewRequestQuery: () => ({
		data: requestData,
		isPending: false,
		isError: false,
		refetch: refetchMock,
	}),
}))

vi.mock("@/services/ws/ws-client", () => ({
	subscribeQlegalEvent: vi.fn((event: string, handler: (payload: never) => void) => {
		socketHandlers.set(event, handler)
		return () => socketHandlers.delete(event)
	}),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({ data: profileData }),
}))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAppointmentQuery: () => ({
		data: appointmentData,
		refetch: appointmentRefetchMock,
	}),
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: vi.fn() }),
}))

vi.mock("./document-review-quote-dialog", () => ({
	DocumentReviewQuoteDialog: ({ open }: { open: boolean }) =>
		open ? <div role="dialog">Quote dialog</div> : null,
}))

vi.mock("./send-review-quote-dialog", () => ({
	SendReviewQuoteDialog: ({ open }: { open: boolean }) =>
		open ? <div role="dialog">Send quote dialog</div> : null,
}))

vi.mock("./split-ren-child-meeting-actions", () => ({
	SplitRenChildMeetingActions: ({
		childAppointmentIds,
	}: {
		childAppointmentIds: string[]
	}) => (
		<div data-testid="split-ren-actions">
			{childAppointmentIds.map((id, index) => (
				<a key={id} href={`/appointments/${id}/lobby`}>
					{index === 0 ? "Start Client meeting" : `Start Witness ${index} meeting`}
				</a>
			))}
		</div>
	),
}))

describe("DocumentReviewDetailPageContent", () => {
	beforeEach(() => {
		requestData = requestFixture
		profileData = { role: "user" }
		appointmentData = undefined
		refetchMock.mockReset()
		appointmentRefetchMock.mockReset()
		socketHandlers.clear()
	})

	it("renders a focused upload page with the current quote action", () => {
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByRole("heading", { name: "Affidavit" })).toBeVisible()
		expect(screen.getAllByText("Atty. Reyes").length).toBeGreaterThan(0)
		expect(screen.getByText("affidavit.pdf")).toBeVisible()
		expect(screen.getByRole("button", { name: "Review quote" })).toBeVisible()
		expect(screen.getByText("Yes — ENP only")).toBeVisible()
	})

	it("shows waiting for ENP after payment instead of an appointment handoff", () => {
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: "apt_123",
		}
		appointmentData = {
			id: "apt_123",
			status: "confirmed",
			canRejoin: false,
		} as Appointment

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByText("Waiting for ENP to start")).toBeVisible()
		expect(screen.queryByRole("link", { name: "View appointment" })).not.toBeInTheDocument()
		expect(screen.queryByRole("link", { name: "Open session" })).not.toBeInTheDocument()
	})

	it("shows start meeting for the assigned ENP after payment", () => {
		profileData = { id: "enp_123", role: "enp" }
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: "apt_123",
			quoteScheduledAt: "2026-09-10T06:00:00.000Z",
		}
		appointmentData = {
			id: "apt_123",
			status: "confirmed",
			scheduledAt: "2026-09-10T06:00:00.000Z",
			canStart: true,
			canRejoin: false,
		} as Appointment

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByRole("link", { name: "Start meeting" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
		expect(screen.getByText("Schedule")).toBeVisible()
		expect(screen.getByText(/Meeting scheduled for/i)).toBeVisible()
		expect(screen.queryByRole("link", { name: "View appointment" })).not.toBeInTheDocument()
		expect(screen.queryByText("Waiting for ENP to start")).not.toBeInTheDocument()
	})

	it("disables start meeting until the scheduled window opens", () => {
		profileData = { id: "enp_123", role: "enp" }
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: "apt_123",
			quoteScheduledAt: "2026-09-10T06:00:00.000Z",
		}
		appointmentData = {
			id: "apt_123",
			status: "confirmed",
			scheduledAt: "2026-09-10T06:00:00.000Z",
			canStart: false,
			canRejoin: false,
		} as Appointment

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByRole("button", { name: "Start meeting" })).toBeDisabled()
		expect(screen.getByRole("link", { name: "Prepare lobby" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
	})

	it("shows per-signer start actions instead of parent Start when children exist", () => {
		profileData = { id: "enp_123", role: "enp" }
		const clientAt = "2026-09-10T08:00:00.000Z"
		const witnessAt = "2026-09-12T08:00:00.000Z"
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: "apt_parent",
			childAppointmentIds: ["apt_child_1", "apt_child_2"],
			quoteScheduledAt: clientAt,
			sessionSignerSlots: [
				{ role: "enp", scheduledAt: clientAt },
				{ role: "principal", scheduledAt: clientAt },
				{ role: "witness", scheduledAt: witnessAt },
			],
		}
		appointmentData = {
			id: "apt_parent",
			status: "confirmed",
			scheduledAt: clientAt,
			canStart: false,
			canRejoin: false,
		} as Appointment

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.queryByRole("link", { name: "Start meeting" })).not.toBeInTheDocument()
		expect(screen.getByTestId("split-ren-actions")).toBeVisible()
		expect(screen.getByText(/Separate signer meetings are scheduled below/i)).toBeVisible()
		expect(screen.getByRole("link", { name: "Start Client meeting" })).toHaveAttribute(
			"href",
			"/appointments/apt_child_1/lobby"
		)
	})

	it("shows join meeting for the principal once the ENP starts", () => {
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: "apt_123",
		}
		appointmentData = {
			id: "apt_123",
			status: "in_session",
			canRejoin: true,
		} as Appointment

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		expect(screen.getByRole("link", { name: "Join meeting" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
		expect(screen.queryByText("Waiting for ENP to start")).not.toBeInTheDocument()
	})

	it("refetches the approved appointment when its websocket update arrives", () => {
		requestData = {
			...requestFixture,
			status: "approved",
			approvedPath: "meeting",
			approvedAppointmentId: "apt_123",
		}
		appointmentData = {
			id: "apt_123",
			status: "confirmed",
			canRejoin: false,
		} as Appointment

		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		socketHandlers.get("appointments:updated")?.({
			appointmentId: "apt_123",
			status: "in_session",
		} as never)

		expect(appointmentRefetchMock).toHaveBeenCalledTimes(1)

		socketHandlers.get("appointments:updated")?.({
			appointmentId: "other_apt",
			status: "in_session",
		} as never)

		expect(appointmentRefetchMock).toHaveBeenCalledTimes(1)
	})

	it("refetches the focused upload when its websocket update arrives", () => {
		render(<DocumentReviewDetailPageContent reviewRequestId="review_123" />)

		socketHandlers.get("document-review:updated")?.({
			reviewRequestId: "review_123",
			status: "quote_sent",
		} as never)

		expect(refetchMock).toHaveBeenCalledTimes(1)

		socketHandlers.get("document-review:updated")?.({
			reviewRequestId: "other_review",
			status: "quote_sent",
		} as never)

		expect(refetchMock).toHaveBeenCalledTimes(1)
	})
})
