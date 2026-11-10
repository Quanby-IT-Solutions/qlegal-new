import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { Appointment } from "@repo/contracts"

import { TransactionDetailsSheet } from "./transaction-details-sheet"

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAppointmentQuery: () => ({ data: undefined, isLoading: false }),
}))

vi.mock("@/features/appointments/api/meeting.hooks", () => ({
	useAppointmentAttachmentsQuery: () => ({ data: [], isLoading: false, isError: false }),
}))

vi.mock("@/features/appointments/components/appointment-payment-receipt-disclosure", () => ({
	AppointmentPaymentReceiptDisclosure: () => null,
}))

function endedAppointment(overrides: Partial<Appointment> = {}): Appointment {
	return {
		id: "apt-ended",
		title: "Sample Affidavit",
		status: "ended",
		sessionMode: "in_person",
		appointmentPurpose: "notarization",
		notarizationType: "acknowledgment",
		enbSigningStatus: "not_started",
		enpName: "Atty. Santos",
		clientName: "Sean Palacay",
		scheduledAt: "2026-10-21T02:00:00.000Z",
		durationMinutes: 30,
		viewerIsGuestInvitee: false,
		...overrides,
	} as Appointment
}

function renderDrawer(
	appointment: Appointment,
	options?: { notarizationComplete?: boolean | null; viewerIsClient?: boolean }
) {
	return render(
		<TransactionDetailsSheet
			appointment={appointment}
			onOpenChange={vi.fn()}
			viewerIsClient={options?.viewerIsClient ?? true}
			notarizationComplete={options?.notarizationComplete ?? null}
		/>
	)
}

function bookingStatusValue(): string {
	const term = screen.getByText("Booking status")
	return term.parentElement?.querySelector("dd")?.textContent?.trim() ?? ""
}

describe("client View Details for an ended booking", () => {
	it("does not show a WAITING preparation banner when the table status is Completed", () => {
		renderDrawer(endedAppointment({ enbSigningStatus: "completed" }))

		const banner = screen.getByRole("status")
		expect(banner).toHaveTextContent("Your session is complete.")
		expect(banner).not.toHaveTextContent(/waiting/i)
		expect(banner).not.toHaveTextContent(/being prepared/i)
		expect(banner).not.toHaveTextContent(/documents are available/i)
		expect(bookingStatusValue()).toBe("Completed")
	})

	it("stays neutral when the sealed document readiness is unknown", () => {
		renderDrawer(endedAppointment())

		const banner = screen.getByRole("status")
		expect(banner).toHaveTextContent("The session has ended.")
		expect(banner).not.toHaveTextContent(/waiting/i)
		expect(banner).not.toHaveTextContent(/being prepared/i)
		expect(banner).not.toHaveTextContent(/ready/i)
		expect(bookingStatusValue()).toBe("Session ended")
	})

	it("keeps an ended consultation on the complete message with a Completed booking status", () => {
		renderDrawer(endedAppointment({ appointmentPurpose: "consultation" }))

		const banner = screen.getByRole("status")
		expect(banner).toHaveTextContent("Your consultation is complete. No further action is needed.")
		expect(banner).not.toHaveTextContent(/waiting/i)
		expect(banner).not.toHaveTextContent(/being prepared/i)
		expect(bookingStatusValue()).toBe("Completed")
	})

	it("keeps ENB confirmation when signing is still active, including on a Completed row", () => {
		renderDrawer(endedAppointment({ enbSigningStatus: "active" }), {
			notarizationComplete: true,
		})

		const banner = screen.getByRole("status")
		expect(banner).toHaveTextContent(/confirm the electronic notarial book/i)
		expect(banner).not.toHaveTextContent(/waiting/i)
		expect(banner).not.toHaveTextContent(/being prepared/i)
		expect(bookingStatusValue()).toBe("Completed")
	})

	it("leaves the raw Ended label for a non-client viewer", () => {
		renderDrawer(endedAppointment({ enbSigningStatus: "completed" }), { viewerIsClient: false })

		expect(screen.queryByRole("status")).not.toBeInTheDocument()
		expect(bookingStatusValue()).toBe("Ended")
	})
})
