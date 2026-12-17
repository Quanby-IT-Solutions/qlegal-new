import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { format, parseISO } from "date-fns"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Appointment } from "@repo/contracts"

import { EDST_SESSION_START_BLOCKED_TITLE } from "@/features/edst/lib/edst-session-start-gate"

import { ClientAppointmentCard } from "./client-appointment-card"

const requesterOnly = vi.hoisted(() => ({ bookingClientRequesterOnly: false }))

vi.mock("../lib/use-appointment-requester-only", () => ({
	useAppointmentRequesterOnly: () => ({
		scope: requesterOnly.bookingClientRequesterOnly ? "all" : "none",
		bookingClientRequesterOnly: requesterOnly.bookingClientRequesterOnly,
		bookingClientMixedRequesterOnly: false,
	}),
}))

vi.mock("@/features/edst/api/edst.hooks", () => ({
	useSessionStartBlockedByEdst: () => false,
	useSessionStartBlockedByUnreviewedDetails: () => false,
}))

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

/** The guest-invite signing state polls attachments; these cards are not invitee rows. */
vi.mock("./ien-guest-session-status-card", () => ({
	useGuestInviteSigningState: (appointment: Appointment) =>
		appointment.status === "ended" || appointment.enbSigningStatus === "completed"
			? "notarized"
			: "sign",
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
	it("displays the ENP-selected schedule instead of the earliest signer time", () => {
		render(
			<ClientAppointmentCard
				appointment={appointment({
					scheduledAt: "2026-08-11T08:00:00.000Z",
					sessionSignerSlots: [
						{ role: "enp", scheduledAt: "2026-08-11T12:00:00.000Z" },
						{ role: "principal", scheduledAt: "2026-08-11T08:00:00.000Z" },
					],
				})}
				kycVerified
				layout="grid"
			/>
		)

		expect(
			screen.queryByText(format(parseISO("2026-08-11T08:00:00.000Z"), "MMM d, yyyy · h:mm a"))
		).not.toBeInTheDocument()
		expect(
			screen.getByText(format(parseISO("2026-08-11T12:00:00.000Z"), "MMM d, yyyy · h:mm a"))
		).toBeVisible()
	})

	it("gives a live in-person IEN booking a Join session link to the principal sign page", () => {
		render(
			<ClientAppointmentCard
				appointment={appointment({
					status: "in_session",
					sessionMode: "in_person",
					kind: "quicksign",
					canRejoin: true,
					canStart: false,
				})}
				kycVerified
				layout="grid"
			/>
		)

		expect(screen.getByRole("link", { name: "Join session" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/ien-sign?role=principal"
		)
	})

	it("keeps Join session off a live in-person IEN booking until identity is verified", () => {
		render(
			<ClientAppointmentCard
				appointment={appointment({
					status: "in_session",
					sessionMode: "in_person",
					kind: "quicksign",
					canRejoin: true,
				})}
				kycVerified={false}
				layout="grid"
			/>
		)

		expect(screen.queryByRole("link", { name: "Join session" })).not.toBeInTheDocument()
	})

	it("never disables Start REN for missing eDST details once the session window is open", () => {
		render(
			<ClientAppointmentCard
				appointment={appointment({ canStart: true })}
				kycVerified
				layout="grid"
			/>
		)

		expect(screen.getByRole("link", { name: "Start REN" })).toHaveAttribute(
			"href",
			"/appointments/apt_123/lobby"
		)
		expect(screen.queryByRole("button", { name: "Start REN" })).not.toBeInTheDocument()
		expect(screen.queryByText(EDST_SESSION_START_BLOCKED_TITLE)).not.toBeInTheDocument()
	})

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

	it("shows the ENP change panel on pending reassignment", () => {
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
		expect(screen.getByText(/platform fee and EDST are non-refundable/i)).toBeVisible()
		expect(screen.getByText(/not returned to your original payment method/i)).toBeVisible()
		expect(screen.queryByText(/available in your wallet/i)).not.toBeInTheDocument()
		expect(screen.queryByText("saved for your next booking")).not.toBeInTheDocument()
		expect(screen.queryByText("How to use your credit")).not.toBeInTheDocument()
		expect(screen.queryByRole("link", { name: "Book appointment" })).not.toBeInTheDocument()
	})
describe("\"I'm not a signer\" uploader on IEN bookings", () => {
		const liveInPersonIen = {
			status: "in_session" as const,
			sessionMode: "in_person" as const,
			kind: "quicksign" as const,
			canRejoin: true,
			canStart: false,
		}

		beforeEach(() => {
			requesterOnly.bookingClientRequesterOnly = false
		})

		it("shows Join session to the booking client who signs", () => {
			render(
				<ClientAppointmentCard appointment={appointment(liveInPersonIen)} kycVerified layout="grid" />
			)
			expect(screen.getByRole("link", { name: "Join session" })).toBeVisible()
		})

		it("hides Join session when the uploader ticked it on every document", () => {
			requesterOnly.bookingClientRequesterOnly = true
			render(
				<ClientAppointmentCard appointment={appointment(liveInPersonIen)} kycVerified layout="grid" />
			)
			expect(screen.queryByRole("link", { name: "Join session" })).not.toBeInTheDocument()
		})

		it("hides Open signing link on a hybrid in-person booking for that uploader", () => {
			const hybrid = appointment({
				status: "in_session" as const,
				sessionMode: "hybrid" as const,
				clientAppearanceMode: "in_person" as const,
				canRejoin: true,
			})
			render(<ClientAppointmentCard appointment={hybrid} kycVerified layout="grid" />)
			expect(screen.getByRole("link", { name: "Open signing link" })).toBeVisible()
			cleanup()

			requesterOnly.bookingClientRequesterOnly = true
			render(<ClientAppointmentCard appointment={hybrid} kycVerified layout="grid" />)
			expect(screen.queryAllByRole("link", { name: "Open signing link" })).toHaveLength(0)
		})
	})
})
