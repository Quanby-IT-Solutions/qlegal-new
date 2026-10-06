import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Appointment } from "@repo/contracts"

import { RenSignerScheduleEditor } from "./ren-signer-schedule-editor"
import { toDatetimeLocalValue } from "./session-signer-roles-field"

const mutateAsync = vi.fn()

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useRescheduleRenSignerSlotsMutation: () => ({
		mutateAsync,
		isPending: false,
	}),
}))

vi.mock("sonner", () => ({
	toast: {
		success: vi.fn(),
		error: vi.fn(),
	},
}))

const clientAt = "2026-09-11T08:00:00.000Z"
const witnessAt = "2026-09-12T08:00:00.000Z"

function splitAppointment(overrides?: Partial<Appointment>): Appointment {
	return {
		id: "apt_parent",
		clientId: "client_123",
		clientName: "Maya Cruz",
		enpId: "enp_123",
		enpName: "Atty. Reyes",
		title: "Document notarization",
		description: null,
		status: "confirmed",
		scheduledAt: clientAt,
		durationMinutes: 60,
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
		confirmedAt: "2026-09-09T07:00:00.000Z",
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
		expectedSessionSignerCount: 3,
		sessionSignerRoles: ["enp", "principal", "witness"],
		sessionSignerSlots: [
			{ role: "enp", scheduledAt: clientAt },
			{ role: "principal", scheduledAt: clientAt },
			{ role: "witness", scheduledAt: witnessAt },
		],
		parentAppointmentId: null,
		childAppointmentIds: ["apt_child_1", "apt_child_2"],
		createdAt: new Date("2026-09-09T06:00:00.000Z"),
		updatedAt: new Date("2026-09-09T06:00:00.000Z"),
		...overrides,
	}
}

describe("RenSignerScheduleEditor", () => {
	beforeEach(() => {
		mutateAsync.mockReset()
		mutateAsync.mockResolvedValue(splitAppointment())
	})

	it("shows editable schedules for ENP and saves via mutation", async () => {
		const later = new Date(Date.now() + 72 * 60 * 60_000).toISOString()
		render(<RenSignerScheduleEditor appointment={splitAppointment()} canEdit />)

		expect(screen.getByTestId("ren-signer-schedule-editor")).toBeVisible()
		expect(screen.getByRole("button", { name: "Update schedules" })).toBeDisabled()

		expect(screen.getAllByLabelText("Schedule")).toHaveLength(2)
		const timeInputs = screen.getAllByLabelText("Schedule time")
		expect(timeInputs).toHaveLength(2)
		fireEvent.change(timeInputs[1]!, {
			target: { value: toDatetimeLocalValue(later).split("T")[1] },
		})

		const save = screen.getByRole("button", { name: "Update schedules" })
		expect(save).toBeEnabled()
		await userEvent.click(save)

		await waitFor(() => {
			expect(mutateAsync).toHaveBeenCalledTimes(1)
		})
		const payload = mutateAsync.mock.calls[0]?.[0] as {
			id: string
			sessionSignerSlots: Array<{ role: string; scheduledAt: string }>
		}
		expect(payload.id).toBe("apt_parent")
		expect(payload.sessionSignerSlots).toHaveLength(3)
		expect(payload.sessionSignerSlots[0]?.role).toBe("enp")
		expect(payload.sessionSignerSlots[2]?.role).toBe("witness")
		expect(payload.sessionSignerSlots[0]?.scheduledAt).toBe(
			payload.sessionSignerSlots[2]?.scheduledAt
		)
	})

	it("shows read-only schedules when canEdit is false", () => {
		render(<RenSignerScheduleEditor appointment={splitAppointment()} canEdit={false} />)

		expect(screen.queryByTestId("ren-signer-schedule-editor")).not.toBeInTheDocument()
		expect(screen.getByText("Signer schedules")).toBeVisible()
		expect(screen.queryByRole("button", { name: "Update schedules" })).not.toBeInTheDocument()
		expect(screen.getByText(/Client/i)).toBeVisible()
		expect(screen.getByText(/Witness/i)).toBeVisible()
	})

	it("shows the live 1 Qredit notice when appointment is in session", () => {
		render(
			<RenSignerScheduleEditor appointment={splitAppointment({ status: "in_session" })} canEdit />
		)

		expect(screen.getByTestId("ren-schedule-live-fee-notice")).toBeVisible()
		expect(screen.getByText(/charges 1 Qredit/i)).toBeVisible()
	})
})
