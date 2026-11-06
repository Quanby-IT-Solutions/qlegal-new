import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Appointment, QuicksignProject } from "@repo/contracts"

import { IenSessionCancelActions } from "./ien-session-cancel-actions"

const mocks = vi.hoisted(() => ({
	appointment: {
		id: "review-apt",
		enpId: "enp-1",
		clientId: "client-1",
		status: "confirmed",
		title: "Review document",
	} as Appointment,
	query: vi.fn(),
	cancel: vi.fn(),
}))
vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAppointmentQuery: (id?: string) => {
		mocks.query(id)
		return { data: id ? mocks.appointment : undefined }
	},
	useCancelAppointmentMutation: () => ({ mutateAsync: mocks.cancel, isPending: false }),
	useClientCancelPreviewQuery: () => ({ data: {}, isLoading: false }),
}))

vi.mock("@/features/quicksign/api/quicksign.hooks", () => ({
	useCancelInPersonQuicksignSessionMutation: () => ({
		mutateAsync: mocks.cancel,
		isPending: false,
	}),
}))

const project = {
	appointmentId: null,
	plotCompletedAt: null,
	cancellationAppointmentId: "review-apt",
} as QuicksignProject

describe("IEN session Cancel actions", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		mocks.appointment.status = "confirmed"
	})
	it.each(["enp-1", "client-1"])(
		"shows the REN reason dialog for authorized %s before finalize",
		async userId => {
			const user = userEvent.setup()
			render(
				<IenSessionCancelActions
					project={project}
					appointmentId={null}
					userId={userId}
					onCancelled={vi.fn()}
				/>
			)
			expect(mocks.query).toHaveBeenCalledWith("review-apt")
			await user.click(screen.getByRole("button", { name: "Cancel" }))
			expect(screen.getByRole("heading", { name: /Confirm cancellation/ })).toBeInTheDocument()
			expect(screen.getByRole("button", { name: "Confirm Cancellation" })).toBeDisabled()
			expect(mocks.cancel).not.toHaveBeenCalled()
		}
	)
	it("also shows Cancel for the owning ENP when a zero-fee review has no appointment", async () => {
		const user = userEvent.setup()
		render(
			<IenSessionCancelActions
				project={{
					...project,
					id: "qs-zero",
					status: "pending_signatures",
					ownerId: "enp-1",
					cancellationAppointmentId: null,
				}}
				userId="enp-1"
				onCancelled={vi.fn()}
			/>
		)
		await user.click(screen.getByRole("button", { name: "Cancel" }))
		expect(screen.getByRole("heading", { name: "Cancel IEN session" })).toBeInTheDocument()
		expect(screen.queryByText(/saved as a credit/i)).not.toBeInTheDocument()
	})

	it("hides Cancel for unrelated users", () => {
		render(<IenSessionCancelActions project={project} userId="witness-1" onCancelled={vi.fn()} />)
		expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument()
	})
	it.each(["enp-1", "client-1"])("hides Cancel after cancellation for %s", userId => {
		mocks.appointment.status = "cancelled"
		render(<IenSessionCancelActions project={project} userId={userId} onCancelled={vi.fn()} />)
		expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument()
	})
	it("retains post-finalize appointment fallback", () => {
		render(
			<IenSessionCancelActions appointmentId="signing-apt" userId="enp-1" onCancelled={vi.fn()} />
		)
		expect(mocks.query).toHaveBeenCalledWith("signing-apt")
		expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument()
	})
})
