import { render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { Appointment } from "@repo/contracts"

import { RenRescheduleDialog } from "./ren-reschedule-dialog"

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAppointmentQuery: () => ({
		data: undefined,
		isLoading: false,
		isError: false,
	}),
}))

vi.mock("./ren-signer-schedule-editor", () => ({
	RenSignerScheduleEditor: ({ appointment }: { appointment: Appointment }) => (
		<div data-testid="ren-signer-schedule-editor">{appointment.id}</div>
	),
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

describe("RenRescheduleDialog", () => {
	it("explains ending the live room and transferring leftover time for shared meetings", () => {
		render(
			<RenRescheduleDialog
				open
				onOpenChange={() => {}}
				appointment={appointment({ status: "in_session", childAppointmentIds: [] })}
			/>
		)

		const notice = screen.getByTestId("ren-reschedule-live-fee-notice")
		expect(notice).toBeVisible()
		expect(within(notice).getByText(/ends the live room/i)).toBeVisible()
		expect(within(notice).getByText(/transfers remaining meeting time/i)).toBeVisible()
		expect(within(notice).getByText(/1 Qredit/i)).toBeVisible()
		expect(screen.queryByTestId("ren-reschedule-live-keep-room-notice")).not.toBeInTheDocument()
		expect(screen.getByTestId("ren-signer-schedule-editor")).toBeVisible()
	})

	it("shows the same live-meeting leftover notice for split child meetings", () => {
		render(
			<RenRescheduleDialog
				open
				onOpenChange={() => {}}
				appointment={
					appointment({
						status: "in_session",
						childAppointmentIds: ["child_1", "child_2"],
					})
				}
			/>
		)

		const notice = screen.getByTestId("ren-reschedule-live-fee-notice")
		expect(notice).toBeVisible()
		expect(within(notice).getByText(/charges/i)).toBeVisible()
		expect(within(notice).getByText(/1 Qredit/i)).toBeVisible()
		expect(within(notice).getByText(/transfers remaining meeting time/i)).toBeVisible()
		expect(screen.getByTestId("ren-signer-schedule-editor")).toBeVisible()
	})

	it("hides the live fee notice when confirmed", () => {
		render(
			<RenRescheduleDialog
				open
				onOpenChange={() => {}}
				appointment={appointment({ status: "confirmed" })}
			/>
		)

		expect(screen.queryByTestId("ren-reschedule-live-fee-notice")).not.toBeInTheDocument()
		expect(screen.queryByTestId("ren-reschedule-live-keep-room-notice")).not.toBeInTheDocument()
		expect(screen.getByTestId("ren-signer-schedule-editor")).toBeVisible()
	})
})
