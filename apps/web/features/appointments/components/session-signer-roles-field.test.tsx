import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import {
	defaultSessionSignerSlots,
	SessionSignerRolesField,
	toDatetimeLocalValue,
} from "./session-signer-roles-field"

const FIXED_SCHEDULE = new Date(Date.now() + 24 * 60 * 60_000).toISOString()

/** `HH:mm` of an ISO, nudged so it differs from FIXED_SCHEDULE's time on the same day. */
function shiftedTime(iso: string): string {
	const time = toDatetimeLocalValue(iso).split("T")[1] ?? "09:00"
	const fixed = toDatetimeLocalValue(FIXED_SCHEDULE).split("T")[1]
	if (time !== fixed) return time
	const [h = "09", m = "00"] = time.split(":")
	return `${String((Number(h) + 1) % 24).padStart(2, "0")}:${m}`
}

describe("SessionSignerRolesField", () => {
	it("renders signer count, role pickers, and schedules", () => {
		render(
			<SessionSignerRolesField
				value={defaultSessionSignerSlots("live", FIXED_SCHEDULE)}
				onChange={() => {}}
			/>
		)

		expect(screen.getByText("Signer roles & schedules")).toBeInTheDocument()
		expect(screen.getByText("Signer 1")).toBeInTheDocument()
		expect(screen.getByText("Signer 2")).toBeInTheDocument()
		expect(screen.getAllByLabelText("Schedule")).toHaveLength(2)
		const timeInputs = screen.getAllByLabelText("Schedule time")
		expect(timeInputs).toHaveLength(2)
		for (const input of timeInputs) {
			expect(input).toHaveValue(toDatetimeLocalValue(FIXED_SCHEDULE).split("T")[1])
		}
		expect(
			screen.getByText(/Same time = one session\. Different times = separate/i)
		).toBeInTheDocument()
		expect(screen.getByRole("combobox", { name: /How many people will sign/i })).toHaveTextContent(
			"2 — you and the principal only"
		)
	})

	it("hides ENP schedule for REN meetings and syncs ENP to signer time", () => {
		const onChange = vi.fn()
		const laterIso = new Date(Date.now() + 48 * 60 * 60_000).toISOString()

		render(
			<SessionSignerRolesField
				value={defaultSessionSignerSlots("live", FIXED_SCHEDULE)}
				onChange={onChange}
				sessionMode="remote"
			/>
		)

		expect(screen.getAllByLabelText("Schedule")).toHaveLength(1)
		expect(screen.getByText(/Signs last — schedule follows the other signers/i)).toBeInTheDocument()

		fireEvent.change(screen.getByLabelText("Schedule time"), {
			target: { value: shiftedTime(laterIso) },
		})

		expect(onChange).toHaveBeenCalled()
		const lastCall = onChange.mock.calls.at(-1)?.[0] as Array<{
			role: string
			scheduledAt: string
		}>
		expect(lastCall).toHaveLength(2)
		expect(lastCall[0]?.role).toBe("enp")
		expect(lastCall[1]?.role).toBe("principal")
		expect(lastCall[0]?.scheduledAt).toBe(lastCall[1]?.scheduledAt)
	})

	it("hides ENP schedule for IEN meetings and syncs ENP to signer time", () => {
		const onChange = vi.fn()
		const laterIso = new Date(Date.now() + 48 * 60 * 60_000).toISOString()

		render(
			<SessionSignerRolesField
				value={defaultSessionSignerSlots("live", FIXED_SCHEDULE)}
				onChange={onChange}
				sessionMode="in_person"
			/>
		)

		expect(screen.getAllByLabelText("Schedule")).toHaveLength(1)
		expect(screen.getByText(/Signs last — schedule follows the other signers/i)).toBeInTheDocument()
		expect(
			screen.getByText(/You always sign last — set schedules for clients and witnesses only/i)
		).toBeInTheDocument()

		fireEvent.change(screen.getByLabelText("Schedule time"), {
			target: { value: shiftedTime(laterIso) },
		})

		expect(onChange).toHaveBeenCalled()
		const lastCall = onChange.mock.calls.at(-1)?.[0] as Array<{
			role: string
			scheduledAt: string
		}>
		expect(lastCall).toHaveLength(2)
		expect(lastCall[0]?.role).toBe("enp")
		expect(lastCall[1]?.role).toBe("principal")
		expect(lastCall[0]?.scheduledAt).toBe(lastCall[1]?.scheduledAt)
	})

	it("shows an error when a schedule is in the past", () => {
		render(
			<SessionSignerRolesField
				value={[
					{ role: "enp", scheduledAt: "2020-01-01T00:00:00.000Z" },
					{ role: "principal", scheduledAt: FIXED_SCHEDULE },
				]}
				onChange={() => {}}
			/>
		)

		expect(screen.getByText(/cannot be in the past/i)).toBeInTheDocument()
	})

	it("adds witness slots when signer count increases", async () => {
		const user = userEvent.setup()
		const onChange = vi.fn()

		render(
			<SessionSignerRolesField
				value={defaultSessionSignerSlots("live", FIXED_SCHEDULE)}
				onChange={onChange}
			/>
		)

		await user.click(screen.getByRole("combobox", { name: /How many people will sign/i }))
		await user.click(await screen.findByRole("option", { name: "3 signers" }))
		await user.keyboard("{Escape}")

		expect(onChange).toHaveBeenCalledWith([
			{ role: "enp", scheduledAt: FIXED_SCHEDULE },
			{ role: "principal", scheduledAt: FIXED_SCHEDULE },
			{ role: "witness", scheduledAt: FIXED_SCHEDULE },
		])
	})

	it("uses ENP-only defaults for pre-signed documents", () => {
		render(
			<SessionSignerRolesField
				value={defaultSessionSignerSlots("pre_signed", FIXED_SCHEDULE)}
				onChange={() => {}}
				signingMode="pre_signed"
			/>
		)

		expect(
			screen.getByRole("combobox", { name: /How many people will sign during this session/i })
		).toHaveTextContent("1 — ENP only (client already signed)")
		expect(screen.queryByText("Client (principal)")).not.toBeInTheDocument()
	})

	it("adds witness slots for pre-signed documents", async () => {
		const user = userEvent.setup()
		const onChange = vi.fn()

		render(
			<SessionSignerRolesField
				value={defaultSessionSignerSlots("pre_signed", FIXED_SCHEDULE)}
				onChange={onChange}
				signingMode="pre_signed"
			/>
		)

		await user.click(
			screen.getByRole("combobox", { name: /How many people will sign during this session/i })
		)
		await user.click(await screen.findByRole("option", { name: "2 — ENP and 1 witness" }))
		await user.keyboard("{Escape}")

		expect(onChange).toHaveBeenCalledWith([
			{ role: "enp", scheduledAt: FIXED_SCHEDULE },
			{ role: "witness", scheduledAt: FIXED_SCHEDULE },
		])
	})

	it("disables signer 1 ENP role", () => {
		render(
			<SessionSignerRolesField
				value={[
					{ role: "enp", scheduledAt: FIXED_SCHEDULE },
					{ role: "principal", scheduledAt: FIXED_SCHEDULE },
					{ role: "witness", scheduledAt: FIXED_SCHEDULE },
				]}
				onChange={() => {}}
			/>
		)

		expect(screen.getByRole("combobox", { name: "Signer 1" })).toBeDisabled()
		expect(screen.getByRole("combobox", { name: "Signer 2" })).not.toBeDisabled()
	})

	it("updates a signer role", async () => {
		const user = userEvent.setup()
		const onChange = vi.fn()

		render(
			<SessionSignerRolesField
				value={[
					{ role: "enp", scheduledAt: FIXED_SCHEDULE },
					{ role: "principal", scheduledAt: FIXED_SCHEDULE },
					{ role: "witness", scheduledAt: FIXED_SCHEDULE },
				]}
				onChange={onChange}
			/>
		)

		await user.click(screen.getByRole("combobox", { name: "Signer 2" }))
		await user.click(await screen.findByRole("option", { name: "Witness" }))
		await user.keyboard("{Escape}")

		expect(onChange).toHaveBeenCalledWith([
			{ role: "enp", scheduledAt: FIXED_SCHEDULE },
			{ role: "witness", scheduledAt: FIXED_SCHEDULE },
			{ role: "witness", scheduledAt: FIXED_SCHEDULE },
		])
	})
})
