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

vi.mock("./appointment-enp-change-request-panel", () => ({
	AppointmentEnpChangeRequestPanel: () => <div>Lawyer Change Requested</div>,
}))

vi.mock("./booking-quote-review-dialog", () => ({
	BookingQuoteReviewDialog: ({ open }: { open: boolean }) =>
		open ? <div aria-label="Review notary quote" role="dialog" /> : null,
}))

vi.mock("./appointment-payment-receipt-disclosure", () => ({
	AppointmentPaymentReceiptDisclosure: () => null,
}))

const reviewStatus = vi.hoisted(() => ({
	value: { canRate: false, ratedValue: null as number | null },
}))

vi.mock("@/features/enp-reviews/hooks/enp-reviews.hooks", () => ({
	useEnpReviewStatus: () => reviewStatus.value,
}))

vi.mock("@/features/notary-directory/components/rate-notary-dialog", () => ({
	RateNotaryDialog: ({ open }: { open: boolean }) =>
		open ? <div aria-label="Rate your notary" role="dialog" /> : null,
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
		activeReassignmentProposal: null,
		expectedSessionSignerCount: 2,
		sessionSignerRoles: ["enp", "principal"],
		createdAt: new Date("2026-08-10T09:00:00.000Z"),
		updatedAt: new Date("2026-08-10T09:00:00.000Z"),
		...overrides,
	}
}

describe("ClientAppointmentCard", () => {
	it("stacks the disabled start tooltip title above the body copy", async () => {
		render(<ClientAppointmentCard appointment={appointment()} kycVerified layout="grid" />)

		await userEvent.hover(screen.getByRole("button", { name: "Start REN" }))

		const title = await screen.findByText("Not open yet")
		const tooltip = title.closest('[data-slot="tooltip-content"]')

		expect(tooltip).not.toBeNull()
		await waitFor(() => expect(tooltip).toHaveClass("flex-col", "items-start"))
		expect(
			screen.getByText(
				/You can start shortly before the scheduled meeting time\. If your notary has not joined within 10 minutes after you start, you may cancel as a notary no-show\./
			)
		).toBeVisible()
	})

	it("shows the ENP change panel before wallet credit notice on pending reassignment", () => {
		render(
			<ClientAppointmentCard
				appointment={appointment({
					status: "cancelled",
					activeReassignmentProposal: {
						id: "proposal-1",
						appointmentId: "apt_123",
						originalEnpUserId: "enp_123",
						originalEnpName: "Atty. Reyes",
						proposedEnpUserId: "enp_456",
						proposedEnpName: "Atty. Santos",
						status: "pending",
						secretaryNote: "Atty. Santos can take the appointment.",
						clientDecisionReason: null,
						acceptedReplacementAppointmentId: null,
						decidedAt: null,
						expiresAt: null,
						createdAt: "2026-09-03T00:00:00.000Z",
						updatedAt: "2026-09-03T00:00:00.000Z",
					},
				})}
				kycVerified
			/>
		)

		expect(screen.getByText("Lawyer Change Requested")).toBeVisible()
	})

	it("shows quote review action for appointments waiting on client payment", async () => {
		render(
			<ClientAppointmentCard
				appointment={appointment({
					status: "quote_sent",
					quoteSentAt: "2026-08-10T10:00:00.000Z",
					quoteTotalPhp: 1500,
					bookingPaymentMethod: null,
					confirmedAt: null,
				})}
				kycVerified
			/>
		)

		const reviewQuoteButtons = screen.getAllByRole("button", { name: "Review quote" })
		expect(reviewQuoteButtons.length).toBeGreaterThan(0)

		await userEvent.click(reviewQuoteButtons[0]!)

		expect(screen.getByRole("dialog", { name: "Review notary quote" })).toBeVisible()
	})

	it("links each card to the focused appointment page", () => {
		render(<ClientAppointmentCard appointment={appointment()} kycVerified />)

		const focusedLinks = screen.getAllByRole("link", { name: "View details" })

		expect(focusedLinks.length).toBeGreaterThan(0)
		for (const link of focusedLinks) {
			expect(link).toHaveAttribute("href", "/appointments/apt_123")
		}
	})

	it("offers Rate notary on an ended, unrated appointment", async () => {
		reviewStatus.value = { canRate: true, ratedValue: null }
		render(
			<ClientAppointmentCard
				appointment={appointment({ status: "ended" })}
				kycVerified
				layout="grid"
			/>
		)

		const rateButtons = screen.getAllByRole("button", { name: "Rate notary" })
		await userEvent.click(rateButtons[0]!)

		expect(screen.getByRole("dialog", { name: "Rate your notary" })).toBeVisible()
		reviewStatus.value = { canRate: false, ratedValue: null }
	})

	it("shows the submitted rating instead of the Rate button", () => {
		reviewStatus.value = { canRate: false, ratedValue: 4 }
		render(
			<ClientAppointmentCard
				appointment={appointment({ status: "ended" })}
				kycVerified
				layout="grid"
			/>
		)

		expect(screen.queryByRole("button", { name: "Rate notary" })).not.toBeInTheDocument()
		expect(screen.getAllByText("Rated 4★").length).toBeGreaterThan(0)
		reviewStatus.value = { canRate: false, ratedValue: null }
	})

	it("shows a compact cancelled payment status without a booking CTA", () => {
		render(
			<ClientAppointmentCard
				appointment={appointment({
					status: "cancelled",
					declineReason: "Schedule conflict",
					cancelledBy: "enp",
					quoteTotalPhp: 37,
					releasedPaymentCredit: {
						amountPhp: 37,
						status: "on_hold",
						settlementStatus: "available",
						appliedToAppointmentId: null,
						appliedToAppointmentTitle: null,
					},
				})}
				kycVerified
			/>
		)

		expect(screen.getByText("Payment status")).toBeVisible()
		expect(screen.getByText(/available in your wallet/i)).toBeVisible()
		expect(screen.queryByText("saved for your next booking")).not.toBeInTheDocument()
		expect(screen.queryByText("How to use your credit")).not.toBeInTheDocument()
		expect(screen.queryByRole("link", { name: "Book appointment" })).not.toBeInTheDocument()
	})
})
