import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { SessionSignerRolesField } from "./session-signer-roles-field"

describe("SessionSignerRolesField", () => {
	it("renders signer count and role pickers", () => {
		render(
			<SessionSignerRolesField value={["enp", "principal"]} onChange={() => {}} />
		)

		expect(screen.getByText("Signer roles")).toBeInTheDocument()
		expect(screen.getByText("Signer 1")).toBeInTheDocument()
		expect(screen.getByText("Signer 2")).toBeInTheDocument()
		expect(screen.getByRole("combobox", { name: /How many people will sign/i })).toHaveTextContent(
			"2 — you and the principal only"
		)
	})

	it("adds witness slots when signer count increases", async () => {
		const user = userEvent.setup()
		const onChange = vi.fn()

		render(<SessionSignerRolesField value={["enp", "principal"]} onChange={onChange} />)

		await user.click(screen.getByRole("combobox", { name: /How many people will sign/i }))
		await user.click(await screen.findByRole("option", { name: "3 signers" }))
		await user.keyboard("{Escape}")

		expect(onChange).toHaveBeenCalledWith(["enp", "principal", "witness"])
	})

	it("disables signer 1 ENP role", () => {
		render(
			<SessionSignerRolesField
				value={["enp", "principal", "witness"]}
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
				value={["enp", "principal", "witness"]}
				onChange={onChange}
			/>
		)

		await user.click(screen.getByRole("combobox", { name: "Signer 2" }))
		await user.click(await screen.findByRole("option", { name: "Witness" }))
		await user.keyboard("{Escape}")

		expect(onChange).toHaveBeenCalledWith(["enp", "witness", "witness"])
	})
})
