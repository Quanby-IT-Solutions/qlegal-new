/// <reference types="@testing-library/jest-dom" />

import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { CONSULTATION_SLOT_TAKEN_MESSAGE } from "@repo/contracts"

import { NotarizationAppointmentCard } from "./notarization-request-details-step"

const TakenSchedulesForDay = vi.fn(
	({ enpId, inviteToken }: { enpId?: string | null; inviteToken?: string | null }) => (
		<div data-testid="taken-schedules-for-day">
			Taken panel for {enpId}/{inviteToken}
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

describe("NotarizationAppointmentCard QR invite taken schedules", () => {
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

	it("hides Taken on this day without an invite token", () => {
		render(
			<NotarizationAppointmentCard
				scheduledNotarizationAt="2099-11-17T14:40"
				onScheduleChange={() => {}}
				enpId="enp_1"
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
