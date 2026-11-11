import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import {
	defaultSessionSignerSlots,
	SessionSignerRolesField,
	toDatetimeLocalValue,
} from "./session-signer-roles-field"

const FIXED_SCHEDULE = new Date(Date.now() + 24 * 60 * 60_000).toISOString()

/** 12-hour `hh:mm` text and AM/PM the time field shows for an ISO. */
function displayedTime(iso: string): { text: string; meridiem: "AM" | "PM" } {
	const [h = 0, m = 0] = (toDatetimeLocalValue(iso).split("T")[1] ?? "").split(":").map(Number)
	return {
		text: `${String(h % 12 === 0 ? 12 : h % 12).padStart(2, "0")}:${String(m).padStart(2, "0")}`,
		meridiem: h >= 12 ? "PM" : "AM",
	}
}

/** Typed time text that differs from what FIXED_SCHEDULE displays. */
function differentTimeText(): string {
	return displayedTime(FIXED_SCHEDULE).text === "11:00" ? "10:00" : "11:00"
}

describe("SessionSignerRolesField", () => {
	it("keeps a hybrid document at ENP plus one principal and still offers 2", async () => {
		const user = userEvent.setup()
		const onChange = vi.fn()
		render(
			<SessionSignerRolesField
				value={defaultSessionSignerSlots("live", FIXED_SCHEDULE)}
				sessionMode="hybrid"
				onChange={onChange}
			/>
		)

		expect(onChange).not.toHaveBeenCalled()
		expect(screen.queryByText(/Hybrid sessions need at least 3 signers/)).not.toBeInTheDocument()
		expect(screen.getByRole("combobox", { name: /How many people will sign/i })).toHaveTextContent(
			"2 — you and the principal only"
		)

		await user.click(screen.getByRole("combobox", { name: /How many people will sign/i }))
		expect(
			await screen.findByRole("option", { name: "2 — you and the principal only" })
		).toBeInTheDocument()
		expect(screen.getByRole("option", { name: "3 signers" })).toBeInTheDocument()
	})

	it("leaves a hybrid document with two principals plus ENP at 3", () => {
		const onChange = vi.fn()
		render(
			<SessionSignerRolesField
				value={[
					{ role: "enp", scheduledAt: FIXED_SCHEDULE },
					{ role: "principal", scheduledAt: FIXED_SCHEDULE },
					{ role: "principal", scheduledAt: FIXED_SCHEDULE },
				]}
				sessionMode="hybrid"
				onChange={onChange}
			/>
		)

		expect(onChange).not.toHaveBeenCalled()
		expect(screen.getByRole("combobox", { name: /How many people will sign/i })).toHaveTextContent(
			"3 signers"
		)
		expect(screen.getAllByText("Client (principal)")).toHaveLength(2)
	})

	it("still adds a witness when a hybrid document's signer count increases", async () => {
		const user = userEvent.setup()
		const onChange = vi.fn()
		render(
			<SessionSignerRolesField
				value={defaultSessionSignerSlots("live", FIXED_SCHEDULE)}
				sessionMode="hybrid"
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

	it("leaves a remote two-signer draft alone", () => {
		const onChange = vi.fn()
		render(
			<SessionSignerRolesField
				value={defaultSessionSignerSlots("live", FIXED_SCHEDULE)}
				sessionMode="remote"
				onChange={onChange}
			/>
		)

		expect(screen.queryByText(/Hybrid sessions need at least 3 signers/)).not.toBeInTheDocument()
		expect(onChange).not.toHaveBeenCalled()
	})

	it("renders signer count, role pickers, and schedules", () => {
		render(
			<SessionSignerRolesField
				value={defaultSessionSignerSlots("live", FIXED_SCHEDULE)}
				onChange={() => {}}
			/>
		)

		expect(screen.getByText("Assign Signer Roles and Select Schedule")).toBeInTheDocument()
		expect(screen.getByText("Signer 1")).toBeInTheDocument()
		expect(screen.getByText("Signer 2")).toBeInTheDocument()
		expect(screen.getAllByLabelText("Please schedule the appointment in advance of the current time slot.")).toHaveLength(2)
		const timeInputs = screen.getAllByLabelText("Schedule time")
		expect(timeInputs).toHaveLength(2)
		const expected = displayedTime(FIXED_SCHEDULE)
		for (const input of timeInputs) {
			expect(input).toHaveValue(expected.text)
		}
		for (const select of screen.getAllByLabelText("Schedule AM or PM")) {
			expect(select).toHaveValue(expected.meridiem)
		}
		expect(
			screen.getByText(/Same time = one session\. Different times = separate/i)
		).toBeInTheDocument()
		expect(screen.getByRole("combobox", { name: /How many people will sign/i })).toHaveTextContent(
			"2 — you and the principal only"
		)
	})

	it("shows each signer name on the role label when provided", () => {
		render(
			<SessionSignerRolesField
				value={defaultSessionSignerSlots("live", FIXED_SCHEDULE)}
				onChange={() => {}}
				signerNames={["Atty. Rivera", "Maria Cruz"]}
			/>
		)

		expect(screen.getByText("Signer 1 — Atty. Rivera")).toBeInTheDocument()
		expect(screen.getByText("Signer 2 — Maria Cruz")).toBeInTheDocument()
	})

	it("hides ENP schedule for REN meetings and syncs ENP to signer time", () => {
		const onChange = vi.fn()

		render(
			<SessionSignerRolesField
				value={defaultSessionSignerSlots("live", FIXED_SCHEDULE)}
				onChange={onChange}
				sessionMode="remote"
			/>
		)

		expect(screen.getAllByLabelText("Please schedule the appointment in advance of the current time slot.")).toHaveLength(1)
		expect(
			screen.getByText(/Signs last — schedule follows the last client or witness/i)
		).toBeInTheDocument()

		fireEvent.change(screen.getByLabelText("Schedule time"), {
			target: { value: differentTimeText() },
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

	it("uses one schedule for every signer in a shared REN room", () => {
		const onChange = vi.fn()

		render(
			<SessionSignerRolesField
				value={[
					{ role: "enp", scheduledAt: FIXED_SCHEDULE },
					{ role: "principal", scheduledAt: FIXED_SCHEDULE },
					{ role: "witness", scheduledAt: FIXED_SCHEDULE },
				]}
				onChange={onChange}
				sessionMode="remote"
				sharedSchedule
			/>
		)

		expect(screen.getAllByLabelText("Please schedule the appointment in advance of the current time slot.")).toHaveLength(1)
		expect(screen.getAllByLabelText("Schedule time")).toHaveLength(1)
		expect(screen.queryByText(/Signs last/i)).not.toBeInTheDocument()
		expect(screen.queryByText(/Everyone joins at the same time/i)).not.toBeInTheDocument()
		expect(onChange).not.toHaveBeenCalled()

		fireEvent.change(screen.getByLabelText("Schedule time"), {
			target: { value: differentTimeText() },
		})

		const lastCall = onChange.mock.calls.at(-1)?.[0] as Array<{
			role: string
			scheduledAt: string
		}>
		expect(lastCall).toHaveLength(3)
		expect(new Set(lastCall.map(slot => slot.scheduledAt)).size).toBe(1)
		expect(lastCall[0]?.scheduledAt).not.toBe(FIXED_SCHEDULE)
		expect(lastCall.every(slot => slot.scheduledAt === lastCall[0]?.scheduledAt)).toBe(true)
	})

	it("lists the earliest queued signer first and keeps the ENP last without a time picker", () => {
		const later = new Date(Date.parse(FIXED_SCHEDULE) + 60 * 60_000).toISOString()

		render(
			<SessionSignerRolesField
				value={[
					{ role: "enp", scheduledAt: later },
					{ role: "principal", scheduledAt: later },
					{ role: "witness", scheduledAt: FIXED_SCHEDULE },
				]}
				onChange={() => {}}
				sessionMode="remote"
			/>
		)

		const items = screen.getAllByRole("listitem")
		expect(items).toHaveLength(3)
		expect(items[0]).toHaveTextContent("Witness")
		expect(items[0]).toHaveTextContent(/Signs first/i)
		expect(items[1]).toHaveTextContent("Client (principal)")
		expect(items[2]).toHaveTextContent("ENP (you)")
		expect(items[2]).toHaveTextContent(/Signs last — schedule follows the last client or witness/i)
		expect(within(items[0]!).getByLabelText("Schedule time")).toBeInTheDocument()
		expect(within(items[1]!).getByLabelText("Schedule time")).toBeInTheDocument()
		expect(within(items[2]!).queryByLabelText("Please schedule the appointment in advance of the current time slot.")).not.toBeInTheDocument()
		expect(within(items[2]!).queryByLabelText("Schedule time")).not.toBeInTheDocument()
	})

	it("collapses different signer times onto the earliest when the room is shared", () => {
		const onChange = vi.fn()
		const later = new Date(Date.parse(FIXED_SCHEDULE) + 60 * 60_000).toISOString()

		render(
			<SessionSignerRolesField
				value={[
					{ role: "enp", scheduledAt: later },
					{ role: "principal", scheduledAt: later },
					{ role: "witness", scheduledAt: FIXED_SCHEDULE },
				]}
				onChange={onChange}
				sessionMode="remote"
				sharedSchedule
			/>
		)

		expect(onChange).toHaveBeenCalled()
		const collapsed = onChange.mock.calls.at(-1)?.[0] as Array<{ scheduledAt: string }>
		expect(collapsed).toHaveLength(3)
		expect(collapsed.every(slot => slot.scheduledAt === FIXED_SCHEDULE)).toBe(true)
	})

	it("hides ENP schedule for IEN meetings and syncs ENP to signer time", () => {
		const onChange = vi.fn()

		render(
			<SessionSignerRolesField
				value={defaultSessionSignerSlots("live", FIXED_SCHEDULE)}
				onChange={onChange}
				sessionMode="in_person"
			/>
		)

		expect(screen.getAllByLabelText("Please schedule the appointment in advance of the current time slot.")).toHaveLength(1)
		expect(screen.getByText(/Signs last — schedule follows the other signers/i)).toBeInTheDocument()
		expect(
			screen.getByText(/You always sign last — set schedules for clients and witnesses only/i)
		).toBeInTheDocument()

		fireEvent.change(screen.getByLabelText("Schedule time"), {
			target: { value: differentTimeText() },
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

		expect(
			screen.getByText(/already passed[\s\S]*original appointment time has passed/i)
		).toBeInTheDocument()
	})

	it("explains shared past schedules without naming a single signer", () => {
		render(
			<SessionSignerRolesField
				sharedSchedule
				sessionMode="remote"
				value={[
					{ role: "enp", scheduledAt: "2020-01-01T00:00:00.000Z" },
					{ role: "principal", scheduledAt: "2020-01-01T00:00:00.000Z" },
				]}
				onChange={() => {}}
			/>
		)

		expect(
			screen.getByText(/This schedule is in the past[\s\S]*original appointment time has passed/i)
		).toBeInTheDocument()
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
		await user.click(await screen.findByRole("option", { name: "2 — ENP and 1 principal" }))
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
