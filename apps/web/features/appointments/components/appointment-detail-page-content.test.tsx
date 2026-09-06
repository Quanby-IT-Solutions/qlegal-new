import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Appointment } from "@repo/contracts"

import { AppointmentDetailPageContent } from "./appointment-detail-page-content"

const appointmentFixture: Appointment = {
	id: "apt_123",
	clientId: "client_123",
	clientName: "Maya Cruz",
	enpId: "enp_123",
	enpName: "Atty. Reyes",
	title: "Document notarization",
	description: null,
	status: "quote_sent",
	scheduledAt: "2026-08-11T10:00:00.000Z",
	durationMinutes: 30,
	location: null,
	isVirtual: true,
	meetingUrl: null,
	notes: null,
	notarizationType: "acknowledgment",
	sessionMode: "remote",
	appointmentPurpose: "notarization",
	kind: "standard",
	declineReason: null,
	cancelledBy: null,
	cancelReasonCode: null,
	quoteSentAt: "2026-08-10T10:00:00.000Z",
	quoteNotes: "Please review the quote.",
	quoteTotalPhp: 1500,
	bookingPaymentMethod: null,
	confirmedAt: null,
	documentsCount: 2,
	canStart: false,
	canRejoin: false,
	enbSigningStatus: "not_started",
	enbSigningStartedAt: null,
	enbSigningCompletedAt: null,
	refundRequestStatus: null,
	releasedPaymentCredit: null,
	appliedSavedPaymentCredit: null,
	activeReassignmentProposal: null,
	expectedSessionSignerCount: 2,
	sessionSignerRoles: ["enp", "principal"],
	createdAt: new Date("2026-08-10T09:00:00.000Z"),
	updatedAt: new Date("2026-08-10T09:00:00.000Z"),
}

let appointmentData = appointmentFixture
let profileData = {
	id: "client_123",
	identityStatus: "verified",
}

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAppointmentQuery: () => ({
		data: appointmentData,
		isPending: false,
		isError: false,
		refetch: vi.fn(),
	}),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({
		data: profileData,
	}),
}))

vi.mock("./appointment-quote-payment-hold-notice", () => ({
	AppointmentQuotePaymentHoldNotice: () => null,
}))

vi.mock("./client-cancel-appointment-button", () => ({
	ClientCancelAppointmentButton: () => null,
}))

vi.mock("./booking-quote-review-dialog", () => ({
	BookingQuoteReviewDialog: ({ open }: { open: boolean }) =>
		open ? <div aria-label="Review notary quote" role="dialog" /> : null,
}))

describe("AppointmentDetailPageContent", () => {
	beforeEach(() => {
		appointmentData = appointmentFixture
		profileData = {
			id: "client_123",
			identityStatus: "verified",
		}
	})

	it("renders a focused appointment page with the current quote action", async () => {
		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getByRole("heading", { name: "Document notarization" })).toBeVisible()
		expect(screen.getByText("Quote sent")).toBeVisible()
		expect(screen.getByText("Atty. Reyes")).toBeVisible()
		expect(screen.getByText("2 documents")).toBeVisible()

		await userEvent.click(screen.getByRole("button", { name: "Review quote" }))

		expect(screen.getByRole("dialog", { name: "Review notary quote" })).toBeVisible()
	})

	it("shows a waiting state instead of lobby access until the ENP starts", () => {
		appointmentData = {
			...appointmentFixture,
			status: "confirmed",
			quoteSentAt: null,
			confirmedAt: "2026-08-10T10:00:00.000Z",
			bookingPaymentMethod: "online",
			canRejoin: false,
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getByText("Waiting for ENP to start")).toBeVisible()
		expect(screen.queryByRole("link", { name: "Open lobby" })).not.toBeInTheDocument()
		expect(screen.queryByRole("link", { name: "Join meeting" })).not.toBeInTheDocument()
	})

	it("shows start meeting for the ENP on a paid confirmed appointment", () => {
		profileData = {
			id: "enp_123",
			identityStatus: "verified",
		}
		appointmentData = {
			...appointmentFixture,
			status: "confirmed",
			quoteSentAt: null,
			confirmedAt: "2026-08-10T10:00:00.000Z",
			bookingPaymentMethod: "online",
			canRejoin: false,
			canStart: true,
			scheduledAt: new Date().toISOString(),
			durationMinutes: 60,
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getByRole("link", { name: "Start meeting" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
		expect(screen.queryByText("Waiting for ENP to start")).not.toBeInTheDocument()
		expect(screen.queryByRole("link", { name: "Back to appointment list" })).not.toBeInTheDocument()
	})

	it("disables start meeting before the schedule window", () => {
		profileData = {
			id: "enp_123",
			identityStatus: "verified",
		}
		appointmentData = {
			...appointmentFixture,
			status: "confirmed",
			quoteSentAt: null,
			confirmedAt: "2026-08-10T10:00:00.000Z",
			bookingPaymentMethod: "online",
			canRejoin: false,
			canStart: false,
			scheduledAt: "2099-01-01T10:00:00.000Z",
			durationMinutes: 60,
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getByRole("button", { name: "Start meeting" })).toBeDisabled()
		expect(screen.getByRole("link", { name: "Prepare lobby" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
	})

	it("shows join meeting only after the session starts", () => {
		appointmentData = {
			...appointmentFixture,
			status: "in_session",
			quoteSentAt: null,
			confirmedAt: "2026-08-10T10:00:00.000Z",
			bookingPaymentMethod: "online",
			canRejoin: true,
		}

		render(<AppointmentDetailPageContent appointmentId="apt_123" />)

		expect(screen.getByRole("link", { name: "Join meeting" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
		expect(screen.queryByRole("link", { name: "Open lobby" })).not.toBeInTheDocument()
	})
})
