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
	it("hides ENP schedule and shows follow-others copy when other signers exist", () => {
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

		expect(screen.getAllByLabelText("Schedule")).toHaveLength(2)
		expect(screen.getByText(/Signs last — schedule follows the other signers/i)).toBeInTheDocument()
		expect(
			screen.getByText(/You always sign last — set schedules for clients and witnesses only/i)
		).toBeInTheDocument()
		for (const input of screen.getAllByLabelText("Schedule")) {
			expect(input).toBeDisabled()
		}
	})

	it("allows editing pending non-ENP schedules and syncs ENP to the latest", () => {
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
		expect(scheduleInputs).toHaveLength(2)
		expect(scheduleInputs[0]).not.toBeDisabled()
		fireEvent.change(screen.getAllByLabelText("Schedule time")[0]!, {
			target: { value: new Date(FIXED_SCHEDULE).getMinutes() === 59 ? "11:58" : "11:59" },
		})
		expect(onSlotsChange).toHaveBeenCalled()
		const nextSlots = onSlotsChange.mock.calls[0]?.[0] as Array<{
			role: string
			scheduledAt: string
		}>
		expect(nextSlots[0]?.role).toBe("enp")
		expect(nextSlots[1]?.role).toBe("principal")
		expect(nextSlots[1]?.scheduledAt).not.toBe(FIXED_SCHEDULE)
		const latestNonEnp = nextSlots
			.slice(1)
			.map(slot => slot.scheduledAt)
			.reduce((a, b) => (Date.parse(a) >= Date.parse(b) ? a : b))
		expect(nextSlots[0]?.scheduledAt).toBe(latestNonEnp)
	})

	it("locks schedules for signed non-ENP signers", () => {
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
		expect(scheduleInputs[0]).toBeDisabled()
		expect(scheduleInputs[1]).not.toBeDisabled()
		expect(screen.getByText("Signed — locked")).toBeInTheDocument()
	})

	it("keeps pending non-ENP schedules editable when identity fields are locked", () => {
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
		expect(scheduleInputs).toHaveLength(2)
		expect(scheduleInputs[0]).toBeDisabled()
		expect(scheduleInputs[1]).not.toBeDisabled()
		expect(screen.getByDisplayValue("witness@example.com")).toBeDisabled()
	})

	it("shows ENP schedule only when ENP is the sole session signer", () => {
		render(
			<IenQuoteSignerFields
				{...baseProps}
				sessionSignerRoles={["enp"]}
				witnesses={[]}
				sessionSignerSlots={[{ role: "enp", scheduledAt: FIXED_SCHEDULE }]}
				schedulesEditable
				slotSignedByIndex={[false]}
				onSessionSignerSlotsChange={() => {}}
			/>
		)

		expect(screen.getAllByLabelText("Schedule")).toHaveLength(1)
		expect(
			screen.queryByText(/Signs last — schedule follows the other signers/i)
		).not.toBeInTheDocument()
	})
})
