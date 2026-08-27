import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { PlotConfirmDialog } from "./plot-confirm-dialog"
import { SignConfirmDialog } from "./sign-confirm-dialog"

describe("DocOnChain confirmation dialogs", () => {
	it("marks plotting complete from the secondary action", async () => {
		const onConfirm = vi.fn()
		const onOpenChange = vi.fn()

		render(
			<PlotConfirmDialog
				open
				onOpenChange={onOpenChange}
				documentName="Document.pdf"
				isConfirming={false}
				onConfirm={onConfirm}
			/>
		)

		await userEvent.click(screen.getByRole("button", { name: "No" }))

		expect(onConfirm).toHaveBeenCalledTimes(1)
		expect(onOpenChange).not.toHaveBeenCalledWith(false)
	})

	it("marks signing complete from the secondary action", async () => {
		const onConfirm = vi.fn()
		const onOpenChange = vi.fn()

		render(
			<SignConfirmDialog
				open
				onOpenChange={onOpenChange}
				documentName="Document.pdf"
				isConfirming={false}
				onConfirm={onConfirm}
			/>
		)

		await userEvent.click(screen.getByRole("button", { name: "No" }))

		expect(onConfirm).toHaveBeenCalledTimes(1)
		expect(onOpenChange).not.toHaveBeenCalledWith(false)
	})
})
