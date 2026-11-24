import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Appointment } from "@repo/contracts"

import { RenSignerScheduleEditor } from "./ren-signer-schedule-editor"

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
		sessionSignerSlotSigned: [],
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
		render(<RenSignerScheduleEditor appointment={splitAppointment()} canEdit />)

		expect(screen.getByTestId("ren-signer-schedule-editor")).toBeVisible()
		expect(screen.getByRole("button", { name: "Update schedules" })).toBeDisabled()

		expect(screen.getAllByLabelText("Schedule")).toHaveLength(2)
		const timeInputs = screen.getAllByLabelText("Schedule time")
		expect(timeInputs).toHaveLength(2)
		fireEvent.change(timeInputs[1]!, {
			target: { value: "10:30" },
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
		expect(screen.getByText(/transfers remaining meeting time/i)).toBeVisible()
	})

	it("locks the schedule for a signer who already signed and still saves other rows", async () => {
		const client2At = "2026-09-11T10:00:00.000Z"
		const appointment = splitAppointment({
			childAppointmentIds: [],
			expectedSessionSignerCount: 3,
			sessionSignerRoles: ["enp", "principal", "principal"],
			sessionSignerSlots: [
				{ role: "enp", scheduledAt: clientAt },
				{ role: "principal", scheduledAt: clientAt },
				{ role: "principal", scheduledAt: client2At },
			],
			sessionSignerSlotSigned: [false, true, false],
		})
		mutateAsync.mockResolvedValue(appointment)
		render(<RenSignerScheduleEditor appointment={appointment} canEdit />)

		expect(screen.getByText("Signed — schedule locked")).toBeVisible()
		expect(screen.getByLabelText("Client 1 schedule date")).toBeDisabled()
		expect(screen.getByLabelText("Client 2 schedule date")).not.toBeDisabled()
		expect(screen.getByLabelText("Client 1 schedule time")).toBeDisabled()
		const client2Time = screen.getByLabelText("Client 2 schedule time")
		expect(client2Time).not.toBeDisabled()
		fireEvent.change(client2Time, { target: { value: "11:30" } })

		const save = screen.getByRole("button", { name: "Update schedules" })
		expect(save).toBeEnabled()
		await userEvent.click(save)

		await waitFor(() => {
			expect(mutateAsync).toHaveBeenCalledTimes(1)
		})
		const payload = mutateAsync.mock.calls[0]?.[0] as {
			sessionSignerSlots: Array<{ role: string; scheduledAt: string }>
		}
		expect(payload.sessionSignerSlots[1]?.scheduledAt).toBe(clientAt)
		expect(payload.sessionSignerSlots[2]?.scheduledAt).not.toBe(client2At)
	})
})
