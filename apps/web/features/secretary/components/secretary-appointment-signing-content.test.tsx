import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { SecretaryAppointmentSigningContent } from "./secretary-appointment-signing-content"

const appointment = vi.hoisted(() => ({
	status: "confirmed" as string,
}))

vi.mock("@/features/edst/components/edst-details-card", () => ({
	EdstDetailsCard: ({ source, id }: { source: string; id: string }) => (
		<div data-testid="edst-details" data-source={source} data-id={id} />
	),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({
		data: { id: "sec-1", email: "sec@example.com", role: "secretary" },
	}),
}))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAppointmentQuery: () => ({
		isPending: false,
		isError: false,
		data: {
			id: "apt-1",
			title: "Affidavit",
			status: appointment.status,
			sessionMode: "in_person",
			enpId: "enp-1",
			clientId: "client-1",
			expectedSessionSignerCount: 2,
		},
	}),
}))

vi.mock("@/features/appointments/api/meeting.hooks", () => ({
	useAppointmentAttachmentsQuery: () => ({ isPending: false, data: [] }),
	useCreateMeetingDocumentProjectMutation: () => ({
		mutateAsync: vi.fn(),
		isPending: false,
		variables: undefined,
	}),
	useMeetingSignerParticipantsQuery: () => ({ isSuccess: true, data: [] }),
}))

vi.mock("@/features/appointments/api/use-meeting-plotting", () => ({
	useMeetingPlotting: () => ({
		plotConfirmDocumentId: null,
		plotConfirmDocumentName: "",
		isConfirmingPlot: false,
		setPlotConfirmDocumentId: vi.fn(),
		handleConfirmPlotDone: vi.fn(),
		handleDeclinePlotDone: vi.fn(),
	}),
}))

vi.mock("@/features/appointments/components/meeting/meeting-dynamic-panels", () => ({
	DynamicPlotConfirmDialog: () => null,
}))

describe("SecretaryAppointmentSigningContent eDST", () => {
	it("keeps the receipt visible after the appointment ends", () => {
		appointment.status = "ended"
		render(<SecretaryAppointmentSigningContent appointmentId="apt-1" />)

		expect(screen.getByTestId("edst-details")).toHaveAttribute("data-source", "appointment")
		expect(screen.getByTestId("edst-details")).toHaveAttribute("data-id", "apt-1")
		expect(screen.queryByText(/available after the booking is/i)).not.toBeInTheDocument()
	})

	it("shows the receipt while the session can still be prepared", () => {
		appointment.status = "confirmed"
		render(<SecretaryAppointmentSigningContent appointmentId="apt-1" />)
		expect(screen.getByTestId("edst-details")).toBeVisible()
	})
})
