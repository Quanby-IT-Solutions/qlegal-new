import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { Appointment } from "@repo/contracts"

import { ClientAppointmentCard } from "./client-appointment-card"

vi.mock("./appointment-quote-payment-hold-notice", () => ({
	AppointmentQuotePaymentHoldNotice: () => null,
}))

vi.mock("./client-cancel-appointment-button", () => ({
	ClientCancelAppointmentButton: () => null,
}))

function appointment(overrides: Partial<Appointment> = {}): Appointment {
	return {
		id: "apt_123",
		clientId: "client_123",
		clientName: "Maya Cruz",
		enpId: "enp_123",
		enpName: "Atty. Reyes",
		title: "Document notarization",
		description: null,
		status: "confirmed",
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
		quoteSentAt: null,
		quoteNotes: null,
		quoteTotalPhp: null,
		bookingPaymentMethod: "online",
		confirmedAt: "2026-08-10T10:00:00.000Z",
		documentsCount: 1,
		canStart: false,
		canRejoin: false,
		enbSigningStatus: "not_started",
		enbSigningStartedAt: null,
		enbSigningCompletedAt: null,
		refundRequestStatus: null,
		releasedPaymentCredit: null,
		appliedSavedPaymentCredit: null,
		createdAt: new Date("2026-08-10T09:00:00.000Z"),
		updatedAt: new Date("2026-08-10T09:00:00.000Z"),
		...overrides,
	}
}

describe("ClientAppointmentCard", () => {
	it("stacks the disabled join tooltip title above the body copy", async () => {
		render(<ClientAppointmentCard appointment={appointment()} kycVerified layout="grid" />)

		await userEvent.hover(screen.getByRole("button", { name: "Join meeting" }))

		const title = await screen.findByText("Waiting for your notary to start")
		const tooltip = title.closest('[data-slot="tooltip-content"]')

		expect(tooltip).not.toBeNull()
		await waitFor(() => expect(tooltip).toHaveClass("flex-col", "items-start"))
		expect(
			screen.getByText("The Join button will unlock as soon as the meeting is opened.")
		).toBeVisible()
	})
})
