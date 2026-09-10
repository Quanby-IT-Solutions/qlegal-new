import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { IenQuoteSignerFields } from "./ien-quote-signer-fields"

const FIXED_SCHEDULE = new Date(Date.now() + 24 * 60 * 60_000).toISOString()
const LATER_SCHEDULE = new Date(Date.now() + 48 * 60 * 60_000).toISOString()

const baseProps = {
	sessionSignerRoles: ["enp", "principal", "witness"] as const,
	sessionEnp: { email: "enp@example.com", firstName: "Enp", lastName: "User" },
	primaryPrincipal: { email: "client@example.com", firstName: "Client", lastName: "One" },
	additionalPrincipals: [],
	additionalEnps: [],
	witnesses: [{ email: "witness@example.com", firstName: "Wit", lastName: "Ness" }],
	onAdditionalPrincipalsChange: () => {},
	onAdditionalEnpsChange: () => {},
	onWitnessesChange: () => {},
}

describe("IenQuoteSignerFields schedules", () => {
	it("shows read-only schedules before the session is editable", () => {
		render(
			<IenQuoteSignerFields
				{...baseProps}
				sessionSignerRoles={[...baseProps.sessionSignerRoles]}
				sessionSignerSlots={[
					{ role: "enp", scheduledAt: FIXED_SCHEDULE },
					{ role: "principal", scheduledAt: FIXED_SCHEDULE },
					{ role: "witness", scheduledAt: LATER_SCHEDULE },
				]}
				schedulesEditable={false}
			/>
		)

		const scheduleInputs = screen.getAllByLabelText("Schedule")
		expect(scheduleInputs).toHaveLength(3)
		for (const input of scheduleInputs) {
			expect(input).toBeDisabled()
		}
	})

	it("allows editing pending schedules and reports changes", () => {
		const onSlotsChange = vi.fn()
		render(
			<IenQuoteSignerFields
				{...baseProps}
				sessionSignerRoles={[...baseProps.sessionSignerRoles]}
				sessionSignerSlots={[
					{ role: "enp", scheduledAt: FIXED_SCHEDULE },
					{ role: "principal", scheduledAt: FIXED_SCHEDULE },
					{ role: "witness", scheduledAt: LATER_SCHEDULE },
				]}
				schedulesEditable
				slotSignedByIndex={[false, false, false]}
				onSessionSignerSlotsChange={onSlotsChange}
			/>
		)

		const scheduleInputs = screen.getAllByLabelText("Schedule")
		expect(scheduleInputs[1]).not.toBeDisabled()
		fireEvent.change(scheduleInputs[1]!, { target: { value: "2099-01-15T10:30" } })
		expect(onSlotsChange).toHaveBeenCalled()
		const nextSlots = onSlotsChange.mock.calls[0]?.[0] as Array<{ scheduledAt: string }>
		expect(nextSlots[1]?.scheduledAt).toBeTruthy()
	})

	it("locks schedules for signed signers", () => {
		render(
			<IenQuoteSignerFields
				{...baseProps}
				sessionSignerRoles={[...baseProps.sessionSignerRoles]}
				sessionSignerSlots={[
					{ role: "enp", scheduledAt: FIXED_SCHEDULE },
					{ role: "principal", scheduledAt: FIXED_SCHEDULE },
					{ role: "witness", scheduledAt: LATER_SCHEDULE },
				]}
				schedulesEditable
				slotSignedByIndex={[false, true, false]}
				onSessionSignerSlotsChange={() => {}}
			/>
		)

		const scheduleInputs = screen.getAllByLabelText("Schedule")
		expect(scheduleInputs[1]).toBeDisabled()
		expect(scheduleInputs[2]).not.toBeDisabled()
		expect(screen.getByText("Signed — locked")).toBeInTheDocument()
	})

	it("keeps pending schedules editable when identity fields are locked", () => {
		render(
			<IenQuoteSignerFields
				{...baseProps}
				sessionSignerRoles={[...baseProps.sessionSignerRoles]}
				sessionSignerSlots={[
					{ role: "enp", scheduledAt: FIXED_SCHEDULE },
					{ role: "principal", scheduledAt: FIXED_SCHEDULE },
					{ role: "witness", scheduledAt: LATER_SCHEDULE },
				]}
				disabled
				schedulesEditable
				slotSignedByIndex={[false, true, false]}
				onSessionSignerSlotsChange={() => {}}
			/>
		)

		const scheduleInputs = screen.getAllByLabelText("Schedule")
		expect(scheduleInputs[0]).not.toBeDisabled()
		expect(scheduleInputs[1]).toBeDisabled()
		expect(scheduleInputs[2]).not.toBeDisabled()
		expect(screen.getByDisplayValue("witness@example.com")).toBeDisabled()
	})
})
