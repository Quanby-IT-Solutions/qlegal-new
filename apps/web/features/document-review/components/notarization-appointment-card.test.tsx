/// <reference types="@testing-library/jest-dom" />

import { fireEvent, render, screen } from "@testing-library/react"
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

describe("NotarizationAppointmentCard schedule", () => {
	it("never shows Taken on this day, even when an ENP is locked", () => {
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

		expect(screen.getByLabelText("Appointment time (PHT)")).toBeInTheDocument()
		expect(screen.queryByTestId("taken-schedules-for-day")).not.toBeInTheDocument()
		expect(TakenSchedulesForDay).not.toHaveBeenCalled()
	})

	it("keeps the appointment time picker for a directory lock with enpId only", () => {
		render(
			<NotarizationAppointmentCard
				scheduledNotarizationAt="2099-11-17T14:40"
				onScheduleChange={() => {}}
				enpId="enp_1"
				sessionMode="remote"
				holdMinutes={60}
			/>
		)

		expect(screen.getByLabelText("Appointment time (PHT)")).toHaveValue("2099-11-17T14:40")
		expect(screen.queryByTestId("taken-schedules-for-day")).not.toBeInTheDocument()
	})

	it("keeps the appointment time picker without an enpId", () => {
		render(
			<NotarizationAppointmentCard
				scheduledNotarizationAt="2099-11-17T14:40"
				onScheduleChange={() => {}}
			/>
		)

		expect(screen.getByLabelText("Appointment time (PHT)")).toBeInTheDocument()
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
		fireEvent.click(screen.getByRole("radio", { name: "Schedule" }))
		expect(screen.getByText("Select date and time")).toBeInTheDocument()
		expect(screen.getByText("Appointment time (PHT)")).toHaveClass("max-md:sr-only")
		expect(
			screen.getByText("One appointment for every document in this transaction.")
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

describe("NotarizationAppointmentCard Now / Schedule", () => {
	it("defaults to Now and hides the date/time picker when no time is prefilled", () => {
		render(<NotarizationAppointmentCard scheduledNotarizationAt="" onScheduleChange={() => {}} showErrors />)
		expect(screen.getByRole("radio", { name: "Now" })).toHaveAttribute("aria-checked", "true")
		expect(screen.getByRole("radio", { name: "Schedule" })).toHaveAttribute("aria-checked", "false")
		expect(screen.queryByLabelText("Appointment time (PHT)")).not.toBeInTheDocument()
		expect(screen.queryByRole("alert")).not.toBeInTheDocument()
		expect(
			screen.getByText("One appointment for every document in this transaction.")
		).toBeInTheDocument()
	})

	it("shows the picker when Schedule is picked and requires a time then", () => {
		render(<NotarizationAppointmentCard scheduledNotarizationAt="" onScheduleChange={() => {}} showErrors />)
		fireEvent.click(screen.getByRole("radio", { name: "Schedule" }))
		expect(screen.getByLabelText("Appointment time (PHT)")).toBeInTheDocument()
		expect(screen.getByRole("alert")).toHaveTextContent("This field is required.")
	})

	it("defaults to Schedule when a time is prefilled", () => {
		render(
			<NotarizationAppointmentCard scheduledNotarizationAt="2099-11-17T14:40" onScheduleChange={() => {}} />
		)
		expect(screen.getByRole("radio", { name: "Schedule" })).toHaveAttribute("aria-checked", "true")
		expect(screen.getByLabelText("Appointment time (PHT)")).toHaveValue("2099-11-17T14:40")
	})

	it("clears the time when switching back to Now", () => {
		const onScheduleChange = vi.fn()
		render(
			<NotarizationAppointmentCard
				scheduledNotarizationAt="2099-11-17T14:40"
				onScheduleChange={onScheduleChange}
			/>
		)
		fireEvent.click(screen.getByRole("radio", { name: "Now" }))
		expect(onScheduleChange).toHaveBeenCalledWith("")
		expect(screen.queryByLabelText("Appointment time (PHT)")).not.toBeInTheDocument()
	})

	it("switches to Schedule when a prefilled time arrives after mount", () => {
		const { rerender } = render(
			<NotarizationAppointmentCard scheduledNotarizationAt="" onScheduleChange={() => {}} />
		)
		expect(screen.queryByLabelText("Appointment time (PHT)")).not.toBeInTheDocument()
		rerender(
			<NotarizationAppointmentCard scheduledNotarizationAt="2099-11-17T14:40" onScheduleChange={() => {}} />
		)
		expect(screen.getByLabelText("Appointment time (PHT)")).toHaveValue("2099-11-17T14:40")
	})
})
