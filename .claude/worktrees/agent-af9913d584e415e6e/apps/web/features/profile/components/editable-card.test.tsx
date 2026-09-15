import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { EditableCard } from "./editable-card"

describe("EditableCard", () => {
	it("calls onCancel and exits edit mode", async () => {
		const user = userEvent.setup()
		const onCancel = vi.fn()

		render(
			<EditableCard title="Profile" onCancel={onCancel}>
				{editing => <div>{editing ? "Editing" : "Viewing"}</div>}
			</EditableCard>
		)

		expect(screen.getByText("Viewing")).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Edit" }))
		expect(screen.getByText("Editing")).toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "Cancel" }))
		expect(onCancel).toHaveBeenCalledTimes(1)
		expect(screen.getByText("Viewing")).toBeInTheDocument()
	})

	it("keeps edit mode open when save returns false", async () => {
		const user = userEvent.setup()

		render(
			<EditableCard title="Profile" onSave={() => false}>
				{editing => <div>{editing ? "Editing" : "Viewing"}</div>}
			</EditableCard>
		)

		await user.click(screen.getByRole("button", { name: "Edit" }))
		await user.click(screen.getByRole("button", { name: "Save" }))

		expect(screen.getByText("Editing")).toBeInTheDocument()
	})
})
