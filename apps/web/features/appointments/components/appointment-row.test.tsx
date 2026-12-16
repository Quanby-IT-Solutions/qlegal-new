import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Appointment } from "@repo/contracts"

import { toRowAppointment } from "../lib/appointment-row-model"
import { AppointmentRow } from "./appointment-row"

vi.mock("@/features/edst/api/edst.hooks", () => ({
	useSessionStartBlockedByEdst: () => false,
	useSessionStartBlockedByUnreviewedDetails: () => false,
}))

vi.mock("./appointment-payment-receipt-disclosure", () => ({
	AppointmentPaymentReceiptDisclosure: () => null,
}))

const paymentStatusMock = vi.hoisted(() => ({
	data: undefined as
		| { externalPayment?: { proofStatus: "awaiting_proof" | "submitted" | "rejected" } | null }
		| undefined,
	enabledCalls: [] as boolean[],
}))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useSetQuotePaymentDeadlineMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useBookingQuotePaymentStatusQuery: (
		_id: string | undefined,
		options?: { enabled?: boolean }
	) => {
		paymentStatusMock.enabledCalls.push(options?.enabled === true)
		return { data: options?.enabled ? paymentStatusMock.data : undefined }
	},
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
		status: "in_session",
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
		canRejoin: true,
		enbSigningStatus: "not_started",
		enbSigningStartedAt: null,
		enbSigningCompletedAt: null,
		refundRequestStatus: null,
		releasedPaymentCredit: null,
		appliedSavedPaymentCredit: null,
		activeReassignmentProposal: null,
		expectedSessionSignerCount: 2,
		sessionSignerRoles: ["enp", "principal"],
		parentAppointmentId: null,
		childAppointmentIds: [],
		createdAt: new Date("2026-08-10T09:00:00.000Z"),
		updatedAt: new Date("2026-08-10T09:00:00.000Z"),
		...overrides,
	}
}

const noop = () => {}

describe("AppointmentRow", () => {
	it("shows Reschedule for in_session REN and calls onReschedule", async () => {
		const onReschedule = vi.fn()
		const row = toRowAppointment(appointment({ status: "in_session", sessionMode: "remote" }))

		render(
			<AppointmentRow
				appointment={row}
				onConfirm={noop}
				onSendQuote={noop}
				onCancel={noop}
				onJoinLobby={noop}
				onReschedule={onReschedule}
				kycVerified
				commissionBlocked={false}
			/>
		)

		const button = screen.getByRole("button", { name: "Reschedule" })
		expect(button).toBeVisible()
		await userEvent.click(button)
		expect(onReschedule).toHaveBeenCalledTimes(1)
		expect(onReschedule.mock.calls[0]?.[0]?.id).toBe("apt_123")
	})

	it("shows Reschedule for consultation and hides for ended and in-person", () => {
		const onReschedule = vi.fn()

		const { rerender } = render(
			<AppointmentRow
				appointment={toRowAppointment(
					appointment({
						status: "confirmed",
						sessionMode: "remote",
						appointmentPurpose: "consultation",
					})
				)}
				onConfirm={noop}
				onSendQuote={noop}
				onCancel={noop}
				onJoinLobby={noop}
				onReschedule={onReschedule}
				kycVerified
				commissionBlocked={false}
			/>
		)
		expect(screen.getByRole("button", { name: "Reschedule" })).toBeVisible()

		rerender(
			<AppointmentRow
				appointment={toRowAppointment(appointment({ status: "ended", sessionMode: "remote" }))}
				onConfirm={noop}
				onSendQuote={noop}
				onCancel={noop}
				onJoinLobby={noop}
				onReschedule={onReschedule}
				kycVerified
				commissionBlocked={false}
			/>
		)
		expect(screen.queryByRole("button", { name: "Reschedule" })).not.toBeInTheDocument()

		rerender(
			<AppointmentRow
				appointment={toRowAppointment(
					appointment({ status: "confirmed", sessionMode: "in_person" })
				)}
				onConfirm={noop}
				onSendQuote={noop}
				onCancel={noop}
				onJoinLobby={noop}
				onReschedule={onReschedule}
				kycVerified
				commissionBlocked={false}
			/>
		)
		expect(screen.queryByRole("button", { name: "Reschedule" })).not.toBeInTheDocument()
	})

	it("hides Start meeting when confirmed but canStart is false", () => {
		render(
			<AppointmentRow
				appointment={toRowAppointment(
					appointment({ status: "confirmed", canStart: false, canRejoin: false })
				)}
				onConfirm={noop}
				onSendQuote={noop}
				onCancel={noop}
				onJoinLobby={noop}
				onReschedule={noop}
				kycVerified
				commissionBlocked={false}
			/>
		)

		expect(screen.queryByRole("button", { name: "Start REN" })).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Reschedule" })).toBeVisible()
	})

	it("shows Start meeting when confirmed and canStart is true", () => {
		render(
			<AppointmentRow
				appointment={toRowAppointment(
					appointment({ status: "confirmed", canStart: true, canRejoin: false })
				)}
				onConfirm={noop}
				onSendQuote={noop}
				onCancel={noop}
				onJoinLobby={noop}
				onReschedule={noop}
				kycVerified
				commissionBlocked={false}
			/>
		)

		expect(screen.getByRole("button", { name: "Start REN" })).toBeVisible()
	})

	it("lets the ENP set a payment deadline while the client still owes the quote", () => {
		render(
			<AppointmentRow
				appointment={toRowAppointment(
					appointment({
						status: "quote_sent",
						quotePaymentChannel: "external",
						quoteTotalPhp: 1500,
						quoteSentAt: "2026-08-10T09:00:00.000Z",
					})
				)}
				onConfirm={noop}
				onSendQuote={noop}
				onCancel={noop}
				onJoinLobby={noop}
				kycVerified
				commissionBlocked={false}
			/>
		)

		expect(screen.getByText("Awaiting client payment")).toBeVisible()
		expect(screen.getByRole("button", { name: "Send payment notice" })).toBeVisible()
	})

	describe("appointment row external proof status", () => {
		beforeEach(() => {
			paymentStatusMock.data = undefined
			paymentStatusMock.enabledCalls = []
		})

		it("tells the ENP when the client submitted proof of payment", () => {
			paymentStatusMock.data = { externalPayment: { proofStatus: "submitted" } }
		render(
			<AppointmentRow
				appointment={toRowAppointment(
					appointment({
						status: "quote_sent",
						quotePaymentChannel: "external",
						quoteTotalPhp: 1500,
						quoteSentAt: "2026-08-10T09:00:00.000Z",
					})
				)}
				onConfirm={noop}
				onSendQuote={noop}
				onCancel={noop}
				onJoinLobby={noop}
				kycVerified
				commissionBlocked={false}
			/>
		)

			expect(screen.getByText("Client submitted proof of payment")).toBeVisible()
			expect(screen.queryByText("Awaiting client payment")).toBeNull()
		})

		it("keeps awaiting client payment after the ENP rejected the proof", () => {
			paymentStatusMock.data = { externalPayment: { proofStatus: "rejected" } }
		render(
			<AppointmentRow
				appointment={toRowAppointment(
					appointment({
						status: "quote_sent",
						quotePaymentChannel: "external",
						quoteTotalPhp: 1500,
						quoteSentAt: "2026-08-10T09:00:00.000Z",
					})
				)}
				onConfirm={noop}
				onSendQuote={noop}
				onCancel={noop}
				onJoinLobby={noop}
				kycVerified
				commissionBlocked={false}
			/>
		)

			expect(screen.getByText("Awaiting client payment")).toBeVisible()
			expect(screen.queryByText("Client submitted proof of payment")).toBeNull()
		})

		it("does not fetch payment status for quotes that are not paid directly to the ENP", () => {
			paymentStatusMock.data = { externalPayment: { proofStatus: "submitted" } }
		render(
			<AppointmentRow
				appointment={toRowAppointment(
					appointment({
						status: "quote_sent",
						quotePaymentChannel: "altpaynet",
						quoteTotalPhp: 1500,
						quoteSentAt: "2026-08-10T09:00:00.000Z",
					})
				)}
				onConfirm={noop}
				onSendQuote={noop}
				onCancel={noop}
				onJoinLobby={noop}
				kycVerified
				commissionBlocked={false}
			/>
		)

			expect(paymentStatusMock.enabledCalls).not.toContain(true)
			expect(screen.getByText("Awaiting client payment")).toBeVisible()
		})
	})
})

describe("appointment row cancellation reason", () => {
	it("shows the saved cancellation reason on cancelled rows", () => {
		render(
			<AppointmentRow
				appointment={toRowAppointment(
					appointment({
						status: "cancelled",
						declineReason: "Expensive",
						cancelledBy: "client",
						cancelReasonCode: "expensive",
					})
				)}
				onConfirm={noop}
				onSendQuote={noop}
				onCancel={noop}
				onJoinLobby={noop}
				kycVerified
				commissionBlocked={false}
			/>
		)
		expect(screen.getByText(/Reason: Expensive/)).toBeVisible()
	})
})
