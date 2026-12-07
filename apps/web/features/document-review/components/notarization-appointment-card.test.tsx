/// <reference types="@testing-library/jest-dom" />

import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { CONSULTATION_SLOT_TAKEN_MESSAGE } from "@repo/contracts"

import { NotarizationAppointmentCard } from "./notarization-request-details-step"

const TakenSchedulesForDay = vi.fn(
	({ enpId, inviteToken }: { enpId?: string | null; inviteToken?: string | null }) => (
		<div data-testid="taken-schedules-for-day">
			Taken panel for {enpId}/{inviteToken ?? "none"}
		</div>
	)
)

vi.mock("@/features/appointments/components/taken-schedules-for-day", () => ({
	TakenSchedulesForDay: (props: {
		enpId?: string | null
		inviteToken?: string | null
		scheduledAt?: string | null
		sessionMode?: string | null
		holdMinutes?: number
	}) => TakenSchedulesForDay(props),
}))

describe("NotarizationAppointmentCard taken schedules", () => {
	it("shows Taken on this day when inviteToken and enpId are set", () => {
		render(
			<NotarizationAppointmentCard
				scheduledNotarizationAt="2099-11-17T14:40"
				onScheduleChange={() => {}}
				enpId="enp_1"
				inviteToken="invite-token"
				sessionMode="remote"
				holdMinutes={60}
			/>
		)

		expect(screen.getByTestId("taken-schedules-for-day")).toHaveTextContent(
			"Taken panel for enp_1/invite-token"
		)
		expect(TakenSchedulesForDay).toHaveBeenCalledWith(
			expect.objectContaining({
				enpId: "enp_1",
				inviteToken: "invite-token",
				sessionMode: "remote",
				holdMinutes: 60,
				scheduledAt: expect.stringMatching(/Z$/),
			})
		)
	})

	it("shows Taken on this day for directory lock with enpId only", () => {
		render(
			<NotarizationAppointmentCard
				scheduledNotarizationAt="2099-11-17T14:40"
				onScheduleChange={() => {}}
				enpId="enp_1"
				sessionMode="remote"
				holdMinutes={60}
			/>
		)

		expect(screen.getByTestId("taken-schedules-for-day")).toHaveTextContent(
			"Taken panel for enp_1/none"
		)
		expect(TakenSchedulesForDay).toHaveBeenCalledWith(
			expect.objectContaining({
				enpId: "enp_1",
				inviteToken: null,
				sessionMode: "remote",
				holdMinutes: 60,
			})
		)
	})

	it("hides Taken on this day without an enpId", () => {
		render(
			<NotarizationAppointmentCard
				scheduledNotarizationAt="2099-11-17T14:40"
				onScheduleChange={() => {}}
			/>
		)

		expect(screen.queryByTestId("taken-schedules-for-day")).not.toBeInTheDocument()
	})

	it("surfaces a server slot conflict under the appointment field", () => {
		render(
			<NotarizationAppointmentCard
				scheduledNotarizationAt="2099-11-17T14:40"
				onScheduleChange={() => {}}
				scheduleError={CONSULTATION_SLOT_TAKEN_MESSAGE}
				enpId="enp_1"
				inviteToken="invite-token"
			/>
		)

		expect(screen.getByRole("alert")).toHaveTextContent(CONSULTATION_SLOT_TAKEN_MESSAGE)
		expect(screen.getByLabelText("Appointment time (PHT)")).toHaveAttribute(
			"aria-invalid",
			"true"
		)
	})
})

describe("NotarizationAppointmentCard mobile flat", () => {
	it("shows the Select date and time placeholder until a time is set, and keeps the helper", () => {
		const { rerender } = render(
			<NotarizationAppointmentCard
				scheduledNotarizationAt=""
				onScheduleChange={() => {}}
				mobileFlat
			/>
		)
		expect(screen.getByText("Select date and time")).toBeInTheDocument()
		expect(screen.getByText("Appointment time (PHT)")).toHaveClass("max-md:sr-only")
		expect(
			screen.getByText("One appointment time for every document in this request.")
		).toHaveClass("max-md:hidden")
		expect(
			screen.getByText("This is the appointment time, not the date the document was signed.")
		).toBeInTheDocument()
		rerender(
			<NotarizationAppointmentCard
				scheduledNotarizationAt="2099-11-17T14:40"
				onScheduleChange={() => {}}
				mobileFlat
			/>
		)
		expect(screen.queryByText("Select date and time")).not.toBeInTheDocument()
	})
})
